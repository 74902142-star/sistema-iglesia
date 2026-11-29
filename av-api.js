/* av-api.js — peticiones a Supabase con la sesión del administrador (JWT) o como visitante (anon).
   Renueva el token solo cuando hace falta. */
const AV = (function () {
    'use strict';
    var URL_BASE = 'https://bhuxtunecrqybnlmdspy.supabase.co';
    var KEY = 'sb_publishable_O2I6gdmeKFfxE5J6KO5kcA_2-sADXLy';

    function sesion() { try { return JSON.parse(localStorage.getItem('sbSesion')); } catch (e) { return null; } }

    async function token() {
        var s = sesion();
        if (!s) return null;
        if (Date.now() < (s.expira || 0) - 30000) return s.access_token;
        var r = await fetch(URL_BASE + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        if (!r.ok) return null;
        var n = await r.json();
        localStorage.setItem('sbSesion', JSON.stringify({ access_token: n.access_token, refresh_token: n.refresh_token, expira: Date.now() + (n.expires_in || 3600) * 1000 }));
        return n.access_token;
    }

    async function cabeceras(extra, comoVisitante) {
        var t = comoVisitante ? null : await token();
        var h = { apikey: KEY, Authorization: 'Bearer ' + (t || KEY) };
        for (var k in (extra || {})) h[k] = extra[k];
        return h;
    }

    async function pedir(ruta, opciones) {
        opciones = opciones || {};
        var h = await cabeceras(Object.assign({ 'Content-Type': 'application/json' }, opciones.cabeceras || {}), opciones.visitante);
        var r = await fetch(URL_BASE + ruta, { method: opciones.metodo || 'GET', headers: h, body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo) });
        var texto = await r.text();
        var datos = null;
        try { datos = texto ? JSON.parse(texto) : null; } catch (e) { datos = texto; }
        if (!r.ok) {
            var err = new Error((datos && (datos.message || datos.msg || datos.error)) || ('Error ' + r.status));
            err.estado = r.status; err.detalle = datos;
            throw err;
        }
        return datos;
    }

    return {
        sesionActiva: function () { return !!sesion(); },
        listar: function (tabla, consulta, visitante) { return pedir('/rest/v1/' + tabla + (consulta ? '?' + consulta : ''), { visitante: visitante }); },
        crear: function (tabla, fila) { return pedir('/rest/v1/' + tabla, { metodo: 'POST', cuerpo: fila, cabeceras: { Prefer: 'return=representation' } }); },
        actualizar: function (tabla, filtro, cambios) { return pedir('/rest/v1/' + tabla + '?' + filtro, { metodo: 'PATCH', cuerpo: cambios, cabeceras: { Prefer: 'return=representation' } }); },
        borrar: function (tabla, filtro) { return pedir('/rest/v1/' + tabla + '?' + filtro, { metodo: 'DELETE' }); },
        rpc: function (funcion, argumentos, visitante) { return pedir('/rest/v1/rpc/' + funcion, { metodo: 'POST', cuerpo: argumentos || {}, visitante: visitante }); },
        /** Sube un comprobante (archivo) al almacenamiento privado. Devuelve la ruta guardada. */
        subirComprobante: async function (archivo, carpeta) {
            var ext = ((archivo.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
            var ruta = (carpeta || 'general') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
            var r = await fetch(URL_BASE + '/storage/v1/object/comprobantes/' + ruta, {
                method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': archivo.type || 'application/octet-stream' }, body: archivo
            });
            if (!r.ok) throw new Error('No se pudo subir la imagen');
            return ruta;
        },
        /** Sube una imagen pública del sitio (solo administrador). Devuelve su dirección pública. */
        subirImagenSitio: async function (archivo) {
            if (!/^image\//.test(archivo.type || '')) throw new Error('El archivo debe ser una imagen');
            if (archivo.size > 6 * 1024 * 1024) throw new Error('La imagen pesa más de 6 MB. Sube una más liviana.');
            var t = await token(); if (!t) throw new Error('Tu sesión venció. Vuelve a iniciar sesión.');
            var ext = ((archivo.name || '').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg';
            var ruta = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
            var r = await fetch(URL_BASE + '/storage/v1/object/sitio/' + ruta, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': archivo.type }, body: archivo });
            if (!r.ok) throw new Error('No se pudo subir la imagen');
            return URL_BASE + '/storage/v1/object/public/sitio/' + ruta;
        },
        /** Enlace temporal (5 min) para ver un comprobante. Solo administrador. */
        urlComprobante: async function (ruta) {
            var d = await pedir('/storage/v1/object/sign/comprobantes/' + ruta, { metodo: 'POST', cuerpo: { expiresIn: 300 } });
            return URL_BASE + '/storage/v1' + d.signedURL;
        }
    };
})();

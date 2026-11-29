/* sitio-bloques.js — dibuja los bloques editables (títulos, textos, imágenes, galerías, botones) de la web pública.
   Lo usan index.html (sitio) y editor-web.html (vista previa). */
const Sitio = (function () {
    'use strict';
    var BASE = 'https://bhuxtunecrqybnlmdspy.supabase.co';
    var KEY = 'sb_publishable_O2I6gdmeKFfxE5J6KO5kcA_2-sADXLy';

    var css = '.b-zona .b-bloque{margin-top:22px}.b-zona .b-bloque:first-child{margin-top:0}' +
        '.b-zona p.b-texto{max-width:62ch;color:var(--suave,#55688a);font-size:1.08rem;line-height:1.65}.b-zona p.b-texto+p.b-texto{margin-top:14px}' +
        '.b-zona figure.b-imagen{margin:0}.b-zona figure.b-imagen img{display:block;width:100%;max-height:560px;object-fit:cover;border-radius:18px}' +
        '.b-zona figure.b-imagen figcaption{margin-top:8px;font-size:.92rem;color:var(--suave,#55688a)}' +
        '.b-zona .b-galeria{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.b-zona .b-galeria img{width:100%;height:240px;object-fit:cover;border-radius:18px;display:block}' +
        '.b-zona .b-galeria.n1{grid-template-columns:1fr}.b-zona .b-galeria.n1 img{height:auto;max-height:560px}.b-zona .b-galeria.n2{grid-template-columns:repeat(2,1fr)}' +
        '@media(max-width:640px){.b-zona .b-galeria,.b-zona .b-galeria.n2{grid-template-columns:repeat(2,1fr)}.b-zona .b-galeria img{height:150px}.b-zona .b-galeria.n1{grid-template-columns:1fr}}';
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function urlSegura(u) { u = String(u || '').trim(); return /^(https:\/\/|\/|#|[a-z0-9_\-]+\.html)/i.test(u) && !/^\s*javascript:/i.test(u) ? u : ''; }
    function urlImagen(u) { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : ''; }

    function bloqueHtml(b) {
        var d = b.datos || {};
        if (b.tipo === 'titulo') return d.texto ? '<h2 class="titulo b-bloque">' + esc(d.texto) + '</h2>' : '';
        if (b.tipo === 'texto') return d.texto ? String(d.texto).split(/\n{2,}/).map(function (p) { return '<p class="b-texto b-bloque">' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>'; }).join('') : '';
        if (b.tipo === 'imagen') { var u = urlImagen(d.url); return u ? '<figure class="b-imagen b-bloque"><img src="' + esc(u) + '" alt="' + esc(d.pie || '') + '" loading="lazy">' + (d.pie ? '<figcaption>' + esc(d.pie) + '</figcaption>' : '') + '</figure>' : ''; }
        if (b.tipo === 'galeria') {
            var us = (d.urls || []).map(urlImagen).filter(Boolean);
            return us.length ? '<div class="b-galeria b-bloque n' + Math.min(us.length, 3) + '">' + us.map(function (x) { return '<img src="' + esc(x) + '" alt="" loading="lazy">'; }).join('') + '</div>' : '';
        }
        if (b.tipo === 'boton') { var l = urlSegura(d.enlace); return d.texto && l ? '<div class="b-bloque"><a class="boton" href="' + esc(l) + '"' + (/^https?:/i.test(l) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(d.texto) + '</a></div>' : ''; }
        return '';
    }

    return {
        urlPublica: function (ruta) { return BASE + '/storage/v1/object/public/sitio/' + ruta; },
        /** Devuelve los bloques visibles agrupados por zona. */
        cargar: async function () {
            var r = await fetch(BASE + '/rest/v1/sitio_bloques?select=*&visible=eq.true&order=orden.asc,creado.asc', { headers: { apikey: KEY, Authorization: 'Bearer ' + KEY } });
            if (!r.ok) throw new Error('No se pudo cargar el contenido');
            var por = {}; (await r.json()).forEach(function (b) { (por[b.zona] = por[b.zona] || []).push(b); });
            return por;
        },
        html: function (bloques) { return (bloques || []).map(bloqueHtml).join(''); },
        /** Pinta una zona completa como sección. Si no hay bloques, deja el contenido que ya tenía. */
        pintar: function (el, bloques) {
            if (!el || !bloques || !bloques.length) return;
            var h = this.html(bloques);
            if (h) el.innerHTML = '<section class="sec"><div class="in b-zona">' + h + '</div></section>';
        }
    };
})();

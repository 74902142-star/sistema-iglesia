// Sesión local (admin / invitado) en localStorage — sin backend de autenticación
const Auth = {
    getUsuario() {
        try {
            return JSON.parse(localStorage.getItem('usuarioActual'));
        } catch (e) {
            return null;
        }
    },

    esAdmin() {
        const u = this.getUsuario();
        return u && u.rol === 'admin';
    },

    esInvitado() {
        const u = this.getUsuario();
        return u && u.rol === 'invitado';
    },

    /** Usuario de EDL: registra inscripciones y solo ve notas */
    esVoces() {
        const u = this.getUsuario();
        return u && u.rol === 'voces';
    },

    /** Pastor: solo mira (asistencia de cultos, inscritos de EDL y notas). No edita nada. */
    esPastor() {
        const u = this.getUsuario();
        return u && u.rol === 'pastor';
    },

    /** Nombre y apellido obligatorios (mínimo dos palabras). 'tutor', 'edl' y 'maestro' siguen siendo accesos de módulo. */
    nombreValido(n) {
        var t = String(n || '').trim().replace(/\s+/g, ' ');
        if (/^(tutor|edl|maestro)$/i.test(t)) return true;
        return t.split(' ').filter(function (w) { return w.length >= 2; }).length >= 2;
    },

    entrarComoInvitado(nombre) {
        localStorage.setItem('usuarioActual', JSON.stringify({
            rol: 'invitado',
            nombre: (nombre || 'Invitado').trim() || 'Invitado',
            email: ''
        }));
        try { localStorage.setItem('ultimaActividad', String(Date.now())); } catch (e) { }
    },

    requiereAdmin() {
        if (!this.esAdmin()) {
            window.location.href = 'index.html';
            return false;
        }
        return true;
    },

    /** Página de registro: invitado o admin */
    permitirRegistro() {
        const u = this.getUsuario();
        if (u && (u.rol === 'invitado' || u.rol === 'admin')) return true;
        window.location.replace('index.html');
        return false;
    },

    cerrarSesion() {
        localStorage.removeItem('usuarioActual');
        localStorage.removeItem('ultimaActividad');
        localStorage.removeItem('sbSesion');
        window.location.href = 'index.html';
    }
};

// ══════════════ Sesión: cierre por inactividad (2 minutos) y acceso solo con inicio de sesión ══════════════
// - Sin sesión, cualquier página interna lleva a index.html.
// - Se guarda la hora de la última actividad. Si al abrir o volver a la página
//   pasaron más de 2 minutos (aunque el celular haya congelado la página), se cierra la sesión.
(function () {
    var TIMEOUT_BASE = 2 * 60 * 1000;      // 2 minutos (todas las cuentas)
    var TIMEOUT_PASTOR = 10 * 60 * 1000;   // 10 minutos (cuenta del pastor, que proyecta el dashboard)
    var CLAVE = 'ultimaActividad';
    var timer = null;
    var ultimaEscritura = 0;
    var pagina = (location.pathname || '').split('/').pop() || '';
    var esPublica = (pagina === '' || pagina === 'index.html' || pagina === 'login.html' || pagina === 'invitado.html');

    function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function haySesion() { return !!leer('usuarioActual'); }
    function tiempoLimite() {
        try {
            var u = JSON.parse(leer('usuarioActual') || '{}') || {};
            if (u.rol === 'pastor' || String(u.email || '').toLowerCase() === 'aguaviva.hyo@gmail.com') return TIMEOUT_PASTOR;
        } catch (e) { }
        return TIMEOUT_BASE;
    }

    function irAlInicio() {
        if (!esPublica) location.replace('index.html');
    }

    function cerrar() {
        try {
            localStorage.removeItem('usuarioActual');
            localStorage.removeItem('tutorValidado');
            localStorage.removeItem(CLAVE);
            localStorage.removeItem('sbSesion');
        } catch (e) { }
        irAlInicio();
    }

    // true si hay sesión pero ya venció (o no tiene registro de actividad)
    function vencida() {
        if (!haySesion()) return false;
        var t = parseInt(leer(CLAVE), 10);
        return !t || (Date.now() - t) > tiempoLimite();
    }

    function marcar(forzar) {
        if (!haySesion()) return;
        var ahora = Date.now();
        if (!forzar && ahora - ultimaEscritura < 3000) return; // no escribir en cada movimiento
        ultimaEscritura = ahora;
        try { localStorage.setItem(CLAVE, String(ahora)); } catch (e) { }
    }

    function armar() {
        clearTimeout(timer);
        if (haySesion()) timer = setTimeout(revisar, tiempoLimite() + 500);
    }

    function revisar() {
        if (vencida()) { cerrar(); return; }
        armar();
    }

    function actividad() {
        if (vencida()) { cerrar(); return; }
        marcar(false);
        armar();
    }

    // 1) Al abrir la página
    if (!haySesion()) {
        try { localStorage.removeItem('sbSesion'); } catch (e) { }
        irAlInicio();                     // sin sesión: al inicio
    } else if (vencida()) {
        cerrar();                         // sesión vencida: cerrar y al inicio
    } else {
        marcar(true);
        armar();
    }

    // 2) Al volver a la pestaña o a la app (celular, bfcache, cambio de pestaña)
    document.addEventListener('visibilitychange', function () { if (!document.hidden) revisar(); });
    window.addEventListener('pageshow', revisar);
    window.addEventListener('focus', revisar);

    // 3) Cualquier interacción renueva el tiempo
    ['mousemove', 'mousedown', 'keydown', 'touchstart', 'touchmove', 'scroll', 'click']
        .forEach(function (ev) { document.addEventListener(ev, actividad, { passive: true, capture: true }); });

    // 4) Si inicia sesión (index.html), arrancar el contador
    window.addEventListener('storage', function (e) { if (e.key === 'usuarioActual') { e.newValue ? (marcar(true), armar()) : cerrar(); } });
    window.__marcarActividad = function () { marcar(true); armar(); };
})();

// Usuario "voces": en el menú solo ve EDL y Registro de Notas + Cerrar Sesión.
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (u && u.rol === 'voces') {
            ['nav-dashboard', 'nav-registro', 'nav-anfitriones', 'nav-creativos', 'nav-kids',
             'nav-lideres', 'nav-aula', 'nav-config'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
        }
    } catch (e) { }
});

// Usuario "pastor": solo mira. En el menú ve Dashboard (asistencia de cultos), EDL y Registro de Notas.
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (u && u.rol === 'pastor') {
            ['nav-registro', 'nav-anfitriones', 'nav-creativos', 'nav-kids', 'nav-lideres',
             'nav-aula', 'nav-config', 'nav-eventos', 'nav-libreria', 'nav-editor'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
        }
    } catch (e) { }
});

// Invitados: en el menú lateral solo ven el módulo al que entraron
// (Notas, Ingreso/Conteo o EDL) + Cerrar Sesión. No ven Aula, Kids, etc.
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (u && u.rol === 'invitado') {
            var path = (location.pathname || '').split('/').pop() || 'guest.html';
            // Ocultar siempre: Aula, Kids, Lideres, Dashboard, Configuración
            ['nav-aula', 'nav-kids', 'nav-lideres', 'nav-dashboard', 'nav-config', 'nav-anfitriones', 'nav-creativos'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
            // En guest.html las tarjetas las controla guest.html
            if (path === 'guest.html') return;
            // Módulos que un invitado puede abrir: solo se ve el actual
            // (los IDs reales del sidebar: nav-registro = ingreso.html)
            var mapa = {
                'notas.html': 'nav-notas',
                'ingreso.html': 'nav-registro',
                'edl.html': 'nav-edl'
            };
            var actual = mapa[path];
            ['nav-notas', 'nav-registro', 'nav-edl'].forEach(function (id) {
                if (id !== actual) {
                    var el = document.getElementById(id);
                    if (el) el.style.display = 'none';
                }
            });
        }
    } catch (e) { }
});


// ══════════════ Configuración (botón del menú lateral) ══════════════
document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('nav-config');
    if (!btn) return;
    btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        var u = Auth.getUsuario() || {};
        var esEditor = (u.email || '').toLowerCase() === 'jhonfernandezcondor@gmail.com';
        var viejo = document.getElementById('modalConfiguracion');
        if (viejo) viejo.remove();
        var m = document.createElement('div');
        m.id = 'modalConfiguracion';
        m.className = 'modal';
        m.style.display = 'flex';
        m.innerHTML =
            '<div class="modal-content" style="max-width:480px;">' +
            '<div class="modal-header"><h3>Configuración</h3><button class="modal-close" id="cfgCerrar" aria-label="Cerrar">&times;</button></div>' +
            '<div class="modal-body" style="display:grid;gap:14px;">' +
            '<div style="padding:14px 16px;border-radius:14px;background:#eef5fc;border:1px solid #d3e0ef;"><strong style="display:block;font-size:16px;">' + (u.nombre || 'Usuario') + '</strong><span style="font-size:13px;color:#55688a;">' + (u.email || '') + ' · ' + (u.rol === 'admin' ? 'Administrador' : (u.rol || '')) + '</span></div>' +
            (esEditor ? '<button class="btn btn-primary" id="cfgEditor" style="justify-content:flex-start;">Modo editor de notas (semana abierta de cada curso)</button>' : '') +
            '<button class="btn btn-secondary" id="cfgInscripciones" style="justify-content:flex-start;">Ver inscripciones de la EDL</button>' +
            '<button class="btn btn-secondary" id="cfgRecargar" style="justify-content:flex-start;">Actualizar datos ahora</button>' +
            '<button class="btn btn-secondary" id="cfgSalir" style="justify-content:flex-start;">Cerrar sesión</button>' +
            '</div></div>';
        document.body.appendChild(m);
        function cerrar() { m.remove(); }
        m.addEventListener('click', function (e) { if (e.target === m) cerrar(); });
        document.getElementById('cfgCerrar').onclick = cerrar;
        var ed = document.getElementById('cfgEditor'); if (ed) ed.onclick = function () { location.href = 'notas.html?editor=1'; };
        document.getElementById('cfgInscripciones').onclick = function () { location.href = 'edl.html'; };
        document.getElementById('cfgRecargar').onclick = function () { location.reload(); };
        document.getElementById('cfgSalir').onclick = function () { Auth.cerrarSesion(); };
    });
});


// ══════════════ Módulos apagados por el momento ══════════════
// Para volver a activar un módulo, quítalo de esta lista (los archivos y los datos siguen intactos).
var MODULOS_APAGADOS = {
    'kids.html': ['nav-kids', 'opt-kids'],
    'lideres.html': ['nav-lideres', 'opt-lideres'],
    'predicadores.html': ['nav-anfitriones', 'opt-anfitriones', 'opt-predicadores'],
    'creativos.html': ['nav-creativos', 'opt-creativos'],
    'importar-kids-maestros.html': [],
    'importar-maestros.html': []
};
(function () {
    var pagina = (location.pathname || '').split('/').pop();
    if (Object.prototype.hasOwnProperty.call(MODULOS_APAGADOS, pagina)) {
        location.replace('dashboard.html');
        return;
    }
    function ocultar() {
        Object.keys(MODULOS_APAGADOS).forEach(function (k) {
            MODULOS_APAGADOS[k].forEach(function (id) {
                var el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
        });
    }
    document.addEventListener('DOMContentLoaded', ocultar);
    if (document.readyState !== 'loading') ocultar();
})();


// ══════════════ Enlace "Eventos" en el menú del administrador ══════════════
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (!u || u.rol !== 'admin') return;
        if (document.getElementById('nav-eventos')) return;
        var dash = document.getElementById('nav-dashboard');
        if (!dash || !dash.parentNode) return;
        var a = document.createElement('a');
        a.href = 'eventos.html'; a.className = 'nav-link'; a.id = 'nav-eventos';
        a.innerHTML = '<span class="nav-icon"><i data-lucide="calendar-days"></i></span><span>Eventos</span>';
        dash.parentNode.insertBefore(a, dash.nextSibling);
        if (typeof lucide !== 'undefined') lucide.createIcons();
    } catch (e) { }
});


// ══════════════ Enlace "Editor de la web" en el menú del administrador ══════════════
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (!u || u.rol !== 'admin') return;
        if (document.getElementById('nav-editor')) return;
        var ref = document.getElementById('nav-eventos') || document.getElementById('nav-dashboard');
        if (!ref || !ref.parentNode) return;
        var a = document.createElement('a');
        a.href = 'editor-web.html'; a.className = 'nav-link'; a.id = 'nav-editor';
        a.innerHTML = '<span class="nav-icon"><i data-lucide="layout-template"></i></span><span>Editor de la web</span>';
        ref.parentNode.insertBefore(a, ref.nextSibling);
        if (!document.getElementById('nav-libreria')) {
            var l = document.createElement('a');
            l.href = 'libreria-admin.html'; l.className = 'nav-link'; l.id = 'nav-libreria';
            l.innerHTML = '<span class="nav-icon"><i data-lucide="shopping-bag"></i></span><span>Merch</span>';
            a.parentNode.insertBefore(l, a.nextSibling);
        }
        if (typeof lucide !== 'undefined') lucide.createIcons();
    } catch (e) { }
});

// ══════════════ Orden del menú del administrador (las demás cuentas conservan el suyo) ══════════════
document.addEventListener('DOMContentLoaded', function () {
    try {
        var u = Auth.getUsuario();
        if (!u || u.rol !== 'admin') return;
        var dash = document.getElementById('nav-dashboard');
        var cont = dash && dash.parentNode;
        if (!cont) return;
        if (!document.getElementById('nav-libreria')) {
            var l = document.createElement('a');
            l.href = 'libreria-admin.html'; l.className = 'nav-link'; l.id = 'nav-libreria';
            l.innerHTML = '<span class="nav-icon"><i data-lucide="shopping-bag"></i></span><span>Merch</span>';
            cont.appendChild(l);
        }
        var orden = ['nav-dashboard', 'nav-registro', 'nav-eventos', 'nav-libreria', 'nav-edl', 'nav-notas', 'nav-aula', 'nav-editor'];
        var reg = document.getElementById('nav-registro');
        if (reg) { var sp = reg.querySelector('span:last-child'); if (sp) sp.textContent = 'Registro de servicio'; }
        var resto = Array.prototype.filter.call(cont.querySelectorAll('.nav-link'), function (x) { return orden.indexOf(x.id) < 0; });
        orden.forEach(function (id) { var el = document.getElementById(id); if (el && el.parentNode === cont) cont.appendChild(el); });
        resto.forEach(function (el) { cont.appendChild(el); });
        if (typeof lucide !== 'undefined') lucide.createIcons();
    } catch (e) { }
});

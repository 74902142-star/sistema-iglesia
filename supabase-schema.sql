-- ============================================================
-- Sistema Iglesia Agua Viva — Migración Firestore → Supabase
-- Pegar TODO en: Supabase Dashboard → SQL Editor → Run
-- ============================================================

create table if not exists registros (
  "id" text primary key,
  "fecha" text,
  "sede" text,
  "semana" text,
  "mes" text,
  "totalGeneral" integer default 0,
  "totalVarones" integer default 0,
  "totalMujeres" integer default 0,
  "totalKV" integer default 0,
  "totalKM" integer default 0,
  "registradoPor" text,
  "origen" text,
  "creadoEn" text,
  "asistentes" jsonb,
  "ministerios" jsonb
);

create table if not exists inscripciones (
  "id" text primary key,
  "celular" text,
  "nombres" text,
  "metodoPago" text,
  "pagoCaptura" text,
  "dni" text,
  "timestamp" text,
  "docTipo" text,
  "cursoId" text,
  "correo" text,
  "creadoPor" text,
  "origen" text,
  "cursoNombre" text,
  "estadoPago" text,
  "fechaHorario" text,
  "sede" text,
  "lider" text,
  "monto" integer default 0,
  "ciclo" text,
  "observaciones" text
);
-- Si la tabla ya existe, agregar la columna:
alter table inscripciones add column if not exists "observaciones" text;

create table if not exists kids_maestros (
  "id" text primary key,
  "lider" text,
  "nombres" text,
  "sexo" text,
  "dni" text,
  "createdAt" text,
  "origen" text,
  "celular" text
);

create table if not exists kids_asistencia (
  "id" text primary key,
  "fecha" text,
  "timestamp" text,
  "hora" text,
  "maestroId" text,
  "origen" text
);

create table if not exists lideres_maestros (
  "id" text primary key,
  "lider" text,
  "nombres" text,
  "sexo" text,
  "dni" text,
  "createdAt" text,
  "origen" text,
  "celular" text
);

create table if not exists lideres_asistencia (
  "id" text primary key,
  "fecha" text,
  "timestamp" text,
  "hora" text,
  "maestroId" text,
  "origen" text
);

create table if not exists participantes (
  "id" text primary key,
  "nombre" text,
  "telefono" text,
  "sede" text,
  "rol" text,
  "fecha" text,
  "tipoServicio" text,
  "hora" text,
  "enviado" boolean default false,
  "recordatorioEnviado" boolean default false,
  "foto" text
);

create table if not exists creativos (
  "id" text primary key,
  "nombre" text,
  "telefono" text,
  "rol" text,
  "servicio" text,
  "fecha" text,
  "hora" text,
  "timestamp" text
);

create table if not exists personas (
  "id" text primary key,
  "nombre" text,
  "telefono" text,
  "nombres" text,
  "dni" text,
  "celular" text,
  "correo" text,
  "origen" text,
  "createdAt" text
);

create table if not exists notas (
  "id" text primary key,
  "cursoId" text not null,
  "ciclo" text,
  "dni" text,
  "nombres" text,
  "sesiones" integer default 9,
  "asistencia" jsonb,
  "crecimiento" jsonb,
  "trabajoFinal" numeric,
  "examenFinal" numeric,
  "actualizado" text,
  "registradoPor" text
);

-- ============================================================
-- RLS: acceso público (equivalente a Firestore "allow read, write: if true")
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array[
    'registros','inscripciones','kids_maestros','kids_asistencia',
    'lideres_maestros','lideres_asistencia','participantes','creativos','personas','notas'
  ]
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "public_access" on %I', t);
    execute format('create policy "public_access" on %I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;

-- Modo editor de Registro de Notas: ajuste de la fecha de inicio (semana abierta) por curso
create table if not exists config_notas (
  "id" text primary key,
  "cursoId" text,
  "inicio" text,
  "semana" integer,
  "actualizado" text,
  "actualizadoPor" text
);
alter table config_notas enable row level security;
drop policy if exists "public_access" on config_notas;
create policy "public_access" on config_notas for all to anon, authenticated using (true) with check (true);
grant all on config_notas to anon, authenticated, service_role;

-- Fecha de nacimiento (la edad se calcula en la página)
alter table inscripciones add column if not exists "fechaNacimiento" text;

-- Semanas cerradas que se vuelven a habilitar desde el Modo editor de notas
create table if not exists notas_habilitadas (
  "id" text primary key,
  "cursoId" text,
  "semanas" text,   -- arreglo JSON, por ejemplo [3,4]
  "actualizado" text,
  "actualizadoPor" text
);
alter table notas_habilitadas enable row level security;
drop policy if exists "public_access" on notas_habilitadas;
create policy "public_access" on notas_habilitadas for all to anon, authenticated using (true) with check (true);
grant all on notas_habilitadas to anon, authenticated, service_role;


-- ════════════════════════════════════════════════════════════════
-- Inicio de sesión, eventos, inscripciones con pagos y contenido de la web
-- (las funciones de inscripción, los triggers y la limitación de intentos
--  están en las migraciones aplicadas en Supabase: inscripcion_eventos_funciones)
-- ════════════════════════════════════════════════════════════════

create table if not exists perfiles (email text primary key, nombre text, rol text check (rol in ('admin','voces')));
alter table perfiles enable row level security;
drop policy if exists perfil_propio on perfiles;
create policy perfil_propio on perfiles for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

create or replace function public.es_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles p where lower(p.email) = lower(auth.jwt() ->> 'email') and p.rol = 'admin');
$$;

create table if not exists eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text default 'reset', nombre text, publico text default 'todos', descripcion text, lugar text,
  fecha_inicio date, fecha_fin date, inscripciones_desde date, inscripciones_hasta date,
  costo numeric default 0, cupos integer, edad_min integer, edad_max integer, imagen_url text,
  abierto boolean default false, creado timestamptz default now()
);
create table if not exists inscripciones_evento (
  id uuid primary key default gen_random_uuid(),
  evento_id uuid references eventos(id) on delete cascade,
  doc_tipo text default 'DNI', doc_numero text, nombres text, sexo text, fecha_nacimiento date, edad integer,
  celular text, correo text, lider text, estado_civil text, forma_pago text,
  estado text default 'pendiente',  -- pendiente | por_validar | con_abonos | cancelado | becado | deuda | rechazado
  monto_beca numeric default 0, observaciones text, creado timestamptz default now(),
  unique (evento_id, doc_tipo, doc_numero)
);
create table if not exists pagos_evento (
  id uuid primary key default gen_random_uuid(),
  inscripcion_id uuid references inscripciones_evento(id) on delete cascade,
  monto numeric, metodo text, captura_path text,
  estado text default 'por_revisar',  -- por_revisar | aprobado | rechazado
  nota text, creado timestamptz default now(), revisado timestamptz
);
alter table eventos enable row level security;
alter table inscripciones_evento enable row level security;
alter table pagos_evento enable row level security;
create policy eventos_admin on eventos for all to authenticated using (es_admin()) with check (es_admin());
create policy eventos_publico on eventos for select to anon, authenticated using (abierto = true or es_admin());
create policy insc_evento_admin on inscripciones_evento for all to authenticated using (es_admin()) with check (es_admin());
create policy pagos_evento_admin on pagos_evento for all to authenticated using (es_admin()) with check (es_admin());

-- Los visitantes solo inscriben por funciones seguras: buscar_persona, confirmar_persona,
-- inscribir_evento, registrar_abono, mis_inscripciones. Solo el administrador principal
-- (trigger solo_jhon_aprueba) aprueba pagos y cambia estados o becas.

-- Contenido editable de la web pública
create table if not exists sitio_bloques (
  id uuid primary key default gen_random_uuid(),
  zona text not null check (zona in ('inicio-arriba','inicio-abajo','escuela-abajo','eventos-abajo')),
  orden int not null default 0,
  tipo text not null check (tipo in ('titulo','texto','imagen','galeria','boton')),
  datos jsonb not null default '{}'::jsonb,
  visible boolean not null default true,
  creado timestamptz not null default now()
);
alter table sitio_bloques enable row level security;
create policy sitio_leer on sitio_bloques for select to anon, authenticated using (visible = true or es_admin());
create policy sitio_admin_ins on sitio_bloques for insert to authenticated with check (es_admin());
create policy sitio_admin_upd on sitio_bloques for update to authenticated using (es_admin()) with check (es_admin());
create policy sitio_admin_del on sitio_bloques for delete to authenticated using (es_admin());

-- Almacenamiento: 'comprobantes' (privado; el visitante sube, el administrador ve) y 'sitio' (público; solo el administrador sube)

-- Acceso con clave para la hoja de Google de los tutores (la clave solo se guarda como huella en claves_internas)
create table if not exists claves_internas (nombre text primary key, huella text not null);
alter table claves_internas enable row level security;
revoke all on claves_internas from anon, authenticated;
-- función feed_inscripciones(p_clave, p_ciclo): ver la migración aplicada en Supabase

-- ════════════════════════════════════════════════════════════════
-- Aula virtual: ingreso con DNI + celular (9 dígitos), exámenes de un intento
-- (funciones aula_entrar, aula_mis_cursos, aula_examen_iniciar/guardar/terminar/resultado,
--  aula_calificar: ver las migraciones aula_virtual_base y aula_virtual_examenes)
-- ════════════════════════════════════════════════════════════════
create table if not exists config_aula (clave text primary key, valor text not null);  -- ciclo_actual
create table if not exists aula_sesiones (token_hash text primary key, dni text not null, ciclo text not null, expira timestamptz not null, creado timestamptz not null default now());
create table if not exists aula_examenes (
  id uuid primary key default gen_random_uuid(), ciclo text not null, curso_id text not null, titulo text not null, instrucciones text,
  preguntas jsonb not null default '[]'::jsonb,  -- [{id, tipo: alternativa|vf|escrita, enunciado, opciones, correcta, puntos, referencia}]
  duracion_min int not null check (duracion_min > 0), abre timestamptz, cierra timestamptz not null,
  publicado boolean not null default false, creado timestamptz not null default now(), unique (ciclo, curso_id)
);
create table if not exists aula_intentos (
  id uuid primary key default gen_random_uuid(), examen_id uuid not null references aula_examenes(id) on delete cascade,
  dni text not null, nombres text, inicio timestamptz not null default now(), fin timestamptz,
  respuestas jsonb not null default '{}'::jsonb, puntajes jsonb not null default '{}'::jsonb,
  nota numeric, pendiente_manual boolean not null default false,
  estado text not null default 'en_curso' check (estado in ('en_curso','enviado','tiempo','salio')), unique (examen_id, dni)
);
alter table config_aula enable row level security; alter table aula_sesiones enable row level security;
alter table aula_examenes enable row level security; alter table aula_intentos enable row level security;
-- Solo el administrador lee o escribe exámenes e intentos; los alumnos usan funciones seguras con su token.

-- ════════════════════════════════════════════════════════════════
-- Librería: productos a la venta (merch de eventos y de la iglesia) y contacto para pedidos
-- ════════════════════════════════════════════════════════════════
create table if not exists libreria_productos (
  id uuid primary key default gen_random_uuid(), nombre text not null, descripcion text,
  precio numeric(10,2) not null check (precio >= 0), categoria text, origen text,
  fotos jsonb not null default '[]'::jsonb, agotado boolean not null default false,
  visible boolean not null default true, orden int not null default 0, creado timestamptz not null default now()
);
alter table libreria_productos enable row level security;
create policy libreria_leer on libreria_productos for select to anon, authenticated using (visible = true or es_admin());
create policy libreria_ins on libreria_productos for insert to authenticated with check (es_admin());
create policy libreria_upd on libreria_productos for update to authenticated using (es_admin()) with check (es_admin());
create policy libreria_del on libreria_productos for delete to authenticated using (es_admin());
create table if not exists libreria_config (clave text primary key, valor text not null);  -- whatsapp (9 dígitos), indicaciones
alter table libreria_config enable row level security;
create policy libconf_leer on libreria_config for select to anon, authenticated using (true);
create policy libconf_ins on libreria_config for insert to authenticated with check (es_admin());
create policy libconf_upd on libreria_config for update to authenticated using (es_admin()) with check (es_admin());
create policy libconf_del on libreria_config for delete to authenticated using (es_admin());

-- Merch: precio del polo (el precio normal es el de la polera)
alter table libreria_productos add column if not exists precio_polo numeric;

-- Rol pastor: solo mira (asistencia de cultos, inscritos de EDL y notas)
alter table perfiles drop constraint if exists perfiles_rol_check;
alter table perfiles add constraint perfiles_rol_check check (rol in ('admin','voces','pastor'));

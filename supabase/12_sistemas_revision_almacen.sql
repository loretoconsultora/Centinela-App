-- =====================================================================
-- Plataforma VTG — 12_sistemas_revision_almacen.sql
-- Sistemas (S1 y S2): las corridas se guardan en la base de datos (ya no solo
-- en el navegador), las versiones de cada paso, la revisión de las revisoras
-- (Yrabel, Claudia) con rondas, y el Almacén de Viabilidad con sus categorías.
--
-- Es ADITIVA: no borra ni renombra nada y se puede correr más de una vez.
-- Pégala completa en Supabase → SQL Editor → New query → Run.
--
-- Seguridad: como las demás tablas, RLS activado y SIN políticas: solo el
-- servidor de la plataforma (clave secreta) lee y escribe, después de verificar
-- quién es la persona y qué puede hacer.
-- =====================================================================

-- 1) Corridas de los sistemas. Cada guardado actualiza la fila de la corrida
--    activa; el estado completo (documentos, resultados, historial) va en jsonb.
create table if not exists public.sistemas_corridas (
  id              uuid primary key default gen_random_uuid(),
  sistema         text not null,
  activa          boolean not null default true,
  estado          jsonb not null default '{}'::jsonb,
  creada_por      uuid references auth.users (id) on delete set null,
  actualizada_por uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists sistemas_corridas_sistema_idx
  on public.sistemas_corridas (sistema, activa, updated_at desc);
alter table public.sistemas_corridas enable row level security;

-- 2) Quién aprueba cada salida (además de las administradoras): Mónica.
create table if not exists public.sistemas_aprobadoras (
  sistema    text not null,
  perfil_id  uuid not null references public.profiles (id) on delete cascade,
  primary key (sistema, perfil_id)
);
alter table public.sistemas_aprobadoras enable row level security;
insert into public.sistemas_aprobadoras (sistema, perfil_id)
select s, p.id
from public.profiles p, unnest(array['s1', 's2']) as s
where p.activo and (p.nombre ilike 'm%nica%lorenzo%' or lower(p.email) = 'monipatlorenzo@gmail.com')
on conflict do nothing;

-- 3) Revisoras por paso: qué revisa cada una. Se proponen por nombre; la
--    administradora puede cambiarlas desde la plataforma.
create table if not exists public.sistemas_revisoras (
  id         uuid primary key default gen_random_uuid(),
  sistema    text not null,
  paso       text not null,
  perfil_id  uuid references public.profiles (id) on delete set null,
  nombre     text not null,
  alcance    text not null,
  orden      int not null default 0,
  unique (sistema, paso, nombre)
);
alter table public.sistemas_revisoras enable row level security;
insert into public.sistemas_revisoras (sistema, paso, perfil_id, nombre, alcance, orden) values
  ('s1', '1.4', (select id from public.profiles where activo and (nombre ilike '%yrabel%' or nombre ilike '%irabel%') limit 1),
   'Yrabel', 'Verificar las 7 cifras señaladas y las cifras de la tabla maestra contra el documento original (paso 1.4.4).', 1),
  ('s1', '1.3', (select id from public.profiles where activo and nombre ilike '%claudia%' limit 1),
   'Claudia', 'Revisar lo que se filtró como no curricular y dar destino, responsable y fecha a los hallazgos del almacén de viabilidad (paso 1.3.4).', 1),
  ('s1', '1.7', (select id from public.profiles where activo and nombre ilike '%claudia%' limit 1),
   'Claudia', 'Revisar el almacén de viabilidad ya compilado de toda la corrida: categorías, destino, responsable y fecha (paso 1.7.3).', 1),
  ('s1', '1.6', (select id from public.profiles where activo and nombre ilike '%claudia%' limit 1),
   'Claudia', 'Calificar cada área de forma independiente (doble calificación, paso 1.6.2).', 1),
  ('s1', '1.6', (select id from public.profiles where activo and (nombre ilike '%yrabel%' or nombre ilike '%irabel%') limit 1),
   'Yrabel', 'Calificar cada área de forma independiente (doble calificación, paso 1.6.2).', 2)
on conflict (sistema, paso, nombre) do nothing;

-- 4) Versiones de cada paso: v1 es la corrida; v2, v3… los ajustes de la IA
--    con los comentarios de una revisión terminada.
create table if not exists public.sistemas_paso_versiones (
  id          uuid primary key default gen_random_uuid(),
  corrida_id  uuid not null references public.sistemas_corridas (id) on delete cascade,
  paso        text not null,
  version     int not null,
  texto       text not null,
  origen      text not null default 'corrida' check (origen in ('corrida', 'ajuste_ia')),
  nota        text,
  created_at  timestamptz not null default now(),
  unique (corrida_id, paso, version)
);
alter table public.sistemas_paso_versiones enable row level security;

-- 5) Revisión de cada revisora sobre un paso.
create table if not exists public.sistemas_revisiones (
  id                  uuid primary key default gen_random_uuid(),
  corrida_id          uuid not null references public.sistemas_corridas (id) on delete cascade,
  sistema             text not null,
  paso                text not null,
  revisora_id         uuid references public.profiles (id) on delete set null,
  revisora_nombre     text not null,
  alcance             text not null,
  estado              text not null default 'pendiente'
                        check (estado in ('pendiente', 'ajustando', 'verificada')),
  ronda               int not null default 1,
  version_actual      int not null default 1,
  verificada_en       timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (corrida_id, paso, revisora_nombre)
);
create index if not exists sistemas_revisiones_revisora_idx on public.sistemas_revisiones (revisora_id, estado);
alter table public.sistemas_revisiones enable row level security;

create table if not exists public.sistemas_revision_comentarios (
  id            uuid primary key default gen_random_uuid(),
  revision_id   uuid not null references public.sistemas_revisiones (id) on delete cascade,
  ronda         int not null,
  version       int not null,
  autor_id      uuid references auth.users (id) on delete set null,
  autor_nombre  text not null,
  texto         text not null,
  created_at    timestamptz not null default now()
);
create index if not exists sistemas_revision_comentarios_idx on public.sistemas_revision_comentarios (revision_id);
alter table public.sistemas_revision_comentarios enable row level security;

-- 6) Almacén de Viabilidad: categorías (se pueden crear nuevas) y hallazgos.
create table if not exists public.almacen_categorias (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null unique,
  orden       int not null default 100,
  creada_por  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.almacen_categorias enable row level security;
insert into public.almacen_categorias (nombre, orden) values
  ('Infraestructura y servicios', 1),
  ('Alimentación', 2),
  ('Docentes', 3),
  ('Conectividad y equipos', 4),
  ('Institucional y legal', 5),
  ('Otros', 99)
on conflict (nombre) do nothing;

create table if not exists public.almacen_hallazgos (
  id                uuid primary key default gen_random_uuid(),
  sistema           text not null,
  origen            text not null,
  corrida_ref       text,
  titulo            text not null,
  descripcion       text,
  fuente            text,
  categoria_id      uuid references public.almacen_categorias (id) on delete set null,
  asignado_a        uuid references public.profiles (id) on delete set null,
  fecha_compromiso  date,
  resuelto          boolean not null default false,
  resuelto_por      uuid references auth.users (id) on delete set null,
  resuelto_en       timestamptz,
  creado_por        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists almacen_hallazgos_idx on public.almacen_hallazgos (resuelto, categoria_id, created_at desc);
create index if not exists almacen_hallazgos_ref_idx on public.almacen_hallazgos (sistema, corrida_ref);
alter table public.almacen_hallazgos enable row level security;

-- 7) Avisos en la campanita: revisión pendiente de un sistema, con su enlace.
alter table public.notificaciones
  add column if not exists enlace text;

do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.notificaciones'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%tipo%';
  if c is not null then execute format('alter table public.notificaciones drop constraint %I', c); end if;
end $$;
alter table public.notificaciones
  add constraint notificaciones_tipo_check
  check (tipo in ('bloqueado', 'aprobado_con_observaciones', 'comentario', 'alerta_bloqueados',
                  'consenso_completada', 'consenso_borrador', 'sistema_revision', 'almacen_asignado'));

-- 8) El equipo núcleo ve el Almacén de Viabilidad (aplicación «almacen»).
update public.profiles
   set apps = (select coalesce(array_agg(distinct a order by a), '{}') from unnest(apps || array['almacen']) as a)
 where activo and ('revisora_nucleo' = any (roles) or 'administradora' = any (roles));

-- Revisión rápida: quiénes quedaron como aprobadora y revisoras.
select 'aprobadora' as rol, s.sistema, p.nombre, p.email
  from public.sistemas_aprobadoras s join public.profiles p on p.id = s.perfil_id
union all
select 'revisora ' || r.paso, r.sistema, coalesce(p.nombre, r.nombre || ' (sin cuenta encontrada)'), p.email
  from public.sistemas_revisoras r left join public.profiles p on p.id = r.perfil_id;

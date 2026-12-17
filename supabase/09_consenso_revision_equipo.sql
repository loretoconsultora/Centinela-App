-- Consenso y Diálogo · pasos 10 y 11 (comentarios del equipo y versión corregida),
-- revisores por corrida, tipología de la corrida y aviso de borrador en la campanita.
-- Correr después de 05 y 08. Se puede correr más de una vez.

-- 1) Tipología de la corrida (A = diálogo y consenso estándar) y quiénes pueden comentar el borrador.
alter table public.consenso_corridas
  add column if not exists tipologia text not null default 'A';
alter table public.consenso_corridas
  add column if not exists revisores uuid[] not null default '{}';

do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.consenso_corridas'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%tipologia%';
  if c is not null then execute format('alter table public.consenso_corridas drop constraint %I', c); end if;
end $$;
alter table public.consenso_corridas
  add constraint consenso_corridas_tipologia_chk check (tipologia in ('A', 'B', 'C'));

-- 2) Los pasos 10 y 11 se guardan en consenso_pasos.
do $$
declare c text;
begin
  select conname into c from pg_constraint
  where conrelid = 'public.consenso_pasos'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%subpaso%';
  if c is not null then execute format('alter table public.consenso_pasos drop constraint %I', c); end if;
end $$;
alter table public.consenso_pasos
  add constraint consenso_pasos_subpaso_check
  check (subpaso in ('1A', '1B', '2', '3', '4', '5', '7', '8', '9A', '9B', '10', '11'));

-- 3) Comentarios del equipo sobre el borrador (paso 10) y la decisión de la responsable (paso 11).
create table if not exists public.consenso_comentarios (
  id             uuid primary key default gen_random_uuid(),
  corrida_id     uuid not null references public.consenso_corridas (id) on delete cascade,
  autor_id       uuid references auth.users (id) on delete set null,
  autor_nombre   text not null,
  origen         text not null default 'plataforma' check (origen in ('plataforma', 'archivo')),
  seccion        text,
  texto          text not null,
  archivo_nombre text,
  decision       text not null default 'pendiente' check (decision in ('pendiente', 'acepta', 'ajuste', 'descarta')),
  decision_texto text,
  decidido_por   uuid references auth.users (id) on delete set null,
  decidido_en    timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists consenso_comentarios_corrida_idx on public.consenso_comentarios (corrida_id);
alter table public.consenso_comentarios enable row level security;

-- 4) Aviso en la campanita: hay un borrador para comentar.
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
                  'consenso_completada', 'consenso_borrador'));

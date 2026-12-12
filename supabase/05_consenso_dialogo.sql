-- =====================================================================
-- Plataforma VTG — 05_consenso_dialogo.sql
-- Módulo "Metodología Transversal, Consenso y Diálogo" (etapa 2).
-- Dimensiones, corridas, insumos, pasos y miembros por dimensión.
--
-- Aditiva: solo crea tablas nuevas. Se puede correr más de una vez.
-- Pégala completa en Supabase → SQL Editor → New query → Run.
--
-- Las tablas tienen RLS activado SIN políticas, a propósito: solo se leen y
-- escriben desde el servidor (clave secreta), después de verificar el rol.
-- =====================================================================

create table if not exists public.consenso_dimensiones (
  id                  text primary key,
  nombre              text not null,
  parte               int,
  pregunta_detonadora text,
  nota                text,
  caso_especial       boolean not null default false,
  orden               int not null
);

insert into public.consenso_dimensiones (id, nombre, parte, pregunta_detonadora, nota, caso_especial, orden) values
  ('conceptual', 'Conceptual', 1,
   '¿Con qué conceptos enmarco mis criterios profesionales sobre el tema?',
   'Incluye el glosario básico. Define los conceptos base y las demás dimensiones deben alinearse con ellos.', false, 1),
  ('derecho_equidad', 'Derecho y equidad', 1, null, 'Misma lógica que la conceptual.', false, 2),
  ('cultura_escolar', 'Cultura escolar', 1, null,
   'Los aportes son ejemplos: se usa la variante de casos especiales.', true, 3),
  ('curriculo_evaluacion', 'Currículo y evaluación', 2, null, null, false, 4),
  ('barreras_aprendizaje', 'Barreras de aprendizaje', 2, null, null, false, 5),
  ('practica_docente', 'Práctica docente', 2, null, null, false, 6),
  ('dua', 'DUA', 2, null, null, false, 7),
  ('anexos', 'Anexos', null, null,
   'No se debaten. Complementan lo que cada quien puso y recogen lo que no es curricular.', false, 8)
on conflict (id) do nothing;

create table if not exists public.consenso_corridas (
  id            uuid primary key default gen_random_uuid(),
  dimension_id  text not null references public.consenso_dimensiones (id),
  titulo        text not null,
  contexto      jsonb not null default '{}'::jsonb,
  caso_especial boolean not null default false,
  -- Responsable de la dimensión: sale como firma en el documento final.
  responsable_id     uuid references auth.users (id) on delete set null,
  responsable_nombre text not null,
  estado        text not null default 'en_curso' check (estado in ('en_curso', 'cerrada')),
  creada_por    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.consenso_insumos (
  id             uuid primary key default gen_random_uuid(),
  corrida_id     uuid not null references public.consenso_corridas (id) on delete cascade,
  tipo           text not null check (tipo in
                   ('debate', 'planeacion_macro', 'ejes_transversales', 'transcripcion', 'notas_manuales')),
  nombre         text not null,
  texto_extraido text not null,
  advertencia    text,
  subido_por     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists consenso_insumos_corrida_idx on public.consenso_insumos (corrida_id);

create table if not exists public.consenso_pasos (
  id              uuid primary key default gen_random_uuid(),
  corrida_id      uuid not null references public.consenso_corridas (id) on delete cascade,
  subpaso         text not null check (subpaso in ('1A', '1B', '2', '3', '4', '5', '7', '8', '9A', '9B')),
  numero          int not null,
  resultado       text,
  notas           text,
  estado          text not null default 'pendiente'
                    check (estado in ('pendiente', 'corriendo', 'por_revisar', 'aprobado')),
  truncado        boolean not null default false,
  desactualizado  boolean not null default false,
  error           text,
  prompt_enviado  text,
  modelo          text,
  tokens_entrada  int not null default 0,
  tokens_salida   int not null default 0,
  corrido_por     uuid references auth.users (id) on delete set null,
  revisado_por    uuid references auth.users (id) on delete set null,
  revisado_en     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (corrida_id, subpaso)
);

-- Responsables por dimensión (se usa desde el paso 8, etapa 3).
create table if not exists public.consenso_miembros (
  user_id       uuid not null references auth.users (id) on delete cascade,
  rol           text not null check (rol in ('coordinadora', 'responsable_dimension', 'lector')),
  dimension_id  text references public.consenso_dimensiones (id),
  created_at    timestamptz not null default now()
);
create unique index if not exists consenso_miembros_uq
  on public.consenso_miembros (user_id, rol, coalesce(dimension_id, ''));

alter table public.consenso_dimensiones enable row level security;
alter table public.consenso_corridas    enable row level security;
alter table public.consenso_insumos     enable row level security;
alter table public.consenso_pasos       enable row level security;
alter table public.consenso_miembros    enable row level security;

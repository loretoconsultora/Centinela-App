-- =====================================================================
-- Plataforma VTG — 04_plataforma_apps.sql
-- Acceso por aplicación. Agrega la lista de aplicaciones habilitadas por
-- persona (profiles.apps) y por invitación (invitaciones.apps).
--
-- Es ADITIVA: no borra ni renombra nada, y se puede correr más de una vez
-- sin romper. Pégala completa en Supabase → SQL Editor → New query → Run.
--
-- Aplicaciones válidas hoy (ids): centinela, consenso_dialogo, sistemas.
-- La validación de los ids vive en la app (lib/apps.ts), no en un check,
-- para que agregar una aplicación nueva no requiera otra migración.
-- =====================================================================

-- 1) Columna de aplicaciones en perfiles. Por defecto, ninguna.
alter table public.profiles
  add column if not exists apps text[] not null default '{}';

-- 2) Columna de aplicaciones en invitaciones. Por defecto, Centinela, que
--    es lo que tenía cualquier persona invitada hasta ahora.
alter table public.invitaciones
  add column if not exists apps text[] not null default '{centinela}';

-- 3) Las personas que ya tienen acceso a Centinela (con algún rol) lo
--    conservan. Solo toca perfiles que aún no tienen la app.
update public.profiles
   set apps = array_append(apps, 'centinela')
 where roles <> '{}'
   and not ('centinela' = any (apps));

-- 4) El trigger que arma el perfil al crearse un usuario ahora copia
--    también las aplicaciones de la invitación.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invitaciones%rowtype;
begin
  select * into inv
  from public.invitaciones
  where lower(email) = lower(new.email);

  if found then
    insert into public.profiles (id, email, nombre, nucleo, roles, apps, activo)
    values (new.id, lower(new.email), inv.nombre, inv.nucleo, inv.roles, inv.apps, true);
  else
    insert into public.profiles (id, email, roles, apps, activo)
    values (new.id, lower(new.email), '{}', '{}', false);
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Cómo dar o quitar acceso a una aplicación (ejemplos, correr aparte):
--
--   -- Dar acceso al módulo de consenso y diálogo y a Sistemas:
--   update public.profiles
--      set apps = array['centinela', 'consenso_dialogo', 'sistemas']
--    where email = 'persona@correo.com';
--
--   -- Una persona que solo usará consenso y diálogo (sin Centinela):
--   update public.profiles
--      set apps = array['consenso_dialogo']
--    where email = 'persona@correo.com';
--
-- Las administradoras ven todas las aplicaciones sin necesidad de listarlas.
-- ---------------------------------------------------------------------

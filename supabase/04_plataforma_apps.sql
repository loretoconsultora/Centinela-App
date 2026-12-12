-- =====================================================================
-- Plataforma VTG — 04_plataforma_apps.sql
-- Acceso por aplicación: agrega la lista de aplicaciones habilitadas por
-- persona (profiles.apps) y por invitación (invitaciones.apps).
--
-- Reglas de acceso:
--   * Administradora: ve todas las aplicaciones (lo decide la app, no esta tabla).
--   * Revisora de núcleo: Centinela, Consenso y Diálogo, y Sistemas.
--   * Autora (docentes y profesionales): solo Centinela.
-- Después, la administradora puede cambiar las aplicaciones de cada persona
-- desde "Equipo y accesos" en Centinela.
--
-- Es ADITIVA: no borra ni renombra nada y se puede correr más de una vez.
-- Pégala completa en Supabase → SQL Editor → New query → Run.
-- Ids de aplicaciones: centinela, consenso_dialogo, sistemas.
-- =====================================================================

-- 1) Aplicaciones habilitadas por persona. Por defecto, ninguna.
alter table public.profiles
  add column if not exists apps text[] not null default '{}';

-- 2) Aplicaciones de cada invitación. Por defecto, Centinela.
alter table public.invitaciones
  add column if not exists apps text[] not null default '{centinela}';

-- 3) Quienes ya tienen algún rol conservan Centinela; las revisoras de
--    núcleo reciben además Consenso y Diálogo y Sistemas.
update public.profiles
   set apps = (
         select coalesce(array_agg(distinct a order by a), '{}')
         from unnest(
           apps
           || array['centinela']
           || case when 'revisora_nucleo' = any (roles)
                   then array['consenso_dialogo', 'sistemas']
                   else '{}'::text[] end
         ) as a
       )
 where roles <> '{}';

-- 4) Al crearse un usuario, el perfil nace con las aplicaciones de su
--    invitación (más las de núcleo si es revisora de núcleo).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invitaciones%rowtype;
  apps_perfil text[];
begin
  select * into inv
  from public.invitaciones
  where lower(email) = lower(new.email);

  if found then
    select coalesce(array_agg(distinct a order by a), '{}') into apps_perfil
    from unnest(
      inv.apps
      || case when 'revisora_nucleo' = any (inv.roles)
              then array['consenso_dialogo', 'sistemas']
              else '{}'::text[] end
    ) as a;

    insert into public.profiles (id, email, nombre, nucleo, roles, apps, activo)
    values (new.id, lower(new.email), inv.nombre, inv.nucleo, inv.roles, apps_perfil, true);
  else
    insert into public.profiles (id, email, roles, apps, activo)
    values (new.id, lower(new.email), '{}', '{}', false);
  end if;

  return new;
end;
$$;

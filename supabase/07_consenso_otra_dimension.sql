-- Permite que una corrida tenga una dimensión escrita a mano (cuando no está
-- en la lista) y que el responsable sea alguien sin cuenta en la plataforma.
-- Correr después de 05 y 06. Se puede correr más de una vez.

alter table public.consenso_corridas add column if not exists dimension_otra text;
alter table public.consenso_corridas alter column dimension_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'consenso_corridas_dimension_chk'
  ) then
    alter table public.consenso_corridas
      add constraint consenso_corridas_dimension_chk
      check (dimension_id is not null or (dimension_otra is not null and length(trim(dimension_otra)) > 0));
  end if;
end $$;

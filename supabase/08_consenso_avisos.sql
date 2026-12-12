-- Avisos en la campanita cuando una corrida de Consenso y Diálogo se completa
-- (se aprueba la conclusión final). Correr después de 05. Se puede correr más de una vez.

alter table public.notificaciones
  add column if not exists corrida_id uuid references public.consenso_corridas (id) on delete cascade;

do $$
declare c text;
begin
  select conname into c
  from pg_constraint
  where conrelid = 'public.notificaciones'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%tipo%';
  if c is not null then
    execute format('alter table public.notificaciones drop constraint %I', c);
  end if;
end $$;

alter table public.notificaciones
  add constraint notificaciones_tipo_check
  check (tipo in ('bloqueado', 'aprobado_con_observaciones', 'comentario', 'alerta_bloqueados', 'consenso_completada'));

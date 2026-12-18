-- Consenso · contexto de la corrida: dos bloques de entradas al crearla.
--   decision_previa: decisiones ya tomadas (a mano o en archivo).
--   info_complementaria: información que complementa (dimensiones previas o marco general).
-- Cada entrada trae una casilla: usar_en_redaccion = se integra en la redacción
-- del papel de trabajo (paso 9). Es seguro correrlo más de una vez.

alter table public.consenso_insumos drop constraint if exists consenso_insumos_tipo_check;
alter table public.consenso_insumos
  add constraint consenso_insumos_tipo_check
  check (tipo in ('debate', 'planeacion_macro', 'ejes_transversales', 'transcripcion',
                  'notas_manuales', 'documento_apoyo', 'cuadro_previo',
                  'decision_previa', 'info_complementaria'));

alter table public.consenso_insumos
  add column if not exists usar_en_redaccion boolean not null default false;

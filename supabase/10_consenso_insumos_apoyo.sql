-- Consenso · paso 6 (Reunión): dos insumos opcionales más.
--   documento_apoyo: otro documento que también responde tópicos o preguntas.
--   cuadro_previo: cuadro o respuestas previas trabajadas con otra herramienta.
-- Es seguro correrlo más de una vez.

alter table public.consenso_insumos drop constraint if exists consenso_insumos_tipo_check;
alter table public.consenso_insumos
  add constraint consenso_insumos_tipo_check
  check (tipo in ('debate', 'planeacion_macro', 'ejes_transversales', 'transcripcion',
                  'notas_manuales', 'documento_apoyo', 'cuadro_previo'));

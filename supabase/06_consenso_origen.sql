-- =====================================================================
-- Plataforma VTG — 06_consenso_origen.sql
-- Guarda el link de origen de cada insumo del módulo de consenso, para que
-- quien solo lee la conclusión final pueda abrir los documentos de donde
-- salió. Correr DESPUÉS de 05. Aditiva; se puede correr más de una vez.
-- =====================================================================
alter table public.consenso_insumos
  add column if not exists origen_url text;

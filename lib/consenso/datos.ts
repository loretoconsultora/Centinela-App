import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PASOS_POR_ID, topeTokens, type Subpaso } from "./pasos";
import type { Corrida, CorridaDetalle, Dimension, InsumoResumen, PasoGuardado } from "./tipos";

// Un paso que lleva «corriendo» más de esto se considera caído y se puede repetir.
export const MS_PASO_OBSOLETO = 6 * 60 * 1000;

export async function cargarCorrida(admin: SupabaseClient, id: string) {
  const { data: corrida } = await admin.from("consenso_corridas").select("*").eq("id", id).maybeSingle();
  if (!corrida) return null;
  const { data: dimension } = await admin
    .from("consenso_dimensiones")
    .select("*")
    .eq("id", corrida.dimension_id)
    .single();
  return { corrida: corrida as Corrida, dimension: dimension as Dimension };
}

export async function cargarDetalle(
  admin: SupabaseClient,
  id: string,
  puedeCoordinar: boolean
): Promise<CorridaDetalle | null> {
  const base = await cargarCorrida(admin, id);
  if (!base) return null;

  const [{ data: insumos }, { data: pasos }] = await Promise.all([
    admin
      .from("consenso_insumos")
      .select("id, tipo, nombre, texto_extraido, advertencia, created_at")
      .eq("corrida_id", id)
      .order("created_at"),
    admin.from("consenso_pasos").select("*").eq("corrida_id", id),
  ]);

  const ahora = Date.now();
  const pasosOut: PasoGuardado[] = (pasos ?? []).map((p) => ({
    subpaso: p.subpaso,
    numero: p.numero,
    resultado: p.resultado,
    notas: p.notas,
    estado: p.estado,
    truncado: p.truncado,
    desactualizado: p.desactualizado,
    obsoleto: p.estado === "corriendo" && ahora - new Date(p.updated_at).getTime() > MS_PASO_OBSOLETO,
    error: p.error,
    tokens_entrada: p.tokens_entrada,
    tokens_salida: p.tokens_salida,
    revisado_en: p.revisado_en,
    updated_at: p.updated_at,
  }));
  const insumosOut: InsumoResumen[] = (insumos ?? []).map((i) => ({
    id: i.id,
    tipo: i.tipo,
    nombre: i.nombre,
    caracteres: (i.texto_extraido as string).length,
    advertencia: i.advertencia,
    created_at: i.created_at,
  }));
  const tokens = pasosOut.reduce((s, p) => s + p.tokens_entrada + p.tokens_salida, 0);

  return {
    ...base,
    insumos: insumosOut,
    pasos: pasosOut,
    uso: { tokens, tope: topeTokens(process.env.CONSENSO_MAX_TOKENS_POR_CORRIDA) },
    puedeCoordinar,
  };
}

/**
 * Cuando un paso se vuelve a correr o se edita, los pasos que dependen de él
 * quedan desactualizados: si estaban aprobados vuelven a «por revisar».
 */
export async function marcarSiguientesDesactualizados(
  admin: SupabaseClient,
  corridaId: string,
  subpaso: Subpaso
) {
  const siguientes = PASOS_POR_ID[subpaso].siguientes;
  if (siguientes.length === 0) return;
  const { data } = await admin
    .from("consenso_pasos")
    .select("id, estado, resultado")
    .eq("corrida_id", corridaId)
    .in("subpaso", siguientes);
  for (const p of data ?? []) {
    if (!p.resultado) continue;
    await admin
      .from("consenso_pasos")
      .update({
        desactualizado: true,
        estado: p.estado === "aprobado" ? "por_revisar" : p.estado,
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id);
  }
}

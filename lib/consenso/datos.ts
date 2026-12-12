import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PASOS_POR_ID, topeTokens, type Subpaso } from "./pasos";
import type { Corrida, CorridaDetalle, Dimension, InsumoResumen, PasoGuardado } from "./tipos";

// Un paso que lleva «corriendo» más de esto se considera caído y se puede repetir.
export const MS_PASO_OBSOLETO = 6 * 60 * 1000;

export async function cargarCorrida(admin: SupabaseClient, id: string) {
  const { data: corrida } = await admin.from("consenso_corridas").select("*").eq("id", id).maybeSingle();
  if (!corrida) return null;
  // Dimensión escrita a mano (no está en la lista): se arma una a la medida.
  if (!corrida.dimension_id) {
    const otra: Dimension = {
      id: "otra",
      nombre: (corrida.dimension_otra as string | null) ?? "Otra dimensión",
      parte: null,
      pregunta_detonadora: null,
      nota: null,
      caso_especial: false,
      orden: 99,
    };
    return { corrida: corrida as Corrida, dimension: otra };
  }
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
      .select("id, tipo, nombre, texto_extraido, origen_url, advertencia, created_at")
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
    origen_url: (i.origen_url as string | null) ?? null,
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
    vistaLector: false,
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

/** ¿La corrida ya tiene conclusión final (paso 9A aprobado y al día)? */
export function conclusionFinal(detalle: CorridaDetalle): PasoGuardado | undefined {
  return detalle.pasos.find(
    (p) => p.subpaso === "9A" && p.estado === "aprobado" && !p.desactualizado && !!p.resultado
  );
}

/**
 * Lo que ve quien no es núcleo ni administradora: título, responsable,
 * documentos de origen (con su link) y la conclusión final. Nada de pasos
 * intermedios, notas ni gasto de IA.
 */
export function detalleParaLector(detalle: CorridaDetalle): CorridaDetalle | null {
  const final = conclusionFinal(detalle);
  if (!final) return null;
  return {
    ...detalle,
    pasos: [{ ...final, notas: null, error: null }],
    uso: { tokens: 0, tope: 0 },
    puedeCoordinar: false,
    vistaLector: true,
  };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PASOS_POR_ID, partesDe11, topeTokens, type Subpaso } from "./pasos";
import type { Comentario, Corrida, CorridaDetalle, Dimension, InsumoResumen, PasoGuardado } from "./tipos";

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

/**
 * El paso 10 (comentarios del equipo) no se corre: existe desde que el borrador
 * (9A) está aprobado y queda «por revisar» (abierto) hasta que se cierran los
 * comentarios. Si todavía no tiene fila, se crea.
 */
export async function asegurarPaso10(admin: SupabaseClient, corridaId: string) {
  const { data } = await admin
    .from("consenso_pasos")
    .select("subpaso, estado, desactualizado")
    .eq("corrida_id", corridaId)
    .in("subpaso", ["9A", "10"]);
  const nueve = (data ?? []).find((p) => p.subpaso === "9A");
  const diez = (data ?? []).find((p) => p.subpaso === "10");
  if (diez || !nueve || nueve.estado !== "aprobado" || nueve.desactualizado) return;
  await admin.from("consenso_pasos").upsert(
    {
      corrida_id: corridaId,
      subpaso: "10",
      numero: 10,
      estado: "por_revisar",
      resultado: "Ronda de comentarios del equipo",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "corrida_id,subpaso", ignoreDuplicates: true }
  );
}

export async function cargarDetalle(
  admin: SupabaseClient,
  id: string,
  puedeCoordinar: boolean
): Promise<CorridaDetalle | null> {
  const base = await cargarCorrida(admin, id);
  if (!base) return null;
  await asegurarPaso10(admin, id);

  const [{ data: insumos }, { data: pasos }, { data: comentarios }] = await Promise.all([
    admin
      .from("consenso_insumos")
      .select("id, tipo, nombre, texto_extraido, origen_url, advertencia, created_at")
      .eq("corrida_id", id)
      .order("created_at"),
    admin.from("consenso_pasos").select("*").eq("corrida_id", id),
    admin
      .from("consenso_comentarios")
      .select("id, autor_id, autor_nombre, origen, seccion, texto, archivo_nombre, decision, decision_texto, created_at")
      .eq("corrida_id", id)
      .order("created_at"),
  ]);
  const revisoresIds = (base.corrida.revisores ?? []) as string[];
  const { data: perfilesRev } = revisoresIds.length
    ? await admin.from("profiles").select("id, nombre, email").in("id", revisoresIds)
    : { data: [] as { id: string; nombre: string | null; email: string }[] };
  const revisores = revisoresIds.map((rid) => {
    const p = (perfilesRev ?? []).find((x) => x.id === rid);
    return { id: rid, nombre: p ? (p.nombre ?? p.email) : "Persona sin cuenta activa" };
  });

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
    esRevisor: false,
    tipologia: base.corrida.tipologia ?? "A",
    revisores,
    comentarios: (comentarios ?? []) as Comentario[],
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

const vigente = (p: PasoGuardado | undefined) =>
  !!p && p.estado === "aprobado" && !p.desactualizado && !!p.resultado;

/** Borrador (9A) aprobado y al día: lo que se comparte con el equipo para comentar. */
export function borradorAprobado(detalle: CorridaDetalle): PasoGuardado | undefined {
  const p = detalle.pasos.find((x) => x.subpaso === "9A");
  return vigente(p) ? p : undefined;
}

/**
 * Conclusión final de la corrida: la versión corregida (paso 11) aprobada y al
 * día. Con ella la corrida queda «Completada».
 */
export function conclusionFinal(detalle: CorridaDetalle): PasoGuardado | undefined {
  const p = detalle.pasos.find((x) => x.subpaso === "11");
  return vigente(p) ? p : undefined;
}

/**
 * Lo que ve quien no es núcleo ni administradora: título, responsable,
 * documentos de origen (con su link) y, según el caso, la versión corregida
 * final o —solo si fue elegida como revisora— el borrador para comentar y sus
 * propios comentarios. Nada de pasos intermedios, notas ni gasto de IA.
 */
export function detalleParaLector(detalle: CorridaDetalle, usuarioId: string): CorridaDetalle | null {
  const esRevisor = detalle.revisores.some((r) => r.id === usuarioId);
  const final = conclusionFinal(detalle);
  const borrador = esRevisor ? borradorAprobado(detalle) : undefined;
  if (!final && !borrador) return null;
  const paso = final
    ? { ...final, resultado: partesDe11(final.resultado).version, notas: null, error: null }
    : { ...borrador!, notas: null, error: null };
  return {
    ...detalle,
    pasos: [paso],
    uso: { tokens: 0, tope: 0 },
    puedeCoordinar: false,
    vistaLector: true,
    modoLector: final ? "final" : "borrador",
    esRevisor,
    revisores: [],
    comentarios: detalle.comentarios.filter((c) => c.autor_id === usuarioId),
  };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { partesDe11 } from "./pasos";

export interface SeccionCompilado {
  dimension_id: string | null;
  dimension: string;
  corrida_id: string;
  titulo: string;
  responsable: string;
  texto: string;
  fecha: string;
}

export interface Compilado {
  secciones: SeccionCompilado[];
  /** Dimensiones de la lista que todavía no tienen versión corregida aprobada. */
  faltan: string[];
}

/**
 * Paso 12: junta, en el orden de las dimensiones, la versión corregida (paso 11
 * aprobado) de cada una. Si hay más de una corrida completa de la misma
 * dimensión, usa la más reciente.
 */
export async function cargarCompilado(admin: SupabaseClient): Promise<Compilado> {
  const [{ data: dimensiones }, { data: corridas }] = await Promise.all([
    admin.from("consenso_dimensiones").select("id, nombre, orden").order("orden"),
    admin
      .from("consenso_corridas")
      .select("id, titulo, dimension_id, dimension_otra, responsable_nombre")
      .order("created_at", { ascending: false }),
  ]);
  const ids = (corridas ?? []).map((c) => c.id as string);
  const { data: pasos } = ids.length
    ? await admin
        .from("consenso_pasos")
        .select("corrida_id, resultado, revisado_en, updated_at")
        .in("corrida_id", ids)
        .eq("subpaso", "11")
        .eq("estado", "aprobado")
        .eq("desactualizado", false)
    : { data: [] as { corrida_id: string; resultado: string | null; revisado_en: string | null; updated_at: string }[] };

  const completas = (corridas ?? [])
    .map((c) => ({ c, p: (pasos ?? []).find((x) => x.corrida_id === c.id) }))
    .filter((x): x is { c: NonNullable<typeof x.c>; p: NonNullable<typeof x.p> } => !!x.p && !!x.p.resultado);

  const secciones: SeccionCompilado[] = [];
  const faltan: string[] = [];
  const armar = (c: (typeof completas)[number]["c"], p: (typeof completas)[number]["p"], dimension: string): SeccionCompilado => ({
    dimension_id: (c.dimension_id as string | null) ?? null,
    dimension,
    corrida_id: c.id as string,
    titulo: c.titulo as string,
    responsable: c.responsable_nombre as string,
    texto: partesDe11(p.resultado).version,
    fecha: (p.revisado_en ?? p.updated_at) as string,
  });
  for (const d of dimensiones ?? []) {
    const hallada = completas.find((x) => x.c.dimension_id === d.id); // la lista viene de la más reciente a la más antigua
    if (hallada) secciones.push(armar(hallada.c, hallada.p, d.nombre as string));
    else faltan.push(d.nombre as string);
  }
  for (const x of completas.filter((y) => !y.c.dimension_id)) {
    secciones.push(armar(x.c, x.p, (x.c.dimension_otra as string | null) ?? "Otra dimensión"));
  }
  return { secciones, faltan };
}

/**
 * Deja solo las secciones elegidas, en el orden en que vienen los ids. Sin ids,
 * devuelve todas en el orden de las dimensiones.
 */
export function elegirSecciones(secciones: SeccionCompilado[], ids: string[] | null): SeccionCompilado[] {
  if (!ids || ids.length === 0) return secciones;
  const porId = new Map(secciones.map((s) => [s.corrida_id, s]));
  return ids.map((id) => porId.get(id)).filter((s): s is SeccionCompilado => !!s);
}

/** Un solo documento en markdown con todas las dimensiones, cada una con su firma. */
export function compiladoAMarkdown(secciones: SeccionCompilado[]): string {
  // Los títulos de cada conclusión bajan un nivel para quedar dentro de su dimensión.
  const bajar = (t: string) => t.replace(/^(#{1,2})(\s)/gm, "$1#$2");
  return secciones
    .map(
      (s) =>
        `# ${s.dimension}\n\n*${s.titulo}*\n\n${bajar(s.texto)}\n\n**Responsable de la dimensión:** ${s.responsable}`
    )
    .join("\n\n");
}

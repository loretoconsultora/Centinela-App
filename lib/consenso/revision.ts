// Paso 8 (revisión humana): la tabla de revisión nace del prellenado del paso 7
// y la completa la persona responsable de la dimensión. Se guarda como JSON en
// el resultado del paso. Lógica pura, sin base de datos, para poder probarla.

export type MarcaRevision = "ok" | "editado" | "no";

export interface FilaRevision {
  /** «Tópico N · nombre», tal como salió del paso 7. */
  topico: string;
  pregunta: string;
  /** Respuesta propuesta por el paso 7 (por validar). */
  propuesta: string;
  quien: string;
  fragmento: string;
  /** Estado del paso 7: «Dicho con claridad», «No se discutió», etc. */
  estado: string;
  /** ✔ validada tal cual · ✎ validada con cambios · ✘ sin decisión. */
  marca: MarcaRevision | null;
  decision: string;
  donde: string;
  anexo: boolean;
  notas: string;
}

export interface Revision {
  v: 1;
  filas: FilaRevision[];
}

export const SIMBOLO_MARCA: Record<MarcaRevision, string> = { ok: "✔", editado: "✎", no: "✘" };
export const ETIQUETA_MARCA: Record<MarcaRevision, string> = {
  ok: "Validada tal cual",
  editado: "Validada con cambios",
  no: "Sin decisión",
};

const sinFormato = (t: string) => t.replace(/\*\*|__/g, "").replace(/<br\s*\/?>/gi, " ").trim();

/** Separa una fila de tabla markdown en celdas (respeta \| escapados). */
export function celdasDeFila(linea: string): string[] {
  let l = linea.trim();
  if (l.startsWith("|")) l = l.slice(1);
  if (l.endsWith("|") && !l.endsWith("\\|")) l = l.slice(0, -1);
  return l
    .split(/(?<!\\)\|/)
    .map((c) => c.replace(/\\\|/g, "|").trim());
}

const esFilaTabla = (l: string) => l.trim().startsWith("|") && l.trim().length > 1;
const esSeparador = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

export interface TablaMd {
  encabezado: string[];
  filas: string[][];
  /** Índice de línea donde termina la tabla (exclusivo). */
  fin: number;
}

/** Encuentra todas las tablas markdown de un texto. */
export function tablasDe(texto: string): TablaMd[] {
  const lineas = texto.replace(/\r/g, "").split("\n");
  const tablas: TablaMd[] = [];
  let i = 0;
  while (i < lineas.length) {
    if (esFilaTabla(lineas[i]) && i + 1 < lineas.length && esSeparador(lineas[i + 1])) {
      const encabezado = celdasDeFila(lineas[i]);
      const filas: string[][] = [];
      let j = i + 2;
      while (j < lineas.length && esFilaTabla(lineas[j])) {
        filas.push(celdasDeFila(lineas[j]));
        j++;
      }
      tablas.push({ encabezado, filas, fin: j });
      i = j;
    } else i++;
  }
  return tablas;
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/**
 * Lee la tabla de prellenado del paso 7 (la que tiene Pregunta y Respuesta
 * propuesta) y arma las filas de revisión. Devuelve null si no la encuentra.
 */
export function revisionDesdePaso7(texto: string): Revision | null {
  const tabla = tablasDe(texto).find((t) => {
    const h = t.encabezado.map(norm);
    return h.some((c) => c.includes("pregunta")) && h.some((c) => c.includes("respuesta"));
  });
  if (!tabla) return null;
  const h = tabla.encabezado.map(norm);
  const col = (...claves: string[]) => h.findIndex((c) => claves.some((k) => c.includes(k)));
  const iTop = col("topico");
  const iPre = col("pregunta");
  const iRes = col("respuesta");
  const iQui = col("quien");
  const iFra = col("fragmento");
  const iEst = col("estado");
  const dato = (fila: string[], i: number) => (i >= 0 && i < fila.length ? sinFormato(fila[i]) : "");

  const filas: FilaRevision[] = tabla.filas
    .filter((f) => dato(f, iPre).length > 0)
    .map((f) => ({
      topico: dato(f, iTop),
      pregunta: dato(f, iPre),
      propuesta: dato(f, iRes),
      quien: dato(f, iQui),
      fragmento: dato(f, iFra),
      estado: dato(f, iEst),
      marca: null,
      decision: "",
      donde: "",
      anexo: false,
      notas: "",
    }));
  return filas.length > 0 ? { v: 1, filas } : null;
}

/** Texto del paso 7 que viene después de la tabla de prellenado (lo dicho fuera de las preguntas). */
export function restoDelPaso7(texto: string): string {
  const lineas = texto.replace(/\r/g, "").split("\n");
  const tabla = tablasDe(texto).find((t) => {
    const h = t.encabezado.map(norm);
    return h.some((c) => c.includes("pregunta")) && h.some((c) => c.includes("respuesta"));
  });
  if (!tabla) return "";
  return lineas.slice(tabla.fin).join("\n").trim();
}

export function leerRevision(texto: string | null | undefined): Revision | null {
  if (!texto) return null;
  try {
    const r = JSON.parse(texto) as Revision;
    if (r && r.v === 1 && Array.isArray(r.filas)) return r;
  } catch {
    /* no es JSON */
  }
  return null;
}

export function escribirRevision(r: Revision): string {
  return JSON.stringify(r);
}

/** ¿Ya se tomó alguna decisión? (para avisar antes de volver a generar la tabla) */
export function tieneAvance(r: Revision | null): boolean {
  return !!r && r.filas.some((f) => f.marca !== null || f.decision.trim() || f.notas.trim() || f.donde.trim());
}

/** Qué falta para poder aprobar la revisión. Lista vacía = lista para aprobar. */
export function pendientesDeRevision(r: Revision): string[] {
  const faltas: string[] = [];
  r.filas.forEach((f, i) => {
    const ref = `Fila ${i + 1} (${f.topico || "sin tópico"})`;
    if (!f.marca) faltas.push(`${ref}: falta el check (✔, ✎ o ✘).`);
    else if ((f.marca === "ok" || f.marca === "editado") && !f.decision.trim()) {
      faltas.push(`${ref}: falta la decisión final.`);
    }
  });
  return faltas;
}

/**
 * «Validar todo»: a las filas todavía sin check les pone ✔ (validada tal cual) con la propuesta
 * como decisión final y sin ir a anexo, es decir, todo va en el documento. Las filas sin
 * propuesta (no se discutió) no se pueden validar: quedan con ✘ (sin decisión). Las filas que ya
 * tienen check no se tocan.
 */
export function validarTodo(r: Revision): { revision: Revision; validadas: number; sinDecision: number } {
  let validadas = 0;
  let sinDecision = 0;
  const filas = r.filas.map((f) => {
    if (f.marca) return f;
    if (f.propuesta.trim()) {
      validadas++;
      return { ...f, marca: "ok" as const, decision: f.decision.trim() ? f.decision : f.propuesta, anexo: false };
    }
    sinDecision++;
    return { ...f, marca: "no" as const };
  });
  return { revision: { ...r, filas }, validadas, sinDecision };
}

export const filasValidadas = (r: Revision) => r.filas.filter((f) => f.marca === "ok" || f.marca === "editado");

const celda = (t: string) => t.replace(/\|/g, "\\|").replace(/\s*\n+\s*/g, " ").trim();

/** Tabla markdown de la revisión (solo las filas validadas, o todas). */
export function revisionAMarkdown(r: Revision, solo: "validadas" | "todas" = "todas"): string {
  const filas = solo === "validadas" ? filasValidadas(r) : r.filas;
  const enc = "| Tópico | Pregunta | Check | Decisión final | Dónde se concreta | Anexo | Notas |";
  const sep = "|---|---|---|---|---|---|---|";
  const cuerpo = filas.map(
    (f) =>
      `| ${celda(f.topico)} | ${celda(f.pregunta)} | ${f.marca ? SIMBOLO_MARCA[f.marca] : "—"} | ${celda(f.decision)} | ${celda(f.donde)} | ${f.anexo ? "Sí" : "No"} | ${celda(f.notas)} |`
  );
  return [enc, sep, ...cuerpo].join("\n");
}

/**
 * Vista en tabla del papel de trabajo: una fila por decisión validada, en el orden de los
 * tópicos (✔ validada tal cual, ✎ validada con cambios). Sale directo del paso 8, sin IA.
 */
export function tablaDeDecisiones(r: Revision): string {
  const enc = "| Tópico | Pregunta | Decisión final | Dónde se concreta | Anexo |";
  const sep = "|---|---|---|---|---|";
  const cuerpo = filasValidadas(r).map(
    (f) =>
      `| ${celda(f.topico)} | ${celda(f.pregunta)} | ${celda(f.decision)}${f.marca === "editado" ? " ✎" : ""} | ${celda(f.donde) || "—"} | ${f.anexo ? "Sí" : "No"} |`
  );
  return [enc, sep, ...cuerpo].join("\n");
}

/** Texto para mostrar un paso 8 guardado (JSON) como tabla en la vista completa. */
export function textoVisibleDePaso8(resultado: string): string {
  const r = leerRevision(resultado);
  return r ? revisionAMarkdown(r, "todas") : resultado;
}

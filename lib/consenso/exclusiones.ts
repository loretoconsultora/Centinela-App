// Lo que se decidió dejar fuera (marcado «Anexo: Sí» en el paso 8, o tópicos sin ninguna
// decisión validada) no debe arrastrarse a la redacción final: va solo al anexo de
// pendientes. Lógica pura, sin base de datos, para poder probarla.

import { filasValidadas, type FilaRevision, type Revision } from "./revision";

/** Número de un tópico a partir de «Tópico 3 · nombre», «3 · nombre» o «3». */
export function numeroDeTopico(texto: string): number | null {
  const m = texto.replace(/[*_#]/g, "").trim().match(/^(?:t[óo]pico\s+)?(\d+)\b/i);
  return m ? Number(m[1]) : null;
}

/** Filas validadas (✔ o ✎) que sí entran a la redacción: las marcadas para anexo se quedan fuera. */
export const filasParaRedaccion = (r: Revision): FilaRevision[] => filasValidadas(r).filter((f) => !f.anexo);

/** Tópicos que sí se redactan: los que tienen al menos una decisión validada fuera de anexo. */
export function topicosARedactar(r: Revision): Set<number> {
  const s = new Set<number>();
  for (const f of filasParaRedaccion(r)) {
    const n = numeroDeTopico(f.topico);
    if (n !== null) s.add(n);
  }
  return s;
}

const esTituloTopico = (l: string) => /^\s*(#{1,6}\s*)?[*_]*\s*t[óo]pico\s+\d+\b/i.test(l);
const esOtroTitulo = (l: string) => /^\s*#{1,6}\s+\S/.test(l) && !esTituloTopico(l);
const primeraCelda = (l: string) => {
  const m = l.trim().match(/^\|\s*([^|]*)\|/);
  return m ? m[1] : null;
};

/**
 * Deja solo las secciones «Tópico N · …» cuyo número está en `numeros`. También quita, en las
 * tablas que juntan varios tópicos (como el cuadro resumen), las filas de los demás.
 * Si no hay ninguna sección con título de tópico, devuelve el texto tal cual.
 */
export function filtrarPorTopicos(md: string, numeros: Set<number>): string {
  if (!md || numeros.size === 0) return md;
  const lineas = md.split("\n");
  if (!lineas.some(esTituloTopico)) return md;
  const salida: string[] = [];
  let incluir = true;
  for (const l of lineas) {
    if (esTituloTopico(l)) {
      const n = numeroDeTopico(l.replace(/^\s*#{1,6}\s*/, ""));
      incluir = n === null || numeros.has(n);
    } else if (esOtroTitulo(l)) {
      incluir = true;
    }
    if (!incluir) continue;
    const celda = primeraCelda(l);
    if (celda !== null && /^\s*[*_]*\s*(t[óo]pico\s+)?\d+\b/i.test(celda)) {
      const n = numeroDeTopico(celda);
      if (n !== null && !numeros.has(n) && /t[óo]pico/i.test(celda)) continue;
    }
    salida.push(l);
  }
  return salida.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Lista legible de lo que quedó fuera de la redacción, con el motivo. */
export function excluidasDeRedaccion(r: Revision): string[] {
  const lineas: string[] = [];
  for (const f of r.filas) {
    const donde = `${f.topico || "sin tópico"} · ${f.pregunta}`.replace(/\s+/g, " ").trim();
    if (f.marca === "no") lineas.push(`- ${donde} (sin decisión: va al anexo de pendientes)`);
    else if ((f.marca === "ok" || f.marca === "editado") && f.anexo) {
      lineas.push(`- ${donde} (marcada para anexo: va al anexo de pendientes)`);
    }
  }
  return lineas;
}

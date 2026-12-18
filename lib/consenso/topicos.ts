// Tabla de tópicos del paso 1A (N.º | Tópico | Qué abarca | Quiénes lo tocaron): se lee,
// se edita fila por fila (lápiz y bote de basura) y se vuelve a escribir en markdown.
// Lógica pura, sin dependencias de servidor.

export interface TablaTopicos {
  /** Todo lo que viene antes de la tabla. */
  antes: string;
  encabezado: string[];
  filas: string[][];
  /** Todo lo que viene después (por ejemplo, la tabla de partes sin ubicar). */
  despues: string;
}

const esLineaTabla = (l: string) => l.trim().startsWith("|");
const celdasDe = (l: string) =>
  l
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim());
const esSeparador = (l: string) => celdasDe(l).every((c) => /^:?-{2,}:?$/.test(c));

/** Lee la primera tabla cuyo encabezado menciona «tópico». Si no hay, devuelve null. */
export function leerTablaTopicos(md: string): TablaTopicos | null {
  const lineas = md.split("\n");
  let i = 0;
  while (i < lineas.length) {
    if (!esLineaTabla(lineas[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < lineas.length && esLineaTabla(lineas[j])) j++;
    const bloque = lineas.slice(i, j);
    const encabezado = celdasDe(bloque[0]);
    if (bloque.length >= 2 && esSeparador(bloque[1]) && encabezado.some((c) => /t[oó]pico/i.test(c))) {
      const filas = bloque
        .slice(2)
        .map(celdasDe)
        .map((f) => {
          const r = f.slice(0, encabezado.length);
          while (r.length < encabezado.length) r.push("");
          return r;
        });
      return {
        antes: lineas.slice(0, i).join("\n").trimEnd(),
        encabezado,
        filas,
        despues: lineas.slice(j).join("\n").trim(),
      };
    }
    i = j;
  }
  return null;
}

const esColumnaNumero = (t: TablaTopicos) => /^(n\.?\s*[º°o]|#|n[úu]m)/i.test(t.encabezado[0] ?? "");

/** Vuelve a numerar la primera columna (1, 2, 3…) si es la de N.º. */
export function renumerar(t: TablaTopicos): TablaTopicos {
  if (!esColumnaNumero(t)) return t;
  return { ...t, filas: t.filas.map((f, n) => [String(n + 1), ...f.slice(1)]) };
}

const limpiarCelda = (c: string) => c.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();

export function escribirTablaTopicos(t: TablaTopicos): string {
  const n = renumerar(t);
  const linea = (cs: string[]) => `| ${cs.map(limpiarCelda).join(" | ")} |`;
  const tabla = [
    linea(n.encabezado),
    `|${n.encabezado.map(() => "---").join("|")}|`,
    ...n.filas.map(linea),
  ].join("\n");
  return [n.antes, tabla, n.despues].filter((p) => p.length > 0).join("\n\n");
}

export function quitarFila(t: TablaTopicos, indice: number): TablaTopicos {
  return renumerar({ ...t, filas: t.filas.filter((_, i) => i !== indice) });
}

/** Quita varias filas a la vez (por posición) y renumera. */
export function quitarFilas(t: TablaTopicos, indices: number[]): TablaTopicos {
  const fuera = new Set(indices);
  return renumerar({ ...t, filas: t.filas.filter((_, i) => !fuera.has(i)) });
}

export function cambiarFila(t: TablaTopicos, indice: number, valores: string[]): TablaTopicos {
  return { ...t, filas: t.filas.map((f, i) => (i === indice ? valores : f)) };
}

export function agregarFila(t: TablaTopicos, valores: string[]): TablaTopicos {
  return renumerar({ ...t, filas: [...t.filas, valores] });
}

const ENCABEZADO_PROPIOS = ["N.º", "Tópico", "Qué abarca (una línea)", "Quiénes lo tocaron"];
const tablaDeFilas = (filas: string[][]): string =>
  escribirTablaTopicos({
    antes: "",
    encabezado: ENCABEZADO_PROPIOS,
    filas: filas.map((f) => ["", f[0].trim(), f[1].trim(), f[2].trim()]),
    despues: "",
  });

/**
 * Convierte la lista de tópicos que carga la persona en la tabla del paso 1A.
 * Acepta una tabla markdown con una columna de tópico, o una lista de líneas
 * («1. Definición de inclusión: qué abarca», «- Formación docente», …).
 * Devuelve null si no encuentra ningún tópico.
 */
export function topicosDeTexto(texto: string): string | null {
  const t = leerTablaTopicos(texto);
  if (t && t.filas.length) {
    const iTop = t.encabezado.findIndex((c) => /t[oó]pico/i.test(c));
    const iQue = t.encabezado.findIndex((c) => /(qu[eé] abarca|descripci|alcance)/i.test(c));
    const iQui = t.encabezado.findIndex((c) => /(qui[eé]n|autor|participa)/i.test(c));
    const filas = t.filas
      .map((f) => [f[iTop] ?? "", iQue >= 0 ? f[iQue] ?? "" : "", iQui >= 0 ? f[iQui] ?? "" : ""])
      .filter((f) => f[0].trim());
    return filas.length ? tablaDeFilas(filas) : null;
  }
  const filas: string[][] = [];
  for (const crudo of texto.split("\n")) {
    const l = crudo
      .replace(/^\s*(?:[-*•]|\d+\s*[.)\-–])\s*/, "")
      .replace(/[*_#]/g, "")
      .trim();
    if (!l || /^t[oó]picos\b/i.test(l) || /^t[oó]pico\b.*:$/i.test(l)) continue;
    // «Abarca: …» y «Quiénes lo tocaron: …» son datos del tópico anterior, no tópicos nuevos.
    const abarca = l.match(/^(?:qu[eé]\s+)?(?:abarca|descripci[oó]n|alcance)\s*[:\-–—]\s*(.*)$/i);
    const quienes = l.match(/^(?:qui[eé]nes?(?:\s+lo\s+tocaron)?|autores?|participantes?)\s*[:\-–—]\s*(.*)$/i);
    if (abarca || quienes) {
      const ultima = filas[filas.length - 1];
      if (ultima) {
        const k = abarca ? 1 : 2;
        const valor = (abarca ?? quienes)![1].trim();
        ultima[k] = [ultima[k], valor].filter(Boolean).join(" ");
      }
      continue;
    }
    const sinPrefijo = l.replace(/^t[oó]pico\s+\d+\s*(?:[·:.\-–—]\s*)?/i, "").trim() || l;
    const m = sinPrefijo.match(/^(.+?)\s*(?::|\s[—–-]\s)\s*(.+)$/);
    filas.push(m ? [m[1].trim(), m[2].trim(), ""] : [sinPrefijo, "", ""]);
  }
  return filas.length ? tablaDeFilas(filas) : null;
}

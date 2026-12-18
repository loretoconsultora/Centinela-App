// Paso 4 · opción 2: el cuadro resumen se hizo fuera de la plataforma y se carga a mano
// (texto pegado, archivo o link). Aquí se convierte a tabla markdown y se coloca en el
// resultado del paso 4. Sin dependencias de servidor, salvo mammoth para leer Word.

import * as mammoth from "mammoth";

export const TITULO_CUADRO = "Cuadro resumen · síntesis por tópico";
export const NOTA_CUADRO_PROPIO = "_Cuadro cargado manualmente (hecho fuera de la plataforma)._";

const celda = (t: string) => t.replace(/\|/g, "\\|").replace(/\s*\n+\s*/g, " ").replace(/\s{2,}/g, " ").trim();

/** Filas (arreglos de celdas) → tabla markdown; la primera fila es el encabezado. */
export function filasAMarkdown(filas: string[][]): string {
  const ancho = Math.max(...filas.map((f) => f.length));
  const norm = filas.map((f) => Array.from({ length: ancho }, (_, i) => celda(f[i] ?? "")));
  const linea = (cs: string[]) => `| ${cs.join(" | ")} |`;
  return [linea(norm[0]), `|${norm[0].map(() => "---").join("|")}|`, ...norm.slice(1).map(linea)].join("\n");
}

/** Texto copiado de una tabla de Docs/Sheets/Excel: columnas separadas por tabulador. */
export function tsvAMarkdown(texto: string): string | null {
  const filas = texto
    .split("\n")
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => l.trim());
  if (filas.length < 2 || filas.filter((l) => l.includes("\t")).length < 2) return null;
  return filasAMarkdown(filas.map((l) => l.split("\t")));
}

/** CSV simple (con comillas) → tabla markdown. */
export function csvAMarkdown(csv: string): string | null {
  const filas: string[][] = [];
  let fila: string[] = [];
  let actual = "";
  let comillas = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (comillas) {
      if (c === '"' && csv[i + 1] === '"') {
        actual += '"';
        i++;
      } else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") {
      fila.push(actual);
      actual = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && csv[i + 1] === "\n") i++;
      fila.push(actual);
      actual = "";
      if (fila.some((x) => x.trim())) filas.push(fila);
      fila = [];
    } else actual += c;
  }
  fila.push(actual);
  if (fila.some((x) => x.trim())) filas.push(fila);
  return filas.length >= 2 ? filasAMarkdown(filas) : null;
}

const sinEtiquetas = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** HTML de Word (mammoth) → texto con las tablas convertidas a markdown. */
export function htmlAMarkdown(html: string): string {
  const conTablas = html.replace(/<table[\s\S]*?<\/table>/gi, (t) => {
    const filas = [...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) =>
      [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => sinEtiquetas(c[1]).trim())
    );
    return filas.length ? `\n\n${filasAMarkdown(filas)}\n\n` : "";
  });
  return sinEtiquetas(conTablas.replace(/<\/(p|h[1-6]|li)>/gi, "\n"))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Word (.docx) con tablas → markdown. */
export async function docxAMarkdown(buffer: Buffer): Promise<string> {
  const { value } = await mammoth.convertToHtml({ buffer });
  return htmlAMarkdown(value);
}

const hayTablaMarkdown = (t: string) => /^\s*\|.*\|\s*\n\s*\|\s*:?-{2,}/m.test(t);

/**
 * Deja el texto en forma de cuadro: respeta una tabla markdown, convierte lo copiado de una
 * tabla (tabuladores) y, si no hay tabla, lo deja como texto.
 */
export function textoACuadro(texto: string): string {
  const t = texto.trim();
  if (hayTablaMarkdown(t)) return t;
  return tsvAMarkdown(t) ?? t;
}

/** Texto (sin la sección del cuadro) y cuadro del resultado del paso 4. */
export function partesDelPaso4(resultado: string | null | undefined): { detalle: string; cuadro: string } {
  const texto = (resultado ?? "").trim();
  const i = texto.toLowerCase().indexOf("cuadro resumen");
  if (i < 0) return { detalle: texto, cuadro: "" };
  const inicio = texto.lastIndexOf("\n", i) + 1;
  return { detalle: texto.slice(0, inicio).trim(), cuadro: texto.slice(inicio).trim() };
}

/** Pone el cuadro cargado a mano en el resultado del paso 4 (reemplaza el que hubiera). */
export function conCuadroPropio(resultado: string | null | undefined, cuadro: string): string {
  const { detalle } = partesDelPaso4(resultado);
  const bloque = `## ${TITULO_CUADRO}\n\n${NOTA_CUADRO_PROPIO}\n\n${cuadro.trim()}`;
  return detalle ? `${detalle}\n\n${bloque}` : bloque;
}

/** Link de Google Doc → docx exportado; de Google Sheet → csv. Devuelve null si no es de Google. */
export async function cuadroDeLinkGoogle(url: string): Promise<string | null> {
  const doc = url.match(/\/document\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  const hoja = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)?.[1];
  if (!doc && !hoja) return null;
  const nombre = doc ? "Google Doc" : "Google Sheet";
  const exportUrl = doc
    ? `https://docs.google.com/document/d/${doc}/export?format=docx`
    : `https://docs.google.com/spreadsheets/d/${hoja}/export?format=csv`;
  const sinPermiso = new Error(
    `No se pudo leer el ${nombre}: Google pide iniciar sesión. En Compartir, deja el acceso en «Cualquier persona con el enlace» (lector), o copia la tabla y pégala aquí.`
  );
  let res: Response;
  try {
    res = await fetch(exportUrl, {
      signal: AbortSignal.timeout(120_000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; Centinela/1.0)" },
    });
  } catch {
    throw new Error(`No se pudo conectar con Google para leer el ${nombre}. Prueba de nuevo, o copia la tabla y pégala aquí.`);
  }
  if (res.url.includes("accounts.google.com")) throw sinPermiso;
  if (!res.ok) throw new Error(`No se pudo leer el ${nombre} (Google respondió ${res.status}). Copia la tabla y pégala aquí.`);
  if ((res.headers.get("content-type") ?? "").includes("text/html")) throw sinPermiso;
  if (doc) return docxAMarkdown(Buffer.from(await res.arrayBuffer()));
  return csvAMarkdown(await res.text());
}

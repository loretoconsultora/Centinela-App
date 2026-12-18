// Descarga de la conclusión (paso 9A) y del anexo (9B) en Word y PDF.
// El texto viene en markdown (títulos, párrafos, listas y tablas); aquí se
// convierte a bloques y se dibuja con docx (Word) y pdf-lib (PDF).

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { celdasDeFila } from "./revision";

export type Bloque =
  | { t: "h"; nivel: 1 | 2 | 3; texto: string }
  | { t: "p"; texto: string }
  | { t: "li"; texto: string; marca: string }
  | { t: "tabla"; filas: string[][] };

const esFilaTabla = (l: string) => l.trim().startsWith("|") && l.trim().length > 1;
const esSeparador = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

/** Convierte markdown simple en bloques. */
export function bloquesDeMarkdown(md: string): Bloque[] {
  const lineas = md.replace(/\r/g, "").split("\n");
  const bloques: Bloque[] = [];
  let parrafo: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ t: "p", texto: parrafo.join(" ").trim() });
    parrafo = [];
  };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    const h = l.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      cerrarParrafo();
      bloques.push({ t: "h", nivel: Math.min(h[1].length, 3) as 1 | 2 | 3, texto: h[2].trim() });
      continue;
    }
    if (esFilaTabla(l) && i + 1 < lineas.length && esSeparador(lineas[i + 1])) {
      cerrarParrafo();
      const filas: string[][] = [celdasDeFila(l)];
      i += 2;
      while (i < lineas.length && esFilaTabla(lineas[i])) {
        filas.push(celdasDeFila(lineas[i]));
        i++;
      }
      i--;
      bloques.push({ t: "tabla", filas });
      continue;
    }
    const li = l.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
    if (li) {
      cerrarParrafo();
      bloques.push({ t: "li", marca: /\d/.test(li[1]) ? li[1] : "•", texto: li[2].trim() });
      continue;
    }
    if (!l.trim()) {
      cerrarParrafo();
      continue;
    }
    parrafo.push(l.trim());
  }
  cerrarParrafo();
  return bloques;
}

export interface DatosExport {
  titulo: string;
  subtitulo: string; // p. ej. dimensión
  parte: "conclusion" | "anexo" | "borrador" | "compilado" | "tabla";
  responsable: string;
  fecha: string;
  markdown: string;
}

const NOMBRE_PARTE = {
  conclusion: "Conclusión final",
  anexo: "Anexo de pendientes",
  borrador: "Borrador para comentarios",
  tabla: "Tabla de decisiones",
  compilado: "Compilado de conclusiones",
} as const;

/** Nombre de archivo seguro (sin acentos ni caracteres raros). */
export function nombreArchivo(d: DatosExport, ext: "docx" | "pdf"): string {
  const base = `${NOMBRE_PARTE[d.parte]} - ${d.titulo}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 80);
  return `${base || "documento"}.${ext}`;
}

// ───────────────────────── Word ─────────────────────────

/** **negrita** y *cursiva* en línea → TextRuns. */
function corridas(texto: string, base: { bold?: boolean; size?: number } = {}): TextRun[] {
  const partes = texto.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).filter(Boolean);
  return partes.map((p) => {
    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) return new TextRun({ ...base, text: p.slice(2, -2), bold: true });
    if (p.startsWith("*") && p.endsWith("*") && p.length > 2) return new TextRun({ ...base, text: p.slice(1, -1), italics: true });
    return new TextRun({ ...base, text: p });
  });
}

export async function generarDocx(d: DatosExport): Promise<Buffer> {
  const hijos: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: d.titulo, bold: true })] }),
    new Paragraph({ children: [new TextRun({ text: `${NOMBRE_PARTE[d.parte]} · ${d.subtitulo}`, color: "555555" })] }),
    new Paragraph({ children: [new TextRun({ text: `Responsable: ${d.responsable} · ${d.fecha}`, color: "555555" })], spacing: { after: 240 } }),
  ];
  const niveles = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  for (const b of bloquesDeMarkdown(d.markdown)) {
    if (b.t === "h") hijos.push(new Paragraph({ heading: niveles[b.nivel - 1], children: corridas(b.texto, { bold: true }), spacing: { before: 240, after: 80 } }));
    else if (b.t === "p") hijos.push(new Paragraph({ children: corridas(b.texto), spacing: { after: 120 } }));
    else if (b.t === "li") hijos.push(new Paragraph({ children: [new TextRun({ text: `${b.marca} ` }), ...corridas(b.texto)], indent: { left: 360, hanging: 240 }, spacing: { after: 60 } }));
    else {
      const columnas = Math.max(...b.filas.map((f) => f.length));
      const ancho = Math.floor(9000 / columnas);
      hijos.push(
        new Table({
          width: { size: 9000, type: WidthType.DXA },
          columnWidths: Array(columnas).fill(ancho),
          rows: b.filas.map(
            (fila, i) =>
              new TableRow({
                tableHeader: i === 0,
                children: Array.from({ length: columnas }, (_, c) =>
                  new TableCell({
                    width: { size: ancho, type: WidthType.DXA },
                    shading: i === 0 ? { fill: "EEEEEE" } : undefined,
                    margins: { top: 40, bottom: 40, left: 80, right: 80 },
                    children: [new Paragraph({ children: corridas(fila[c] ?? "", { bold: i === 0, size: 18 }) })],
                  })
                ),
              })
          ),
        }),
        new Paragraph({ children: [], spacing: { after: 160 } })
      );
    }
  }
  if (d.parte === "conclusion") {
    hijos.push(
      new Paragraph({ children: [], spacing: { before: 480 } }),
      new Paragraph({ children: [new TextRun({ text: "______________________________" })], alignment: AlignmentType.LEFT }),
      new Paragraph({ children: [new TextRun({ text: d.responsable, bold: true })] }),
      new Paragraph({ children: [new TextRun({ text: "Responsable de la dimensión", color: "555555" })] })
    );
  }
  const doc = new Document({
    creator: "Venezuela, Tierra de Gracia",
    title: d.titulo,
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: hijos }],
  });
  return Packer.toBuffer(doc);
}

/**
 * Plantilla en Word para quien revisa sin conexión: una tabla corta y clara que
 * después la responsable carga en la plataforma (paso 10).
 */
export async function generarPlantillaComentarios(d: { titulo: string; dimension: string; responsable: string }): Promise<Buffer> {
  const anchos = [600, 2100, 1700, 3400, 1200];
  const total = anchos.reduce((a, b) => a + b, 0);
  const celda = (texto: string, i: number, encabezado = false, alto = false) =>
    new TableCell({
      width: { size: anchos[i], type: WidthType.DXA },
      shading: encabezado ? { fill: "EEEEEE" } : undefined,
      margins: { top: 60, bottom: 60, left: 80, right: 80 },
      children: [new Paragraph({ children: [new TextRun({ text: texto, bold: encabezado, size: 18 })], spacing: { before: alto ? 360 : 0 } })],
    });
  const encabezados = ["N.º", "Apartado o tópico", "Qué propones", "Comentario o redacción propuesta", "Prioridad"];
  const filas = [
    new TableRow({ tableHeader: true, children: encabezados.map((t, i) => celda(t, i, true)) }),
    new TableRow({
      children: ["1", "Ej.: Tópico 3 · Definición", "Cambiar redacción", "Propongo decir «…» porque «…» (máx. 60 palabras).", "Alta"].map((t, i) => celda(t, i)),
    }),
    ...Array.from({ length: 12 }, (_, n) => new TableRow({ children: [String(n + 2), "", "", "", ""].map((t, i) => celda(t, i, false, true)) })),
  ];
  const doc = new Document({
    creator: "Venezuela, Tierra de Gracia",
    title: `Comentarios · ${d.titulo}`,
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: "Comentarios al borrador", bold: true })] }),
          new Paragraph({ children: [new TextRun({ text: `${d.titulo} · ${d.dimension}`, color: "555555" })] }),
          new Paragraph({ children: [new TextRun({ text: `Responsable de la dimensión: ${d.responsable}`, color: "555555" })], spacing: { after: 200 } }),
          new Paragraph({ children: [new TextRun({ text: "Tu nombre: ______________________________     Fecha: ______________", bold: true })], spacing: { after: 200 } }),
          new Paragraph({ children: [new TextRun({ text: "Cómo llenarla", bold: true })], spacing: { after: 60 } }),
          new Paragraph({ children: [new TextRun({ text: "• Una fila por comentario. Sé claro y breve (máximo 60 palabras por celda)." })] }),
          new Paragraph({ children: [new TextRun({ text: "• En «Qué propones» usa una de estas opciones: Agregar, Quitar, Cambiar redacción o Aclarar." })] }),
          new Paragraph({ children: [new TextRun({ text: "• Si propones una redacción nueva, escríbela completa en la columna de comentario." })] }),
          new Paragraph({ children: [new TextRun({ text: "• Si algo falta, indica el apartado o tópico donde lo ves. Si no hay observaciones, devuélvela con tu nombre y la frase «Sin observaciones»." })], spacing: { after: 200 } }),
          new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: anchos, rows: filas }),
        ],
      },
    ],
  });
  return Packer.toBuffer(doc);
}

// ───────────────────────── PDF ─────────────────────────

const A4: [number, number] = [595.28, 841.89];
const MARGEN = 50;
const ANCHO = A4[0] - MARGEN * 2;
const NEGRO = rgb(0.11, 0.11, 0.12);
const GRIS = rgb(0.43, 0.43, 0.45);

/** Deja solo lo que las fuentes estándar de PDF pueden dibujar. */
export function limpioParaPdf(texto: string, fuente: PDFFont): string {
  const permitidos = new Set(fuente.getCharacterSet());
  const reemplazos: Record<string, string> = { "✔": "[ok]", "✎": "[ed]", "✘": "[no]", "–": "-", "—": "-", "‑": "-", "−": "-", "→": "->" };
  let salida = "";
  for (const ch of texto.replace(/\*\*|__/g, "").replace(/ /g, " ").replace(/[\t\r\n]+/g, " ")) {
    if (reemplazos[ch]) salida += reemplazos[ch];
    else if (permitidos.has(ch.codePointAt(0)!)) salida += ch;
  }
  return salida;
}

function partirLineas(texto: string, fuente: PDFFont, tam: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(" ")) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (fuente.widthOfTextAtSize(prueba, tam) <= ancho) actual = prueba;
    else {
      if (actual) lineas.push(actual);
      // palabra más larga que el ancho: se corta
      let resto = palabra;
      while (fuente.widthOfTextAtSize(resto, tam) > ancho && resto.length > 1) {
        let n = resto.length - 1;
        while (n > 1 && fuente.widthOfTextAtSize(resto.slice(0, n), tam) > ancho) n--;
        lineas.push(resto.slice(0, n));
        resto = resto.slice(n);
      }
      actual = resto;
    }
  }
  if (actual) lineas.push(actual);
  return lineas.length ? lineas : [""];
}

export async function generarPdf(d: DatosExport): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle(d.titulo);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  let pagina: PDFPage = doc.addPage(A4);
  let y = A4[1] - MARGEN;

  const asegurar = (alto: number) => {
    if (y - alto < MARGEN) {
      pagina = doc.addPage(A4);
      y = A4[1] - MARGEN;
    }
  };
  const texto = (t: string, fuente: PDFFont, tam: number, color = NEGRO, x = MARGEN, ancho = ANCHO, sepDespues = 4) => {
    for (const linea of partirLineas(limpioParaPdf(t, fuente), fuente, tam, ancho)) {
      asegurar(tam * 1.35);
      y -= tam * 1.2;
      pagina.drawText(linea, { x, y, size: tam, font: fuente, color });
    }
    y -= sepDespues;
  };

  texto(d.titulo, negrita, 18, NEGRO, MARGEN, ANCHO, 4);
  texto(`${NOMBRE_PARTE[d.parte]} · ${d.subtitulo}`, normal, 10.5, GRIS);
  texto(`Responsable: ${d.responsable} · ${d.fecha}`, normal, 10.5, GRIS, MARGEN, ANCHO, 12);

  for (const b of bloquesDeMarkdown(d.markdown)) {
    if (b.t === "h") {
      y -= 6;
      texto(b.texto, negrita, b.nivel === 1 ? 14 : b.nivel === 2 ? 12.5 : 11, NEGRO, MARGEN, ANCHO, 4);
    } else if (b.t === "p") {
      texto(b.texto, normal, 10.5, NEGRO, MARGEN, ANCHO, 6);
    } else if (b.t === "li") {
      const x0 = MARGEN + 14;
      const lineas = partirLineas(limpioParaPdf(b.texto, normal), normal, 10.5, ANCHO - 14);
      lineas.forEach((linea, k) => {
        asegurar(14);
        y -= 12.6;
        if (k === 0) pagina.drawText(limpioParaPdf(b.marca, normal), { x: MARGEN, y, size: 10.5, font: normal, color: NEGRO });
        pagina.drawText(linea, { x: x0, y, size: 10.5, font: normal, color: NEGRO });
      });
      y -= 3;
    } else {
      const columnas = Math.max(...b.filas.map((f) => f.length));
      const anchoCol = ANCHO / columnas;
      const tam = columnas > 5 ? 7.5 : 8.5;
      b.filas.forEach((fila, i) => {
        const fuente = i === 0 ? negrita : normal;
        const lineasPorCelda = Array.from({ length: columnas }, (_, c) =>
          partirLineas(limpioParaPdf(fila[c] ?? "", fuente), fuente, tam, anchoCol - 8)
        );
        const alto = Math.max(...lineasPorCelda.map((l) => l.length)) * tam * 1.25 + 8;
        asegurar(Math.min(alto, A4[1] - MARGEN * 2));
        const top = y;
        if (i === 0) pagina.drawRectangle({ x: MARGEN, y: top - alto, width: ANCHO, height: alto, color: rgb(0.93, 0.93, 0.94) });
        lineasPorCelda.forEach((lineas, c) => {
          lineas.forEach((linea, k) => {
            pagina.drawText(linea, { x: MARGEN + c * anchoCol + 4, y: top - 4 - tam * 1.05 - k * tam * 1.25, size: tam, font: fuente, color: NEGRO });
          });
        });
        pagina.drawLine({ start: { x: MARGEN, y: top - alto }, end: { x: MARGEN + ANCHO, y: top - alto }, thickness: 0.5, color: rgb(0.8, 0.8, 0.82) });
        y = top - alto;
      });
      y -= 10;
    }
  }

  if (d.parte === "conclusion") {
    asegurar(70);
    y -= 36;
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: MARGEN + 200, y }, thickness: 0.7, color: NEGRO });
    texto(d.responsable, negrita, 11, NEGRO, MARGEN, ANCHO, 0);
    texto("Responsable de la dimensión", normal, 9.5, GRIS);
  }
  return Buffer.from(await doc.save());
}

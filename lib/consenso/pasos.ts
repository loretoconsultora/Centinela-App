// Definición de los pasos y reglas del módulo de consenso y diálogo. Es lógica
// pura (sin base de datos ni red) para poder probarla con datos de ejemplo.
// Pasos 1 a 5: preparación. Paso 6: reunión (se cargan transcripción y notas, no hay
// subpaso). Pasos 7 a 9: prellenado, revisión humana y redacción final. Paso 10:
// comentarios del equipo sobre el borrador. Paso 11: validación de comentarios y
// versión corregida. (El paso 12, compilado de todas las dimensiones, es aparte.)

import {
  CASO_ESPECIAL_CULTURA_ESCOLAR,
  PROMPT_7_SIN_PREGUNTAS,
  PROMPTS,
  REGLAS_FIJAS,
  REGLAS_FUENTES_ADICIONALES,
  SEPARADOR_CAMBIOS,
  SIN_PREGUNTAS,
} from "./prompts";
import { filasParaRedaccion, excluidasDeRedaccion, filtrarPorTopicos, topicosARedactar } from "./exclusiones";
import { leerRevision, restoDelPaso7, revisionAMarkdown } from "./revision";
import { DECISION_LABEL, type Comentario, type ContextoCorrida, type Dimension, type EstadoPaso, type TipoInsumo } from "./tipos";

export type Subpaso = "1A" | "1B" | "2" | "3" | "4" | "5" | "7" | "8" | "9A" | "9B" | "10" | "11";

export interface PasoDef {
  subpaso: Subpaso;
  numero: number;
  titulo: string;
  /** Pasos que deben estar aprobados (y al día) antes de correr este. */
  requiere: Subpaso[];
  /** Insumos que deben estar cargados. */
  insumos: TipoInsumo[];
  /** Pasos que quedan desactualizados si este se vuelve a correr o se edita. */
  siguientes: Subpaso[];
  /** Nadie lee este resultado: se muestra colapsado. */
  colapsado?: boolean;
  /** Sin revisión humana: al terminar bien, el paso queda «Completado» solo. */
  autoAprobar?: boolean;
  /** No usa IA: lo arma el sistema y lo completa una persona (paso 8). */
  sinIA?: boolean;
}

const TRAS_1A: Subpaso[] = ["2", "3", "4", "5", "7", "8", "9A", "9B", "10", "11"];

export const PASOS: PasoDef[] = [
  { subpaso: "1A", numero: 1, titulo: "Lista de tópicos", requiere: [], insumos: ["debate"], siguientes: TRAS_1A },
  { subpaso: "1B", numero: 1, titulo: "Verificación contra la planeación macro", requiere: ["1A"], insumos: ["planeacion_macro"], siguientes: [] },
  { subpaso: "2", numero: 2, titulo: "Ordenar por tópico", requiere: ["1A"], insumos: ["debate"], siguientes: TRAS_1A.slice(1), colapsado: true, autoAprobar: true },
  { subpaso: "3", numero: 3, titulo: "Priorizar", requiere: ["2"], insumos: [], siguientes: TRAS_1A.slice(2), colapsado: true, autoAprobar: true },
  { subpaso: "4", numero: 4, titulo: "Coincidencias y contrastes", requiere: ["3"], insumos: [], siguientes: TRAS_1A.slice(3) },
  { subpaso: "5", numero: 5, titulo: "Preguntas orientadoras", requiere: ["4"], insumos: [], siguientes: TRAS_1A.slice(4) },
  { subpaso: "7", numero: 7, titulo: "Prellenado con la reunión", requiere: ["5"], insumos: ["transcripcion"], siguientes: ["8", "9A", "9B", "10", "11"] },
  { subpaso: "8", numero: 8, titulo: "Revisión humana", requiere: ["7"], insumos: [], siguientes: ["9A", "9B", "10", "11"], sinIA: true },
  { subpaso: "9A", numero: 9, titulo: "Redacción final", requiere: ["8"], insumos: [], siguientes: ["9B", "10", "11"] },
  { subpaso: "9B", numero: 9, titulo: "Anexo de pendientes", requiere: ["9A"], insumos: [], siguientes: [] },
  { subpaso: "10", numero: 10, titulo: "Comentarios del equipo", requiere: ["9A"], insumos: [], siguientes: ["11"], sinIA: true },
  { subpaso: "11", numero: 11, titulo: "Versión corregida", requiere: ["10"], insumos: [], siguientes: [] },
];

/** Pasos que cuentan para el avance de una corrida (1B y 9B son opcionales). */
export const PASOS_CONTADOS: Subpaso[] = PASOS.filter((p) => p.subpaso !== "1B" && p.subpaso !== "9B").map((p) => p.subpaso);

export const PASOS_POR_ID = Object.fromEntries(PASOS.map((p) => [p.subpaso, p])) as Record<Subpaso, PasoDef>;

export function esSubpaso(v: unknown): v is Subpaso {
  return typeof v === "string" && v in PASOS_POR_ID;
}

export const PESTANAS: { numero: number; titulo: string; pasos: Subpaso[] }[] = [
  { numero: 1, titulo: "Tópicos", pasos: ["1A", "1B"] },
  { numero: 2, titulo: "Ordenado", pasos: ["2"] },
  { numero: 3, titulo: "Priorizado", pasos: ["3"] },
  { numero: 4, titulo: "Coincidencias", pasos: ["4"] },
  { numero: 5, titulo: "Preguntas", pasos: ["5"] },
  // El paso 6 es la reunión: no corre IA, solo se cargan la transcripción y las notas.
  { numero: 6, titulo: "Reunión", pasos: [] },
  { numero: 7, titulo: "Prellenado", pasos: ["7"] },
  { numero: 8, titulo: "Revisión", pasos: ["8"] },
  { numero: 9, titulo: "Borrador", pasos: ["9A", "9B"] },
  { numero: 10, titulo: "Comentarios", pasos: ["10"] },
  { numero: 11, titulo: "Versión corregida", pasos: ["11"] },
];

export interface EstadoDePaso {
  estado: EstadoPaso;
  desactualizado: boolean;
  obsoleto?: boolean;
}

export type Disponibilidad = { puede: true } | { puede: false; motivo: string };

const NOMBRE_INSUMO: Record<TipoInsumo, string> = {
  debate: "el documento de debate",
  planeacion_macro: "la planeación macro",
  ejes_transversales: "los ejes transversales",
  transcripcion: "la transcripción",
  notas_manuales: "las notas manuales",
  documento_apoyo: "la información adicional",
  cuadro_previo: "el cuadro o las respuestas previas",
  decision_previa: "las decisiones tomadas",
  info_complementaria: "la información complementaria",
};

/** ¿Se puede correr este paso ahora? Si no, dice por qué. */
export function disponibilidad(
  def: PasoDef,
  pasos: Partial<Record<string, EstadoDePaso>>,
  tiposInsumo: TipoInsumo[]
): Disponibilidad {
  const actual = pasos[def.subpaso];
  if (actual?.estado === "corriendo" && !actual.obsoleto) {
    return { puede: false, motivo: "Este paso ya se está corriendo." };
  }
  for (const falta of def.insumos.filter((t) => !tiposInsumo.includes(t))) {
    return { puede: false, motivo: `Falta cargar ${NOMBRE_INSUMO[falta]}.` };
  }
  for (const req of def.requiere) {
    const p = pasos[req];
    if (!p || p.estado !== "aprobado" || p.desactualizado) {
      const d = PASOS_POR_ID[req];
      if (d.autoAprobar) {
        // Los pasos 2 y 3 no se aprueban a mano: su palomita aparece cuando terminan de correr.
        const motivo = !p || !p.estado || p.estado === "pendiente"
          ? `Primero hay que correr el paso ${d.subpaso} (${d.titulo}).`
          : p.desactualizado
            ? `El paso ${d.subpaso} (${d.titulo}) quedó desactualizado. Vuelve a correrlo en su pestaña.`
            : `El paso ${d.subpaso} (${d.titulo}) todavía no tiene la palomita ✔, es decir, no terminó de correr. Vuelve a correrlo en su pestaña.`;
        return { puede: false, motivo };
      }
      return {
        puede: false,
        motivo: `Primero hay que aprobar el paso ${d.subpaso} (${d.titulo}).`,
      };
    }
  }
  return { puede: true };
}

export interface DatosCorrida {
  titulo: string;
  responsable: string;
  dimension: Dimension;
  contexto: ContextoCorrida;
  casoEspecial: boolean;
}

/** Reglas fijas + bloque de contexto (+ caso especial), como se pegan al abrir el chat. */
export function construirSistema({ titulo, responsable, dimension, contexto, casoEspecial }: DatosCorrida): string {
  const bloque = [
    "CONTEXTO",
    `- Título del trabajo: ${titulo}`,
    `- Responsable de la dimensión: ${responsable}`,
    `- Proyecto: currículo para el aula venezolana. Tema del debate: ${contexto.tema?.trim() || "no indicado"}`,
    `- Dimensión: ${dimension.nombre}`,
    `- Pregunta detonadora: ${contexto.pregunta_detonadora?.trim() || dimension.pregunta_detonadora?.trim() || "ninguna"}`,
    `- Profesionales que participaron: ${contexto.profesionales?.trim() || "no indicados"}`,
    `- Decisiones ya cerradas en dimensiones anteriores: ${contexto.decisiones_cerradas?.trim() || "ninguna"}`,
  ].join("\n");
  const partes = [REGLAS_FIJAS, bloque];
  if (casoEspecial) partes.push(CASO_ESPECIAL_CULTURA_ESCOLAR);
  return partes.join("\n\n");
}

/** Tope de texto de las decisiones cargadas que se suma al contexto de todos los pasos. */
const MAX_DECISIONES = 20000;

/**
 * Las «decisiones tomadas» cargadas como entradas (a mano o en archivo) se suman a las
 * «decisiones ya cerradas» que van en el contexto de todos los pasos.
 */
export function contextoConDecisiones(
  contexto: ContextoCorrida,
  insumos: { tipo: TipoInsumo; nombre: string; texto: string }[]
): ContextoCorrida {
  const extra = insumos
    .filter((i) => i.tipo === "decision_previa")
    .map((i) => `«${i.nombre}»: ${i.texto.trim()}`);
  if (!extra.length) return contexto;
  const base = contexto.decisiones_cerradas?.trim();
  const texto = [base, ...extra].filter(Boolean).join("\n\n");
  return {
    ...contexto,
    decisiones_cerradas: texto.length > MAX_DECISIONES ? `${texto.slice(0, MAX_DECISIONES)}\n[…recortado]` : texto,
  };
}

/** Entradas de contexto marcadas para integrarse en la redacción del paso 9. */
function contextoParaRedaccion(material: MaterialPaso): string[] {
  const bloque = (tipo: TipoInsumo, titulo: string) => {
    const e = material.insumos.filter((i) => i.tipo === tipo && i.usar);
    return e.length ? `${titulo}\n\n${e.map((i) => `«${i.nombre}»\n${i.texto.trim()}`).join("\n\n=====\n\n")}` : "";
  };
  return [
    bloque("decision_previa", "DECISIONES TOMADAS (contexto previo para integrar en la redacción)"),
    bloque("info_complementaria", "INFORMACIÓN COMPLEMENTARIA (contexto previo para integrar en la redacción)"),
  ].filter(Boolean);
}

export interface MaterialPaso {
  insumos: { tipo: TipoInsumo; nombre: string; texto: string; usar?: boolean }[];
  /** Resultados vigentes de pasos anteriores, por subpaso. */
  resultados: Partial<Record<Subpaso, string>>;
  /** Notas manuales escritas en la plataforma (pasos 4 y 5). */
  notas?: Partial<Record<Subpaso, string>>;
  /** Comentarios del equipo con la decisión de la responsable (paso 11). */
  comentarios?: Comentario[];
}

function insumosDe(material: MaterialPaso, tipo: TipoInsumo): string {
  return material.insumos
    .filter((i) => i.tipo === tipo)
    // Si el documento se cargó por link, el nombre es la dirección: la IA no puede abrir links y
    // lo tomaba como «enlace no accesible». El texto ya viene incluido, así que no se le muestra el link.
    .map((i) => `"${/^https?:\/\//i.test(i.nombre.trim()) ? "Documento cargado por link (el texto ya está incluido abajo)" : i.nombre}"\n\n${i.texto}`)
    .join("\n\n=====\n\n");
}

/** Arma el mensaje de usuario de un paso: material + prompt exacto del documento. */
export function construirMensaje(subpaso: Subpaso, material: MaterialPaso): string {
  const r = material.resultados;
  switch (subpaso) {
    case "1A":
      return `DOCUMENTO DE DEBATE ${insumosDe(material, "debate")}\n\n---\n\n${PROMPTS["1A"]}`;
    case "1B": {
      const ejes = insumosDe(material, "ejes_transversales");
      return [
        `LISTA DE TÓPICOS (paso 1A, aprobada por la coordinadora):\n\n${r["1A"] ?? ""}`,
        `PLANEACIÓN MACRO ${insumosDe(material, "planeacion_macro")}`,
        ejes ? `EJES TRANSVERSALES ${ejes}` : "EJES TRANSVERSALES: no se cargaron.",
        "---",
        PROMPTS["1B"],
      ].join("\n\n");
    }
    case "2": {
      const prompt = PROMPTS["2"].replace(
        "[pegar lista final de la pestaña 1]",
        `\n\n${r["1A"] ?? ""}\n\n`
      );
      return `DOCUMENTO DE DEBATE ${insumosDe(material, "debate")}\n\n---\n\n${prompt}`;
    }
    case "3":
      return `TABLAS DEL PASO 2:\n\n${r["2"] ?? ""}\n\n---\n\n${PROMPTS["3"]}`;
    case "4":
      return `TABLAS DEL PASO 3 (con nivel):\n\n${r["3"] ?? ""}\n\n---\n\n${PROMPTS["4"]}`;
    case "5":
      return `COINCIDENCIAS Y CONTRASTES (paso 4):\n\n${r["4"] ?? ""}\n\n---\n\n${PROMPTS["5"]}`;
    case "7": {
      const notasApp = [
        material.notas?.["4"]?.trim() ? `Notas de la reunión sobre las coincidencias (paso 4):\n${material.notas["4"]}` : "",
        material.notas?.["5"]?.trim() ? `Notas de la reunión sobre las preguntas (paso 5):\n${material.notas["5"]}` : "",
      ].filter(Boolean);
      const notasDoc = insumosDe(material, "notas_manuales");
      const notas = [...notasApp, notasDoc].filter(Boolean).join("\n\n");
      const sinPreguntas = (r["5"] ?? "").trim().startsWith(SIN_PREGUNTAS.slice(0, 40));
      const apoyo = insumosDe(material, "documento_apoyo");
      const previo = insumosDe(material, "cuadro_previo");
      const extras = [
        previo ? `CUADRO O RESPUESTAS PREVIAS (trabajados en la reunión con otra herramienta) ${previo}` : "",
        apoyo ? `INFORMACIÓN ADICIONAL (documentos, textos o links cargados como fuente adicional de respuestas) ${apoyo}` : "",
      ].filter(Boolean);
      return [
        sinPreguntas
          ? `TÓPICOS (paso 1A, aprobados):\n\n${r["1A"] ?? ""}\n\nNo hay preguntas orientadoras: la reunión se hizo antes de tenerlas o con otras preguntas.`
          : `PREGUNTAS ORIENTADORAS (paso 5, aprobadas):\n\n${r["5"] ?? ""}`,
        `TRANSCRIPCIÓN DE LA REUNIÓN ${insumosDe(material, "transcripcion")}`,
        `NOTAS MANUALES:\n\n${notas || "No se cargaron notas manuales."}`,
        ...extras,
        "---",
        sinPreguntas ? PROMPT_7_SIN_PREGUNTAS : PROMPTS["7"],
        ...(extras.length ? [REGLAS_FUENTES_ADICIONALES] : []),
      ].join("\n\n");
    }
    case "8":
    case "10":
      return ""; // los pasos 8 y 10 no usan IA
    case "11": {
      const lista = (material.comentarios ?? []).map((c, i) => {
        const decision =
          c.decision === "acepta" ? "ACEPTADO" : c.decision === "ajuste" ? "ACEPTADO CON AJUSTE" : "DESCARTADO";
        return [
          `Comentario ${i + 1} · ${c.autor_nombre}${c.seccion ? ` · apartado: ${c.seccion}` : ""} · ${decision}`,
          c.texto,
          c.decision === "ajuste" && c.decision_texto ? `Ajuste de la responsable: ${c.decision_texto}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      });
      return [
        `VERSIÓN REDACTADA (paso 9A, el borrador que se compartió con el equipo):\n\n${r["9A"] ?? ""}`,
        `COMENTARIOS DEL EQUIPO, YA VALIDADOS POR LA RESPONSABLE:\n\n${lista.length ? lista.join("\n\n---\n\n") : "No hubo comentarios: devuelve la versión redactada sin cambios y deja vacías las dos tablas."}`,
        "---",
        PROMPTS["11"],
      ].join("\n\n");
    }
    case "9A": {
      const rev = leerRevision(r["8"]);
      const validadas = rev ? revisionAMarkdown({ ...rev, filas: filasParaRedaccion(rev) }, "todas") : "";
      // Solo los tópicos con decisión validada que no se fue a anexo entran a la redacción.
      const topicos = rev ? topicosARedactar(rev) : new Set<number>();
      const fuera = rev ? excluidasDeRedaccion(rev) : [];
      return [
        `TABLA DE REVISIÓN (paso 8, solo las filas con check ✔ o ✎ que no van a anexo):\n\n${validadas}`,
        `TABLAS ORGANIZADAS (pasos 2 y 3: idea, autor, sustento, cita y nivel; solo los tópicos que se redactan):\n\n${filtrarPorTopicos(r["3"] ?? r["2"] ?? "", topicos)}`,
        `COINCIDENCIAS Y CONTRASTES (paso 4; solo los tópicos que se redactan):\n\n${filtrarPorTopicos(r["4"] ?? "", topicos)}`,
        ...(fuera.length
          ? [`EXCLUIDO DE LA REDACCIÓN (no lo incluyas ni lo menciones en el texto; queda para el anexo de pendientes):\n\n${fuera.join("\n")}`]
          : []),
        ...contextoParaRedaccion(material),
        "---",
        PROMPTS["9A"],
      ].join("\n\n");
    }
    case "9B": {
      const rev = leerRevision(r["8"]);
      const completa = rev ? revisionAMarkdown(rev, "todas") : "";
      const fuera = restoDelPaso7(r["7"] ?? "");
      return [
        `VERSIÓN REDACTADA (paso 9A):\n\n${r["9A"] ?? ""}`,
        `TABLA DE REVISIÓN (paso 8, todas las filas):\n\n${completa}`,
        `LO DICHO EN LA REUNIÓN QUE NO CORRESPONDE A NINGUNA PREGUNTA (del paso 7):\n\n${fuera || "Nada registrado."}`,
        "---",
        PROMPTS["9B"],
      ].join("\n\n");
    }
  }
}

/** Tope de tokens por corrida: variable de entorno o 3 millones. */
export function topeTokens(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 3_000_000;
}

/** Separa lo que sale del paso 11: la versión corregida y las tablas de cambios. */
export function partesDe11(resultado: string | null | undefined): { version: string; cambios: string } {
  const texto = resultado ?? "";
  const i = texto.indexOf(SEPARADOR_CAMBIOS);
  if (i < 0) return { version: texto.trim(), cambios: "" };
  return { version: texto.slice(0, i).trim(), cambios: texto.slice(i + SEPARADOR_CAMBIOS.length).trim() };
}

/** Cuadro resumen que el paso 4 entrega al final; se muestra junto a las preguntas (paso 5). */
export function cuadroResumenDe4(resultado: string | null | undefined): string {
  const texto = resultado ?? "";
  const i = texto.toLowerCase().indexOf("cuadro resumen");
  if (i < 0) return "";
  const inicioLinea = texto.lastIndexOf("\n", i) + 1;
  return texto.slice(inicioLinea).trim();
}

/** Resumen corto de una decisión, para listas. */
export function etiquetaDecision(c: Pick<Comentario, "decision">): string {
  return DECISION_LABEL[c.decision];
}

/** ¿El paso 5 se marcó como «sin preguntas» (se trabaja directo con la transcripción)? */
export function esSinPreguntas(resultado: string | null | undefined): boolean {
  return (resultado ?? "").trim().startsWith(SIN_PREGUNTAS.slice(0, 40));
}

// Definición de los pasos y reglas del módulo de consenso y diálogo. Es lógica
// pura (sin base de datos ni red) para poder probarla con datos de ejemplo.
// Pasos 1 a 5: preparación. Paso 6: reunión (se cargan transcripción y notas, no hay
// subpaso). Pasos 7 a 9: prellenado, revisión humana y redacción final.

import {
  CASO_ESPECIAL_CULTURA_ESCOLAR,
  PROMPTS,
  REGLAS_FIJAS,
} from "./prompts";
import { filasValidadas, leerRevision, restoDelPaso7, revisionAMarkdown } from "./revision";
import type { ContextoCorrida, Dimension, EstadoPaso, TipoInsumo } from "./tipos";

export type Subpaso = "1A" | "1B" | "2" | "3" | "4" | "5" | "7" | "8" | "9A" | "9B";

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

const TRAS_1A: Subpaso[] = ["2", "3", "4", "5", "7", "8", "9A", "9B"];

export const PASOS: PasoDef[] = [
  { subpaso: "1A", numero: 1, titulo: "Lista de tópicos", requiere: [], insumos: ["debate"], siguientes: TRAS_1A },
  { subpaso: "1B", numero: 1, titulo: "Verificación contra la planeación macro", requiere: ["1A"], insumos: ["planeacion_macro"], siguientes: [] },
  { subpaso: "2", numero: 2, titulo: "Ordenar por tópico", requiere: ["1A"], insumos: ["debate"], siguientes: TRAS_1A.slice(1), colapsado: true, autoAprobar: true },
  { subpaso: "3", numero: 3, titulo: "Priorizar", requiere: ["2"], insumos: [], siguientes: TRAS_1A.slice(2), colapsado: true, autoAprobar: true },
  { subpaso: "4", numero: 4, titulo: "Coincidencias y contrastes", requiere: ["3"], insumos: [], siguientes: TRAS_1A.slice(3) },
  { subpaso: "5", numero: 5, titulo: "Preguntas orientadoras", requiere: ["4"], insumos: [], siguientes: TRAS_1A.slice(4) },
  { subpaso: "7", numero: 7, titulo: "Prellenado con la reunión", requiere: ["5"], insumos: ["transcripcion"], siguientes: ["8", "9A", "9B"] },
  { subpaso: "8", numero: 8, titulo: "Revisión humana", requiere: ["7"], insumos: [], siguientes: ["9A", "9B"], sinIA: true },
  { subpaso: "9A", numero: 9, titulo: "Redacción final", requiere: ["8"], insumos: [], siguientes: ["9B"] },
  { subpaso: "9B", numero: 9, titulo: "Anexo de pendientes", requiere: ["9A"], insumos: [], siguientes: [] },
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
  { numero: 9, titulo: "Final", pasos: ["9A", "9B"] },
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
      return {
        puede: false,
        motivo: `Primero hay que aprobar el paso ${PASOS_POR_ID[req].subpaso} (${PASOS_POR_ID[req].titulo}).`,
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

export interface MaterialPaso {
  insumos: { tipo: TipoInsumo; nombre: string; texto: string }[];
  /** Resultados vigentes de pasos anteriores, por subpaso. */
  resultados: Partial<Record<Subpaso, string>>;
  /** Notas manuales escritas en la plataforma (pasos 4 y 5). */
  notas?: Partial<Record<Subpaso, string>>;
}

function insumosDe(material: MaterialPaso, tipo: TipoInsumo): string {
  return material.insumos
    .filter((i) => i.tipo === tipo)
    .map((i) => `"${i.nombre}"\n\n${i.texto}`)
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
      return [
        `PREGUNTAS ORIENTADORAS (paso 5, aprobadas):\n\n${r["5"] ?? ""}`,
        `TRANSCRIPCIÓN DE LA REUNIÓN ${insumosDe(material, "transcripcion")}`,
        `NOTAS MANUALES:\n\n${notas || "No se cargaron notas manuales."}`,
        "---",
        PROMPTS["7"],
      ].join("\n\n");
    }
    case "8":
      return ""; // el paso 8 no usa IA
    case "9A": {
      const rev = leerRevision(r["8"]);
      const validadas = rev ? revisionAMarkdown({ ...rev, filas: filasValidadas(rev) }, "todas") : "";
      return [
        `TABLA DE REVISIÓN (paso 8, solo las filas con check ✔ o ✎):\n\n${validadas}`,
        `TABLAS ORGANIZADAS (pasos 2 y 3: idea, autor, sustento, cita y nivel):\n\n${r["3"] ?? r["2"] ?? ""}`,
        `COINCIDENCIAS Y CONTRASTES (paso 4):\n\n${r["4"] ?? ""}`,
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

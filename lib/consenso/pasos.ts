// Definición de los pasos y reglas del módulo de consenso y diálogo. Es lógica
// pura (sin base de datos ni red) para poder probarla con datos de ejemplo.
// Etapa 2: pasos 1 a 5. Los pasos 6 a 9 entran en la etapa 3.

import {
  CASO_ESPECIAL_CULTURA_ESCOLAR,
  PROMPTS,
  REGLAS_FIJAS,
} from "./prompts";
import type { ContextoCorrida, Dimension, EstadoPaso, TipoInsumo } from "./tipos";

export type Subpaso = "1A" | "1B" | "2" | "3" | "4" | "5";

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
}

export const PASOS: PasoDef[] = [
  { subpaso: "1A", numero: 1, titulo: "Lista de tópicos", requiere: [], insumos: ["debate"], siguientes: ["2", "3", "4", "5"] },
  { subpaso: "1B", numero: 1, titulo: "Verificación contra la planeación macro", requiere: ["1A"], insumos: ["planeacion_macro"], siguientes: [] },
  { subpaso: "2", numero: 2, titulo: "Ordenar por tópico", requiere: ["1A"], insumos: ["debate"], siguientes: ["3", "4", "5"], colapsado: true, autoAprobar: true },
  { subpaso: "3", numero: 3, titulo: "Priorizar", requiere: ["2"], insumos: [], siguientes: ["4", "5"], colapsado: true, autoAprobar: true },
  { subpaso: "4", numero: 4, titulo: "Coincidencias y contrastes", requiere: ["3"], insumos: [], siguientes: ["5"] },
  { subpaso: "5", numero: 5, titulo: "Preguntas orientadoras", requiere: ["4"], insumos: [], siguientes: [] },
];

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
  }
}

/** Tope de tokens por corrida: variable de entorno o 3 millones. */
export function topeTokens(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 3_000_000;
}

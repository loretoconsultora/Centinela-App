// Tipos compartidos entre el servidor y las pantallas del módulo de consenso.

export type TipoInsumo =
  | "debate"
  | "planeacion_macro"
  | "ejes_transversales"
  | "transcripcion"
  | "notas_manuales"
  | "documento_apoyo"
  | "cuadro_previo"
  | "decision_previa"
  | "info_complementaria";

export const TIPO_INSUMO_LABEL: Record<TipoInsumo, string> = {
  debate: "Documento de debate",
  planeacion_macro: "Planeación macro",
  ejes_transversales: "Ejes transversales",
  transcripcion: "Transcripción de la reunión",
  notas_manuales: "Notas manuales",
  documento_apoyo: "Información adicional",
  cuadro_previo: "Cuadro o respuestas previas",
  decision_previa: "Decisiones tomadas",
  info_complementaria: "Información complementaria",
};

export type EstadoPaso = "pendiente" | "corriendo" | "por_revisar" | "aprobado";

export interface Dimension {
  id: string;
  nombre: string;
  parte: number | null;
  pregunta_detonadora: string | null;
  nota: string | null;
  caso_especial: boolean;
  orden: number;
}

export interface ContextoCorrida {
  tema?: string;
  pregunta_detonadora?: string;
  profesionales?: string;
  decisiones_cerradas?: string;
}

/** Tipología de la corrida: A = diálogo y consenso estándar; B y C están en definición. */
export type Tipologia = "A" | "B" | "C";

export const TIPOLOGIAS: { id: Tipologia; nombre: string; detalle: string; disponible: boolean }[] = [
  { id: "A", nombre: "A · Diálogo y consenso", detalle: "El proceso estándar (pasos 1 a 11).", disponible: true },
  { id: "B", nombre: "B · Tabla de validación directa", detalle: "Para las dimensiones 6 y 7, sin taller. Pasos en definición.", disponible: false },
  { id: "C", nombre: "C · Mesa de trabajo (reforma legal)", detalle: "Pasos en definición con el núcleo.", disponible: false },
];

export interface Corrida {
  id: string;
  dimension_id: string | null;
  /** Dimensión escrita a mano cuando no está en la lista. */
  dimension_otra: string | null;
  titulo: string;
  contexto: ContextoCorrida;
  caso_especial: boolean;
  responsable_id: string | null;
  responsable_nombre: string;
  estado: "en_curso" | "cerrada";
  tipologia?: Tipologia;
  /** Personas (ids de perfil) que pueden comentar el borrador en el paso 10. */
  revisores?: string[];
  created_at: string;
  updated_at: string;
}

export type DecisionComentario = "pendiente" | "acepta" | "ajuste" | "descarta";

export const DECISION_LABEL: Record<DecisionComentario, string> = {
  pendiente: "Sin decidir",
  acepta: "Aceptado",
  ajuste: "Aceptado con ajuste",
  descarta: "Descartado",
};

export interface Comentario {
  id: string;
  autor_id: string | null;
  autor_nombre: string;
  origen: "plataforma" | "archivo";
  seccion: string | null;
  texto: string;
  archivo_nombre: string | null;
  decision: DecisionComentario;
  decision_texto: string | null;
  created_at: string;
}

export interface InsumoResumen {
  id: string;
  tipo: TipoInsumo;
  nombre: string;
  caracteres: number;
  /** Link de Drive de donde se leyó; nulo si fue archivo o texto pegado. */
  origen_url: string | null;
  advertencia: string | null;
  /** Solo decisiones tomadas / información complementaria: se integra en la redacción del paso 9. */
  usar_en_redaccion: boolean;
  created_at: string;
}

export interface PasoGuardado {
  subpaso: string;
  numero: number;
  resultado: string | null;
  notas: string | null;
  estado: EstadoPaso;
  truncado: boolean;
  desactualizado: boolean;
  /** Seguía «corriendo» hace demasiado: se puede volver a correr. */
  obsoleto: boolean;
  error: string | null;
  tokens_entrada: number;
  tokens_salida: number;
  revisado_en: string | null;
  updated_at: string;
}

export interface CorridaDetalle {
  corrida: Corrida;
  dimension: Dimension;
  insumos: InsumoResumen[];
  pasos: PasoGuardado[];
  uso: { tokens: number; tope: number };
  puedeCoordinar: boolean;
  /** Quien no es núcleo ni administradora: solo ve título, input y conclusión final. */
  vistaLector: boolean;
  /** En la vista de lector: «final» (versión corregida) o «borrador» (para comentar, solo revisores). */
  modoLector?: "final" | "borrador";
  esRevisor: boolean;
  tipologia: Tipologia;
  revisores: { id: string; nombre: string }[];
  /** Coordinación: todos; revisor: solo los suyos. */
  comentarios: Comentario[];
}

/** Estatus que se ve en el historial: sin iniciar, en proceso o completada. */
export type EstatusCorrida = "sin_iniciar" | "en_proceso" | "completada";

export interface CorridaResumen {
  id: string;
  titulo: string;
  dimension_id: string | null;
  dimension_nombre: string;
  responsable_nombre: string;
  estado: "en_curso" | "cerrada";
  estatus: EstatusCorrida;
  aprobados: number;
  total: number;
  created_at: string;
}

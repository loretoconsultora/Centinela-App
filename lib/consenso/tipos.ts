// Tipos compartidos entre el servidor y las pantallas del módulo de consenso.

export type TipoInsumo =
  | "debate"
  | "planeacion_macro"
  | "ejes_transversales"
  | "transcripcion"
  | "notas_manuales";

export const TIPO_INSUMO_LABEL: Record<TipoInsumo, string> = {
  debate: "Documento de debate",
  planeacion_macro: "Planeación macro",
  ejes_transversales: "Ejes transversales",
  transcripcion: "Transcripción de la reunión",
  notas_manuales: "Notas manuales",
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
  created_at: string;
  updated_at: string;
}

export interface InsumoResumen {
  id: string;
  tipo: TipoInsumo;
  nombre: string;
  caracteres: number;
  /** Link de Drive de donde se leyó; nulo si fue archivo o texto pegado. */
  origen_url: string | null;
  advertencia: string | null;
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

// Registro de aplicaciones de la plataforma. Agregar una aplicación nueva =
// agregar una entrada aquí y su carpeta de rutas en app/. Los ids son los que
// se guardan en public.profiles.apps (no se renombran una vez en uso).

export type AppId = "centinela" | "consenso_dialogo" | "sistemas" | "almacen";
export type EstadoApp = "activa" | "por_correr" | "en_desarrollo";

export interface AppDef {
  id: AppId;
  nombre: string;
  descripcion: string;
  ruta: string;
  estado: EstadoApp;
}

// El orden de este arreglo es el orden de las cards en el home.
export const APPS: AppDef[] = [
  {
    id: "centinela",
    nombre: "Centinela",
    descripcion:
      "Revisión de alineación curricular: sube un documento y recibe su dictamen contra la rúbrica de VTG.",
    ruta: "/centinela",
    estado: "activa",
  },
  {
    id: "consenso_dialogo",
    nombre: "Metodología Transversal, Consenso y Diálogo",
    descripcion:
      "Convierte el debate de cada dimensión en una decisión redactada, paso por paso y con revisión humana.",
    ruta: "/consenso-dialogo",
    estado: "en_desarrollo",
  },
  {
    id: "sistemas",
    nombre: "Sistemas",
    descripcion: "Los sistemas de VTG que ya están corriendo o en desarrollo.",
    ruta: "/sistemas",
    estado: "activa",
  },
  {
    id: "almacen",
    nombre: "Almacén de Viabilidad",
    descripcion:
      "Los hallazgos no curriculares de cada corrida (S1, S2 y Metodología Transversal), por tema, con responsable y estado.",
    ruta: "/almacen",
    estado: "activa",
  },
];

export const APP_IDS: AppId[] = APPS.map((a) => a.id);

export function esApp(valor: unknown): valor is AppId {
  return typeof valor === "string" && (APP_IDS as string[]).includes(valor);
}

export function appPorId(id: AppId): AppDef {
  return APPS.find((a) => a.id === id)!;
}

export const ESTADO_APP_LABEL: Record<EstadoApp, string> = {
  activa: "Activa",
  por_correr: "Por correr",
  en_desarrollo: "En desarrollo",
};

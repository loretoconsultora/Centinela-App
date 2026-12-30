// Registro de los sistemas de VTG que viven en la plataforma. Solo aparecen
// los que ya existen (corriendo o en desarrollo); no se listan vacíos.
// Cada sistema vive en /sistemas/<id>. Agregar uno = agregar una entrada aquí
// y su carpeta app/sistemas/<id>/.

import type { EstadoApp } from "./apps";

export interface SistemaDef {
  id: string; // por ejemplo "s1"
  nombre: string;
  descripcion: string;
  estado: EstadoApp;
}

export const SISTEMAS: SistemaDef[] = [
  {
    id: "s1",
    nombre: "Sistema 1 · Diagnóstico de la situación educativa",
    descripcion: "Lo prescrito, lo implementado y lo logrado, con SECEL, PISA y ENCOVI 2025.",
    estado: "en_desarrollo",
  },
  {
    id: "s2",
    nombre: "Sistema 2 · Análisis de los currículos",
    descripcion: "Compara los currículos anteriores y de referencia con el perfil de VTG y justifica el currículo nuevo.",
    estado: "en_desarrollo",
  },
];

export function sistemaPorId(id: string): SistemaDef | undefined {
  return SISTEMAS.find((s) => s.id === id);
}

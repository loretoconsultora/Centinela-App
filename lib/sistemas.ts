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

export const SISTEMAS: SistemaDef[] = [];

export function sistemaPorId(id: string): SistemaDef | undefined {
  return SISTEMAS.find((s) => s.id === id);
}

"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { ESTADO_APP_LABEL } from "@/lib/apps";
import type { SistemaDef } from "@/lib/sistemas";

// Contenedor de un sistema. Cada sistema reemplaza este contenido por su
// propia pantalla cuando se construye.
export function SistemaVista({ sistema }: { sistema: SistemaDef }) {
  return (
    <PlataformaShell app="sistemas">
      {() => (
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {sistema.nombre}
          </h1>
          <p className="text-sm text-foreground-muted mt-1">{ESTADO_APP_LABEL[sistema.estado]}</p>
          <p className="text-sm text-foreground mt-4 max-w-xl">{sistema.descripcion}</p>
        </div>
      )}
    </PlataformaShell>
  );
}

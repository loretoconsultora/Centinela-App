"use client";

import { EquipoPanel } from "@/app/components/EquipoPanel";
import { PlataformaShell } from "@/app/components/PlataformaShell";

// Matriz de accesos de toda la plataforma. Solo administradoras; el servidor
// además rechaza /api/equipo a cualquier otra persona.
export default function AccesosPage() {
  return (
    <PlataformaShell>
      {(perfil) =>
        perfil.roles.includes("administradora") ? (
          <>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">Accesos</h1>
              <p className="text-sm text-foreground-muted mt-1">
                Quién puede usar cada aplicación de la plataforma.
              </p>
            </div>
            <EquipoPanel />
          </>
        ) : (
          <div className="card card-lg p-8 max-w-md">
            <p className="text-sm text-foreground">
              Esta sección es solo para administradoras. Escríbele a la Administradora si necesitas
              un cambio de acceso.
            </p>
          </div>
        )
      }
    </PlataformaShell>
  );
}

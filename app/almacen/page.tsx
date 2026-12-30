"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { AlmacenLista } from "@/app/almacen/AlmacenLista";

// Almacén de Viabilidad: los hallazgos no curriculares de todas las corridas de
// S1, S2 y Metodología Transversal, por tema, con responsable y estado.
export default function AlmacenPage() {
  return (
    <PlataformaShell app="almacen">
      {() => (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Almacén de Viabilidad</h1>
            <p className="text-sm text-foreground-muted mt-1 max-w-3xl">
              Los temas que no son curriculares pero hay que considerar: salen de cada corrida de S1, S2 y Metodología
              Transversal. En amarillo, lo pendiente; cada hallazgo se puede asignar a alguien del núcleo y marcar como
              resuelto.
            </p>
          </div>
          <div className="card card-lg p-5 sm:p-6">
            <AlmacenLista />
          </div>
        </>
      )}
    </PlataformaShell>
  );
}

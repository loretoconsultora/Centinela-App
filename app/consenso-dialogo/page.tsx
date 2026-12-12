"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";

const PASOS = [
  "Abstraer tópicos",
  "Ordenar por tópico",
  "Priorizar",
  "Coincidencias y contrastes",
  "Preguntas orientadoras",
  "Subir la transcripción",
  "Prellenar respuestas",
  "Revisión humana",
  "Redacción y pendientes",
];

// Pantalla provisional del módulo. Se reemplaza por las corridas de cada
// dimensión en la etapa 2 del plan de la plataforma.
export default function ConsensoDialogoPage() {
  return (
    <PlataformaShell app="consenso_dialogo">
      {() => (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Metodología Transversal, Consenso y Diálogo
            </h1>
            <p className="text-sm text-foreground-muted mt-1">En desarrollo</p>
          </div>
          <div className="card card-lg p-6 max-w-xl flex flex-col gap-3">
            <p className="text-sm text-foreground">
              Aquí se correrá, dimensión por dimensión, el proceso que convierte el debate del
              equipo en una decisión redactada. Son 9 pasos, con revisión humana antes de seguir:
            </p>
            <ol className="list-decimal pl-5 text-sm text-foreground-muted flex flex-col gap-1">
              {PASOS.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </div>
        </>
      )}
    </PlataformaShell>
  );
}

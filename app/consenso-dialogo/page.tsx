"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PlataformaShell } from "@/app/components/PlataformaShell";
import { NuevaCorrida } from "@/app/consenso-dialogo/NuevaCorrida";
import type { CorridaResumen } from "@/lib/consenso/tipos";

function Lista() {
  const [corridas, setCorridas] = useState<CorridaResumen[] | null>(null);
  const [puedeCoordinar, setPuedeCoordinar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);

  const cargar = useCallback(() => {
    fetch("/api/consenso/corridas")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) setError(data.error || "No se pudo cargar.");
        else {
          setCorridas(data.corridas);
          setPuedeCoordinar(data.puedeCoordinar);
        }
      })
      .catch(() => setError("Error de conexión."));
  }, []);
  useEffect(cargar, [cargar]);

  return (
    <>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Metodología Transversal, Consenso y Diálogo
          </h1>
          <p className="text-sm text-foreground-muted mt-1">
            {puedeCoordinar
              ? "Cada corrida convierte el debate de una dimensión en una decisión redactada, en 9 pasos con revisión humana."
              : "Aquí están las conclusiones finales ya redactadas, con los documentos de origen."}
          </p>
        </div>
        {puedeCoordinar && !nueva && (
          <button
            onClick={() => setNueva(true)}
            className="rounded-[10px] bg-foreground px-4 py-2 text-sm font-medium text-white"
          >
            Nueva corrida
          </button>
        )}
      </div>

      {nueva && <NuevaCorrida onCancelar={() => setNueva(false)} />}

      {error && <p className="text-sm text-rojo">{error}</p>}
      {!corridas && !error && <p className="text-sm text-foreground-muted">Cargando…</p>}
      {corridas && corridas.length === 0 && !nueva && (
        <div className="card card-lg p-6 max-w-xl">
          <p className="text-sm text-foreground">
            {puedeCoordinar
              ? "Todavía no hay corridas. Crea la primera con «Nueva corrida»."
              : "Todavía no hay conclusiones finales publicadas."}
          </p>
        </div>
      )}
      {corridas && corridas.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {corridas.map((c) => (
            <Link
              key={c.id}
              href={`/consenso-dialogo/${c.id}`}
              className="card card-lg p-5 flex flex-col gap-2 hover:border-foreground transition"
            >
              <p className="text-xs text-foreground-muted">{c.dimension_nombre}</p>
              <h2 className="text-base font-semibold tracking-tight text-foreground">{c.titulo}</h2>
              <p className="text-xs text-foreground-muted">Responsable: {c.responsable_nombre}</p>
              {puedeCoordinar ? (
                <p className="text-xs text-foreground mt-1">
                  Pasos aprobados: {c.aprobados} de {c.total}
                </p>
              ) : (
                <p className="text-xs text-foreground mt-1">Ver conclusión final</p>
              )}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export default function ConsensoDialogoPage() {
  return <PlataformaShell app="consenso_dialogo">{() => <Lista />}</PlataformaShell>;
}

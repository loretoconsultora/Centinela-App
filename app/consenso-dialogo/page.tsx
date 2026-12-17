"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PlataformaShell } from "@/app/components/PlataformaShell";
import { NuevaCorrida } from "@/app/consenso-dialogo/NuevaCorrida";
import type { CorridaResumen, EstatusCorrida } from "@/lib/consenso/tipos";

const ESTATUS: Record<EstatusCorrida, { etiqueta: string; clase: string }> = {
  completada: { etiqueta: "Completada", clase: "bg-[#e3f3e6] text-verde border-verde" },
  en_proceso: { etiqueta: "En proceso", clase: "bg-[#fff4d6] text-[#8a6d00] border-[#d9b300]" },
  sin_iniciar: { etiqueta: "Sin iniciar", clase: "bg-surface text-foreground-muted border-border" },
};

function Estatus({ estatus }: { estatus: EstatusCorrida }) {
  const e = ESTATUS[estatus];
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${e.clase}`}>
      {e.etiqueta}
    </span>
  );
}

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

type Filtro = "todas" | EstatusCorrida;
const FILTROS: [Filtro, string][] = [
  ["todas", "Todas"],
  ["en_proceso", "En proceso"],
  ["completada", "Completadas"],
  ["sin_iniciar", "Sin iniciar"],
];

function Lista() {
  const [corridas, setCorridas] = useState<CorridaResumen[] | null>(null);
  const [puedeCoordinar, setPuedeCoordinar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const visibles = (corridas ?? []).filter((c) => filtro === "todas" || c.estatus === filtro);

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
              ? "Cada corrida convierte el debate de una dimensión en una conclusión redactada, comentada por el equipo y validada por la responsable (pasos 1 a 11). El paso 12 junta todas las dimensiones."
              : "Aquí están las conclusiones finales y, si te eligieron para comentar, los borradores que te toca revisar."}
          </p>
        </div>
        {puedeCoordinar && !nueva && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/consenso-dialogo/compilado"
              className="rounded-[10px] border border-border px-4 py-2 text-sm font-medium text-foreground"
            >
              Compilado (paso 12)
            </Link>
            <button
              onClick={() => setNueva(true)}
              className="rounded-[10px] bg-foreground px-4 py-2 text-sm font-medium text-white"
            >
              Nueva corrida
            </button>
          </div>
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
        <>
          {puedeCoordinar && (
            <div className="flex gap-1 rounded-full bg-surface border border-border p-1 self-start w-fit">
              {FILTROS.map(([f, etiqueta]) => (
                <button
                  key={f}
                  onClick={() => setFiltro(f)}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    filtro === f ? "bg-foreground text-white" : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {etiqueta} ({f === "todas" ? corridas.length : corridas.filter((c) => c.estatus === f).length})
                </button>
              ))}
            </div>
          )}
          <div className="card card-lg overflow-hidden">
            <div className="hidden sm:grid grid-cols-[1fr_9rem_12rem_8rem] gap-4 px-5 py-3 text-xs font-medium text-foreground-muted border-b border-border">
              <span>Corrida</span>
              <span>Fecha</span>
              <span>Responsable</span>
              <span>Estatus</span>
            </div>
            <ul>
              {visibles.map((c) => (
                <li key={c.id} className="border-b border-border last:border-b-0">
                  <Link
                    href={`/consenso-dialogo/${c.id}`}
                    className="grid sm:grid-cols-[1fr_9rem_12rem_8rem] gap-1 sm:gap-4 px-5 py-4 hover:bg-surface transition items-center"
                  >
                    <span>
                      <span className="block text-sm font-semibold text-foreground">{c.titulo}</span>
                      <span className="block text-xs text-foreground-muted">{c.dimension_nombre}</span>
                    </span>
                    <span className="text-sm text-foreground-muted">{fechaCorta(c.created_at)}</span>
                    <span className="text-sm text-foreground">{c.responsable_nombre}</span>
                    <span>
                      <Estatus estatus={c.estatus} />
                      {puedeCoordinar && c.estatus === "en_proceso" && (
                        <span className="block text-[11px] text-foreground-muted mt-0.5">
                          {c.aprobados} de {c.total} pasos
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
              {visibles.length === 0 && (
                <li className="px-5 py-4 text-sm text-foreground-muted">No hay corridas con este estatus.</li>
              )}
            </ul>
          </div>
        </>
      )}
    </>
  );
}

export default function ConsensoDialogoPage() {
  return <PlataformaShell app="consenso_dialogo">{() => <Lista />}</PlataformaShell>;
}

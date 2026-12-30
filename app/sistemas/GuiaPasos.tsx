"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Proceso } from "@/lib/sistemas-contenido";
import { EVENTO_CORRIDA, PROCESO_PASO, claveCorrida } from "@/lib/sistemas-documentos";

type Resultados = Record<string, { texto?: string; aprobado?: boolean }>;

function suscribir(cb: () => void) {
  window.addEventListener(EVENTO_CORRIDA, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENTO_CORRIDA, cb);
    window.removeEventListener("storage", cb);
  };
}

// Guía lateral: la secuencia de procesos, que se palomea conforme se aprueban los pasos.
export function GuiaPasos({ sistemaId, procesos }: { sistemaId: string; procesos: Proceso[] }) {
  const clave = claveCorrida(sistemaId);
  const crudo = useSyncExternalStore(
    suscribir,
    () => localStorage.getItem(clave) ?? "",
    () => "",
  );
  const resultados = useMemo<Resultados>(() => {
    try {
      return crudo ? (JSON.parse(crudo).resultados ?? {}) : {};
    } catch {
      return {};
    }
  }, [crudo]);
  const mapa = PROCESO_PASO[sistemaId] ?? {};
  const estados = procesos.map((p) => {
    const paso = mapa[p.id];
    if (paso === "definido") return "hecho";
    const r = paso ? resultados[paso] : undefined;
    return r?.aprobado ? "hecho" : r?.texto ? "corrido" : "pendiente";
  });
  const hechos = estados.filter((e) => e === "hecho").length;

  return (
    <nav className="card p-4 flex flex-col gap-3" aria-label="Secuencia de pasos">
      <div>
        <p className="text-sm font-semibold text-foreground">Secuencia de pasos</p>
        <p className="text-xs text-foreground-muted">
          {hechos} de {procesos.length} listos
        </p>
        <div className="mt-2 h-1.5 rounded-full bg-surface overflow-hidden">
          <div className="h-full bg-verde" style={{ width: `${(hechos / Math.max(procesos.length, 1)) * 100}%` }} />
        </div>
      </div>
      <ol className="flex flex-col gap-1">
        {procesos.map((p, i) => {
          const e = estados[i];
          const paso = mapa[p.id];
          const destino = paso === "definido" ? `paso-${p.id}` : paso ? `paso-${paso}` : undefined;
          return (
            <li key={p.id}>
              <details className="rounded-[8px] px-2 py-1.5 hover:bg-surface">
                <summary className="flex cursor-pointer items-start gap-2 text-sm text-foreground list-none">
                  <input
                    type="checkbox"
                    checked={e === "hecho"}
                    readOnly
                    aria-label={e === "hecho" ? "Listo" : "Pendiente"}
                    className="mt-0.5 h-4 w-4 accent-[var(--verde)] pointer-events-none"
                  />
                  <span className={e === "hecho" ? "text-foreground-muted line-through" : ""}>
                    {p.id} · {p.nombre}
                  </span>
                </summary>
                <div className="mt-1 pl-6 text-xs text-foreground-muted flex flex-col gap-1">
                  <p>{p.pregunta}</p>
                  <p>Salida: {p.salida}</p>
                  {e === "corrido" && <p className="text-[#8a6d00]">Corrido, falta aprobar.</p>}
                  {paso && paso !== p.id && paso !== "definido" && <p>Se cubre en el paso {paso}.</p>}
                  {p.pasos && (
                    <ul className="flex flex-col gap-0.5">
                      {p.pasos.map((x) => (
                        <li key={x.id}>
                          ★ {x.id} {x.nombre} · {x.quien}
                        </li>
                      ))}
                    </ul>
                  )}
                  {destino && (
                    <a href={`#${destino}`} className="underline text-foreground">
                      Ir al paso
                    </a>
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

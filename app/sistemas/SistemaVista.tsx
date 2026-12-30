"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { ESTADO_APP_LABEL } from "@/lib/apps";
import type { SistemaDef } from "@/lib/sistemas";
import { CONTENIDO, type Marca } from "@/lib/sistemas-contenido";
import { CorrerSistema } from "@/app/sistemas/CorrerSistema";

const MARCA: Record<Marca, { simbolo: string; texto: string; color: string }> = {
  cerrado: { simbolo: "✔", texto: "Cerrado", color: "var(--verde)" },
  aprobacion: { simbolo: "✋", texto: "Falta aprobación", color: "#8a6d00" },
  info: { simbolo: "❓", texto: "Falta información", color: "#8a6d00" },
  pendiente: { simbolo: "○", texto: "Pendiente", color: "var(--foreground-muted)" },
};

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
      <h2 className="text-base font-semibold tracking-tight text-foreground">{titulo}</h2>
      {children}
    </section>
  );
}

// Vista de lectura de un sistema: propósito, procesos, decisiones y pendientes.
export function SistemaVista({ sistema }: { sistema: SistemaDef }) {
  const c = CONTENIDO[sistema.id];
  return (
    <PlataformaShell app="sistemas">
      {() => (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{sistema.nombre}</h1>
            <p className="text-sm text-foreground-muted mt-1">{ESTADO_APP_LABEL[sistema.estado]}</p>
            <p className="text-sm text-foreground mt-4 max-w-3xl">{c ? c.proposito : sistema.descripcion}</p>
          </div>

          {c && (
            <>
              <CorrerSistema sistemaId={sistema.id} />

              <Seccion titulo="Qué entrega">
                <p className="text-sm text-foreground">{c.salida}</p>
              </Seccion>

              <Seccion titulo={`Procesos (${c.procesos.length})`}>
                <div className="flex flex-col gap-2">
                  {c.procesos.map((p) => (
                    <details key={p.id} className="rounded-[10px] border border-border p-3">
                      <summary className="cursor-pointer text-sm font-medium text-foreground">
                        {p.id} · {p.nombre}
                      </summary>
                      <p className="mt-2 text-sm text-foreground-muted">{p.pregunta}</p>
                      <p className="mt-1 text-sm text-foreground">Salida: {p.salida}</p>
                      {p.pasos && (
                        <ul className="mt-2 flex flex-col gap-1">
                          {p.pasos.map((x) => (
                            <li key={x.id} className="text-sm text-foreground">
                              ★ {x.id} {x.nombre} <span className="text-foreground-muted">· {x.quien}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </details>
                  ))}
                </div>
                {sistema.id === "s2" && (
                  <p className="text-xs text-foreground-muted">★ = paso de la ruta mínima para la primera corrida.</p>
                )}
              </Seccion>

              {c.casos && (
                <Seccion titulo="Casos que se comparan">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-foreground-muted">
                          <th className="py-1 pr-3">Caso</th>
                          <th className="py-1 pr-3">Documentos</th>
                          <th className="py-1 pr-3">Cobertura</th>
                          <th className="py-1">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.casos.map((k) => (
                          <tr key={k.caso} className="border-t border-border align-top">
                            <td className="py-2 pr-3 font-medium text-foreground">{k.caso}</td>
                            <td className="py-2 pr-3 text-foreground">
                              {k.enlace ? (
                                <a href={k.enlace} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                                  {k.documentos}
                                </a>
                              ) : (
                                k.documentos
                              )}
                            </td>
                            <td className="py-2 pr-3 text-foreground-muted">{k.nota}</td>
                            <td className="py-2" style={{ color: MARCA[k.estado].color }}>
                              {MARCA[k.estado].simbolo} {k.estado === "cerrado" ? "Listo" : MARCA[k.estado].texto}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Seccion>
              )}

              {c.variables && (
                <Seccion titulo="Variables por familia">
                  <ul className="flex flex-col gap-1">
                    {c.variables.map((v) => (
                      <li key={v.familia} className="text-sm text-foreground">
                        <span className="font-medium">{v.familia}:</span> {v.cuantas} · {v.duena}
                      </li>
                    ))}
                  </ul>
                  {c.escala && (
                    <ul className="flex flex-col gap-1 border-t border-border pt-3">
                      {c.escala.map((e) => (
                        <li key={e} className="text-sm text-foreground">{e}</li>
                      ))}
                    </ul>
                  )}
                </Seccion>
              )}

              <Seccion titulo="Decisiones tomadas">
                <ul className="flex flex-col gap-2">
                  {c.decisiones.map((d) => (
                    <li
                      key={d.id}
                      className="rounded-[10px] p-3 text-sm text-foreground"
                      style={{ background: d.deAny ? "var(--amarillo-bg)" : "var(--surface)" }}
                    >
                      <span className="font-medium">
                        {d.id} · {d.tema}
                        {d.deAny ? " *" : ""}:
                      </span>{" "}
                      {d.decision}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-foreground-muted">
                  * En amarillo: decisiones que tomó Any (Loreto Consultora) a partir de los comentarios del equipo.
                </p>
              </Seccion>

              <Seccion titulo="Lo que falta">
                <ul className="flex flex-col gap-1.5">
                  {c.pendientes.map((p) => (
                    <li key={p.texto} className="text-sm text-foreground">
                      <span style={{ color: MARCA[p.marca].color }}>{MARCA[p.marca].simbolo}</span> {p.texto}{" "}
                      <span className="text-foreground-muted">· {p.quien}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-foreground-muted">
                  ✔ cerrado · ✋ falta aprobación humana · ❓ falta información · ○ pendiente
                </p>
              </Seccion>
            </>
          )}
        </>
      )}
    </PlataformaShell>
  );
}

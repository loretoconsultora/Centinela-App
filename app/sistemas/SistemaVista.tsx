"use client";

import { PlataformaShell } from "@/app/components/PlataformaShell";
import { ESTADO_APP_LABEL } from "@/lib/apps";
import type { SistemaDef } from "@/lib/sistemas";
import { CONTENIDO, type Marca } from "@/lib/sistemas-contenido";
import { CorrerSistema } from "@/app/sistemas/CorrerSistema";
import { GuiaPasos } from "@/app/sistemas/GuiaPasos";
import { BASE_SISTEMA } from "@/lib/sistemas-documentos";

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
  const conPantallas = !!BASE_SISTEMA[sistema.id];
  const secciones = c ? (
    <>
              <Seccion titulo="Qué entrega">
                <p className="text-sm text-foreground">{c.salida}</p>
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

              {c.pendientes.length > 0 && (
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
              )}
    </>
  ) : null;
  return (
    <PlataformaShell app="sistemas">
      {() => (
        <>
          {!conPantallas && (
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">{sistema.nombre}</h1>
            <p className="text-sm text-foreground-muted mt-1">{ESTADO_APP_LABEL[sistema.estado]}</p>
            <p className="text-sm text-foreground mt-4 max-w-3xl">{c ? c.proposito : sistema.descripcion}</p>
          </div>
          )}

          {c && (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
              <aside className="order-first lg:order-last lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
                <GuiaPasos sistemaId={sistema.id} procesos={c.procesos} />
              </aside>
              <div className="flex flex-col gap-6 min-w-0">
              <CorrerSistema
                sistemaId={sistema.id}
                nombre={conPantallas ? sistema.nombre : undefined}
                descripcion={conPantallas ? c.proposito : undefined}
                salida={conPantallas ? c.salida : undefined}
                detalle={conPantallas ? secciones : undefined}
              />

              {!conPantallas && secciones}
              </div>
            </div>
          )}
        </>
      )}
    </PlataformaShell>
  );
}

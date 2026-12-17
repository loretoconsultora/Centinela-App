"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Markdown } from "@/app/components/Markdown";
import { PlataformaShell } from "@/app/components/PlataformaShell";
import type { Compilado } from "@/lib/consenso/compilado";

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

// Paso 12 · compilado: junta la versión corregida (paso 11 aprobado) de todas las dimensiones.
function Contenido() {
  const [datos, setDatos] = useState<Compilado | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/consenso/compilado")
      .then(async (res) => {
        const d = await res.json();
        if (!res.ok) setError(d.error || "No se pudo cargar el compilado.");
        else setDatos(d);
      })
      .catch(() => setError("Error de conexión."));
  }, []);

  if (error) return <p className="text-sm text-rojo">{error}</p>;
  if (!datos) return <p className="text-sm text-foreground-muted">Cargando…</p>;
  const hay = datos.secciones.length > 0;

  return (
    <>
      <div>
        <Link href="/consenso-dialogo" className="text-xs text-foreground-muted hover:text-foreground">
          ← Todas las corridas
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground mt-3">
          Paso 12 · Compilado de todas las dimensiones
        </h1>
        <p className="text-sm text-foreground-muted mt-1">
          Junta, en un solo documento y por orden de dimensión, la versión corregida aprobada de cada una. Si una dimensión
          tiene más de una corrida completa, se usa la más reciente.
        </p>
      </div>

      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">
          {datos.secciones.length} dimensión{datos.secciones.length === 1 ? "" : "es"} incluida
          {datos.secciones.length === 1 ? "" : "s"}
        </h2>
        {hay ? (
          <ul className="flex flex-col gap-1.5">
            {datos.secciones.map((s) => (
              <li key={s.corrida_id} className="text-sm text-foreground">
                <span className="text-verde">✔</span> {s.dimension} ·{" "}
                <Link href={`/consenso-dialogo/${s.corrida_id}`} className="underline underline-offset-2">
                  {s.titulo}
                </Link>{" "}
                <span className="text-foreground-muted">
                  · {s.responsable} · aprobada {fechaCorta(s.fecha)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-foreground-muted">
            Todavía ninguna dimensión tiene su versión corregida (paso 11) aprobada.
          </p>
        )}
        {datos.faltan.length > 0 && (
          <p className="text-sm text-[#8a6d00] border-t border-border pt-3">
            Todavía faltan: {datos.faltan.join(", ")}.
          </p>
        )}
        {hay && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-foreground-muted">Descargar compilado:</span>
            {(["docx", "pdf"] as const).map((f) => (
              <a
                key={f}
                href={`/api/consenso/compilado?formato=${f}`}
                className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground"
              >
                {f === "docx" ? "Word (.docx)" : "PDF"}
              </a>
            ))}
          </div>
        )}
      </section>

      {datos.secciones.map((s) => (
        <details key={s.corrida_id} className="card card-lg p-5 sm:p-6">
          <summary className="cursor-pointer text-base font-semibold tracking-tight text-foreground">{s.dimension}</summary>
          <div className="mt-3 overflow-x-auto">
            <Markdown texto={s.texto} />
          </div>
          <p className="mt-3 border-t border-border pt-3 text-sm text-foreground-muted">Firma: {s.responsable}</p>
        </details>
      ))}
    </>
  );
}

export default function CompiladoPage() {
  return <PlataformaShell app="consenso_dialogo">{() => <Contenido />}</PlataformaShell>;
}

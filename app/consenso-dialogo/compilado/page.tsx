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
  // Orden elegido (ids de corrida) y las que entran al compilado.
  const [orden, setOrden] = useState<string[]>([]);
  const [fuera, setFuera] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/consenso/compilado")
      .then(async (res) => {
        const d = await res.json();
        if (!res.ok) setError(d.error || "No se pudo cargar el compilado.");
        else {
          setDatos(d);
          setOrden((d as Compilado).secciones.map((x) => x.corrida_id));
        }
      })
      .catch(() => setError("Error de conexión."));
  }, []);

  if (error) return <p className="text-sm text-rojo">{error}</p>;
  if (!datos) return <p className="text-sm text-foreground-muted">Cargando…</p>;
  const porId = new Map(datos.secciones.map((s) => [s.corrida_id, s]));
  const ordenadas = orden.map((id) => porId.get(id)).filter((s): s is NonNullable<typeof s> => !!s);
  const elegidas = ordenadas.filter((s) => !fuera.has(s.corrida_id));
  const hay = datos.secciones.length > 0;
  const mover = (i: number, d: -1 | 1) =>
    setOrden((o) => {
      const j = i + d;
      if (j < 0 || j >= o.length) return o;
      const n = [...o];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const alternar = (id: string) =>
    setFuera((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const parametro = encodeURIComponent(elegidas.map((s) => s.corrida_id).join(","));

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
          {elegidas.length} de {datos.secciones.length} dimensión{datos.secciones.length === 1 ? "" : "es"} en el compilado
        </h2>
        {hay ? (
          <ul className="flex flex-col gap-1.5">
            {ordenadas.map((s, i) => (
              <li key={s.corrida_id} className="flex flex-wrap items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={!fuera.has(s.corrida_id)}
                  onChange={() => alternar(s.corrida_id)}
                  aria-label={`Incluir ${s.dimension}`}
                />
                <span className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => mover(i, -1)}
                    disabled={i === 0}
                    className="rounded border border-border px-1.5 text-xs disabled:opacity-30"
                    aria-label={`Subir ${s.dimension}`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => mover(i, 1)}
                    disabled={i === ordenadas.length - 1}
                    className="rounded border border-border px-1.5 text-xs disabled:opacity-30"
                    aria-label={`Bajar ${s.dimension}`}
                  >
                    ↓
                  </button>
                </span>
                <span>
                  {i + 1}. {s.dimension} ·{" "}
                <Link href={`/consenso-dialogo/${s.corrida_id}`} className="underline underline-offset-2">
                  {s.titulo}
                </Link>{" "}
                <span className="text-foreground-muted">
                  · {s.responsable} · aprobada {fechaCorta(s.fecha)}
                </span>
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
          <p className="text-xs text-foreground-muted">
            Marca las dimensiones que entran y acomódalas con las flechas. La descarga respeta ese orden.
          </p>
        )}
        {elegidas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-foreground-muted">Descargar compilado:</span>
            {(["docx", "pdf"] as const).map((f) => (
              <a
                key={f}
                href={`/api/consenso/compilado?formato=${f}&corridas=${parametro}`}
                className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground"
              >
                {f === "docx" ? "Word (.docx)" : "PDF"}
              </a>
            ))}
          </div>
        )}
      </section>

      {elegidas.map((s) => (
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

"use client";

import { useState } from "react";
import Link from "next/link";
import { Markdown } from "@/app/components/Markdown";
import { ListaInsumos } from "@/app/consenso-dialogo/ListaInsumos";
import type { CorridaDetalle } from "@/lib/consenso/tipos";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

// Lo que ve quien no es núcleo ni administradora: el título, los documentos de origen
// (el input) y la versión final. Si fue elegida para comentar, también el borrador, con
// una caja para dejar sus comentarios mientras la ronda esté abierta.
export function VistaLector({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const { corrida, dimension } = detalle;
  const paso = detalle.pasos[0];
  const esBorrador = detalle.modoLector === "borrador";
  const [texto, setTexto] = useState("");
  const [seccion, setSeccion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setError(null);
    setEnviando(true);
    try {
      const res = await fetch(`/api/consenso/corridas/${corrida.id}/comentarios`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto, seccion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || "No se pudo enviar el comentario.");
      setTexto("");
      setSeccion("");
      onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setEnviando(false);
    }
  }
  async function borrar(id: string) {
    if (!confirm("¿Borrar este comentario?")) return;
    const res = await fetch(`/api/consenso/corridas/${corrida.id}/comentarios?cid=${id}`, { method: "DELETE" });
    if (!res.ok) setError((await res.json().catch(() => ({}))).error || "No se pudo borrar.");
    else onCambio();
  }

  return (
    <>
      <div>
        <Link href="/consenso-dialogo" className="text-xs text-foreground-muted hover:text-foreground">
          ← Todas las conclusiones
        </Link>
        <p className="text-xs text-foreground-muted mt-3">{dimension.nombre}</p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{corrida.titulo}</h1>
        <p className="text-sm text-foreground-muted mt-1">
          Responsable (firma): <span className="text-foreground">{corrida.responsable_nombre}</span>
        </p>
      </div>

      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Documentos de origen</h2>
        <p className="text-xs text-foreground-muted">Las tablas de debate de donde salió esta conclusión.</p>
        <ListaInsumos insumos={detalle.insumos} />
      </section>

      <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
        <h2 className="text-base font-semibold tracking-tight text-foreground">
          {esBorrador ? "Borrador para comentar" : "Conclusión final"}
        </h2>
        {esBorrador && (
          <p className="text-sm text-foreground-muted">
            Lee el borrador y deja tus comentarios abajo. Si prefieres revisarlo sin conexión, descárgalo en Word y usa la plantilla.
          </p>
        )}
        {paso?.resultado ? <Markdown texto={paso.resultado} /> : null}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-foreground-muted">Descargar:</span>
          {(["docx", "pdf"] as const).map((f) => (
            <a
              key={f}
              href={`/api/consenso/corridas/${corrida.id}/descargar?parte=conclusion&formato=${f}`}
              className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground"
            >
              {f === "docx" ? "Word (.docx)" : "PDF"}
            </a>
          ))}
          {esBorrador && (
            <a
              href={`/api/consenso/corridas/${corrida.id}/descargar?parte=plantilla&formato=docx`}
              className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground"
            >
              Plantilla de comentarios (Word)
            </a>
          )}
        </div>
        <p className="text-sm text-foreground-muted border-t border-border pt-3">Firma: {corrida.responsable_nombre}</p>
      </section>

      {esBorrador && (
        <section className="card card-lg p-5 sm:p-6 flex flex-col gap-3">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Tus comentarios</h2>
          {error && <p className="text-sm text-rojo">{error}</p>}
          {detalle.comentarios.length === 0 && <p className="text-sm text-foreground-muted">Todavía no has dejado comentarios.</p>}
          <ul className="flex flex-col gap-2">
            {detalle.comentarios.map((c) => (
              <li key={c.id} className="rounded-[10px] border border-border p-3 flex flex-col gap-1">
                {c.seccion && <p className="text-xs text-foreground-muted">Apartado: {c.seccion}</p>}
                <p className="text-sm text-foreground whitespace-pre-wrap">{c.texto}</p>
                <button onClick={() => borrar(c.id)} className="self-start text-xs text-foreground-muted underline underline-offset-2 hover:text-rojo">
                  Borrar
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <input className={campo} value={seccion} onChange={(e) => setSeccion(e.target.value)} placeholder="Apartado o tópico (opcional)" maxLength={200} />
            <textarea
              className={`${campo} min-h-24`}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escribe tu comentario o la redacción que propones"
            />
            <button
              disabled={enviando || texto.trim().length < 3}
              onClick={enviar}
              className="rounded-[10px] bg-foreground px-4 py-2 text-sm font-medium text-white disabled:opacity-40 self-start"
            >
              {enviando ? "Enviando…" : "Enviar comentario"}
            </button>
            <p className="text-xs text-foreground-muted">
              Si la ronda ya se cerró, no se pueden agregar más comentarios. Tu responsable decide cuáles entran a la versión final.
            </p>
          </div>
        </section>
      )}
    </>
  );
}

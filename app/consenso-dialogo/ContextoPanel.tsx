"use client";

import { useState } from "react";
import { BOTON_ICONO, IconoBasura } from "@/app/consenso-dialogo/Iconos";
import type { CorridaDetalle, TipoInsumo } from "@/lib/consenso/tipos";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

type TipoBloque = Extract<TipoInsumo, "decision_previa" | "info_complementaria">;
type TipoContexto = TipoBloque | "documento_apoyo";

export const BLOQUES_CONTEXTO: { tipo: TipoBloque; titulo: string; ayuda: string }[] = [
  {
    tipo: "decision_previa",
    titulo: "Decisiones tomadas",
    ayuda:
      "Lo que ya se decidió y debe tomarse en cuenta (de dimensiones previas o de un marco más general). Escríbelo o sube un archivo.",
  },
  {
    tipo: "info_complementaria",
    titulo: "Información complementaria",
    ayuda:
      "Información que complementa el trabajo (de dimensiones previas o del marco general) pero que no es una decisión cerrada. Escríbela o sube un archivo.",
  },
];

/** Una entrada todavía sin guardar (al crear la corrida se guardan después de crearla). */
export interface BorradorEntrada {
  nombre: string;
  link: string;
  archivo: File | null;
  texto: string;
  usar: boolean;
}

export function formDeEntrada(tipo: TipoContexto, b: BorradorEntrada): FormData {
  const form = new FormData();
  form.set("tipo", tipo);
  form.set("usar", b.usar ? "1" : "0");
  if (b.nombre.trim()) form.set("nombre", b.nombre.trim());
  if (b.archivo) form.set("archivo", b.archivo);
  else if (b.link.trim()) form.set("link", b.link.trim());
  else form.set("texto", b.texto);
  return form;
}

const vacia = (): BorradorEntrada => ({ nombre: "", link: "", archivo: null, texto: "", usar: true });

// Formulario para agregar una entrada: texto escrito, link de Google Doc o archivo, con su casilla.
export function FormEntrada({
  onAgregar,
  conCasilla = true,
}: {
  conCasilla?: boolean;
  /** Devuelve un mensaje de error, o null si se agregó bien. */
  onAgregar: (b: BorradorEntrada) => Promise<string | null>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [b, setB] = useState<BorradorEntrada>(vacia());
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="self-start rounded-[10px] border border-border px-3 py-1.5 text-xs font-medium text-foreground"
      >
        + Agregar
      </button>
    );
  }
  const listo = !!b.archivo || b.link.trim().length > 10 || b.texto.trim().length > 20;
  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-border p-3">
      <input
        className={campo}
        value={b.nombre}
        onChange={(e) => setB({ ...b, nombre: e.target.value })}
        placeholder="Nombre (opcional), por ejemplo: Decisiones de la dimensión 2"
        maxLength={200}
      />
      <textarea
        className={`${campo} min-h-24`}
        value={b.texto}
        onChange={(e) => setB({ ...b, texto: e.target.value, link: "", archivo: null })}
        placeholder="Escribe aquí…"
      />
      <p className="text-xs text-foreground-muted">o sube un archivo o pega el link de un Google Doc:</p>
      <input
        type="file"
        accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md"
        onChange={(e) => setB({ ...b, archivo: e.target.files?.[0] ?? null, link: "", texto: "" })}
        className="text-sm"
      />
      <input
        className={campo}
        value={b.link}
        onChange={(e) => setB({ ...b, link: e.target.value, archivo: null, texto: "" })}
        placeholder="https://docs.google.com/document/…"
      />
      {conCasilla && (
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={b.usar} onChange={(e) => setB({ ...b, usar: e.target.checked })} />
          Usar en la redacción del papel de trabajo final
        </label>
      )}
      {error && <p className="text-xs text-rojo">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!listo || enviando}
          onClick={async () => {
            setError(null);
            setEnviando(true);
            const e = await onAgregar(b);
            setEnviando(false);
            if (e) return setError(e);
            setB(vacia());
            setAbierto(false);
          }}
          className="rounded-[10px] bg-foreground px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
        >
          {enviando ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="text-xs text-foreground-muted">
          Cancelar
        </button>
      </div>
    </div>
  );
}

function Casilla({ marcada, deshabilitada, onCambio }: { marcada: boolean; deshabilitada?: boolean; onCambio: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-foreground-muted">
      <input type="checkbox" checked={marcada} disabled={deshabilitada} onChange={(e) => onCambio(e.target.checked)} />
      Usar en la redacción
    </label>
  );
}

// Al crear la corrida: las entradas se juntan aquí y se guardan cuando la corrida ya existe.
export function ContextoPendiente({
  entradas,
  onCambio,
}: {
  entradas: Record<TipoBloque, BorradorEntrada[]>;
  onCambio: (e: Record<TipoBloque, BorradorEntrada[]>) => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      {BLOQUES_CONTEXTO.map((bl) => (
        <div key={bl.tipo} className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">{bl.titulo}</p>
          <p className="text-xs text-foreground-muted">{bl.ayuda}</p>
          <ul className="flex flex-col gap-2">
            {entradas[bl.tipo].map((e, i) => (
              <li key={i} className="flex items-start justify-between gap-3 rounded-[10px] bg-surface p-3 text-sm">
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-medium text-foreground truncate">
                    {e.nombre.trim() || e.archivo?.name || (e.link ? "Google Doc" : "Texto escrito")}
                  </span>
                  <Casilla
                    marcada={e.usar}
                    onCambio={(v) =>
                      onCambio({ ...entradas, [bl.tipo]: entradas[bl.tipo].map((x, k) => (k === i ? { ...x, usar: v } : x)) })
                    }
                  />
                </div>
                <button
                  type="button"
                  title="Quitar"
                  aria-label="Quitar"
                  onClick={() => onCambio({ ...entradas, [bl.tipo]: entradas[bl.tipo].filter((_, k) => k !== i) })}
                  className={BOTON_ICONO}
                >
                  <IconoBasura />
                </button>
              </li>
            ))}
          </ul>
          <FormEntrada
            onAgregar={async (b) => {
              onCambio({ ...entradas, [bl.tipo]: [...entradas[bl.tipo], b] });
              return null;
            }}
          />
        </div>
      ))}
    </div>
  );
}

// En una corrida ya creada: ver, agregar, marcar «usar en la redacción» y borrar.
export function ContextoPanel({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const id = detalle.corrida.id;
  const puede = detalle.puedeCoordinar;

  async function llamar(url: string, init: RequestInit) {
    setError(null);
    try {
      const res = await fetch(url, init);
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error || `No se pudo guardar (código ${res.status}).`);
        return d?.error || "No se pudo guardar.";
      }
      onCambio();
      return null;
    } catch {
      setError("Error de conexión.");
      return "Error de conexión.";
    }
  }

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold tracking-tight text-foreground">Contexto previo del papel de trabajo</h3>
        <p className="text-sm text-foreground-muted mt-1">
          Las entradas marcadas con «Usar en la redacción» se integran, como parte de un mismo texto, en el papel de
          trabajo del paso 9. Si cambias algo aquí, el paso 9 en adelante queda desactualizado y se vuelve a correr.
        </p>
      </div>
      {BLOQUES_CONTEXTO.map((bl) => {
        const lista = detalle.insumos.filter((i) => i.tipo === bl.tipo);
        return (
          <div key={bl.tipo} className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">{bl.titulo}</p>
            <p className="text-xs text-foreground-muted">{bl.ayuda}</p>
            {lista.length === 0 && <p className="text-xs text-foreground-muted">Sin entradas.</p>}
            <ul className="flex flex-col gap-2">
              {lista.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-3 rounded-[10px] bg-surface p-3 text-sm">
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="font-medium text-foreground truncate">{i.nombre}</span>
                    <span className="text-xs text-foreground-muted">{i.caracteres.toLocaleString("es-MX")} caracteres</span>
                    <Casilla
                      marcada={i.usar_en_redaccion}
                      deshabilitada={!puede}
                      onCambio={(v) =>
                        void llamar(`/api/consenso/corridas/${id}/insumos?insumo=${i.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ usar_en_redaccion: v }),
                        })
                      }
                    />
                  </div>
                  {puede && (
                    <button
                      type="button"
                      title="Quitar"
                      aria-label={`Quitar ${i.nombre}`}
                      onClick={() => {
                        if (confirm(`¿Quitar «${i.nombre}»?`)) {
                          void llamar(`/api/consenso/corridas/${id}/insumos?insumo=${i.id}`, { method: "DELETE" });
                        }
                      }}
                      className={BOTON_ICONO}
                    >
                      <IconoBasura />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {puede && (
              <FormEntrada
                onAgregar={(b) =>
                  llamar(`/api/consenso/corridas/${id}/insumos`, { method: "POST", body: formDeEntrada(bl.tipo, b) })
                }
              />
            )}
          </div>
        );
      })}
      {error && <p className="text-sm text-rojo">{error}</p>}
    </section>
  );
}

// Paso 6 · Información adicional: varios documentos, textos o links que también responden
// tópicos o preguntas (útil en dimensiones que se corrieron sin la herramienta).
export function InformacionAdicionalPanel({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const id = detalle.corrida.id;
  const puede = detalle.puedeCoordinar;
  const lista = detalle.insumos.filter((i) => i.tipo === "documento_apoyo");

  async function llamar(url: string, init: RequestInit) {
    setError(null);
    try {
      const res = await fetch(url, init);
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        const m = d?.error || `No se pudo guardar (código ${res.status}).`;
        setError(m);
        return m as string;
      }
      onCambio();
      return null;
    } catch {
      setError("Error de conexión.");
      return "Error de conexión.";
    }
  }

  return (
    <div className="rounded-[10px] border border-border p-4 flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium text-foreground">Información adicional</p>
        <p className="text-xs text-foreground-muted">
          Opcional: documentos, textos o links que también responden tópicos o preguntas (por ejemplo, el documento de
          bienestar para el tópico 14). Puedes agregar varios, y el paso 7 los usa junto con la transcripción.
        </p>
      </div>
      {lista.length === 0 && <p className="text-xs text-foreground-muted">Sin entradas.</p>}
      <ul className="flex flex-col gap-2">
        {lista.map((i) => (
          <li key={i.id} className="flex items-start justify-between gap-3 rounded-[10px] bg-surface p-3 text-sm">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="font-medium text-foreground truncate">{i.nombre}</span>
              <span className="text-xs text-foreground-muted">{i.caracteres.toLocaleString("es-MX")} caracteres</span>
              {i.advertencia && <span className="text-xs text-[#8a6d00]">{i.advertencia}</span>}
            </div>
            {puede && (
              <button
                type="button"
                title="Quitar"
                aria-label={`Quitar ${i.nombre}`}
                onClick={() => {
                  if (confirm(`¿Quitar «${i.nombre}»?`)) {
                    void llamar(`/api/consenso/corridas/${id}/insumos?insumo=${i.id}`, { method: "DELETE" });
                  }
                }}
                className={BOTON_ICONO}
              >
                <IconoBasura />
              </button>
            )}
          </li>
        ))}
      </ul>
      {puede && (
        <FormEntrada
          conCasilla={false}
          onAgregar={(b) =>
            llamar(`/api/consenso/corridas/${id}/insumos`, { method: "POST", body: formDeEntrada("documento_apoyo", b) })
          }
        />
      )}
      {error && <p className="text-xs text-rojo">{error}</p>}
    </div>
  );
}

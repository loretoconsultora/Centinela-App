"use client";

import { useEffect, useState } from "react";
import { Markdown } from "@/app/components/Markdown";

export interface Revision {
  id: string;
  paso: string;
  revisora_id: string | null;
  revisora_nombre: string;
  alcance: string;
  estado: "pendiente" | "ajustando" | "verificada";
  ronda: number;
  version_actual: number;
  verificada_en: string | null;
  mia: boolean;
  comentarios: { id: string; ronda: number; version: number; autor_nombre: string; texto: string; created_at: string }[];
}

type Versiones = Record<string, { version: number; texto: string; origen: string; created_at: string }[]>;

const ESTADO: Record<Revision["estado"], { texto: string; color: string }> = {
  pendiente: { texto: "Pendiente de revisar", color: "#8a6d00" },
  ajustando: { texto: "La IA prepara la versión nueva", color: "#8a6d00" },
  verificada: { texto: "Verificado", color: "var(--verde)" },
};

// Estado de la revisión de cada revisora en un paso. «Verificado» es solo para
// lectura interna: nunca sale en la descarga ni en el papel de trabajo.
export function RevisionesPaso({ revisiones }: { revisiones: Revision[] }) {
  if (!revisiones.length) return null;
  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-2">
      {revisiones.map((r) => (
        <span key={r.id} className="rounded-full border border-border px-2.5 py-0.5 text-xs" style={{ color: ESTADO[r.estado].color }}>
          {r.estado === "verificada" ? "✔" : "✋"} {r.revisora_nombre} · {ESTADO[r.estado].texto}
          {r.version_actual > 1 ? ` · v${r.version_actual}` : ""}
          {!r.revisora_id ? " · sin cuenta asignada" : ""}
        </span>
      ))}
    </div>
  );
}

// Panel de la revisora: lo que le toca revisar, la versión vigente, sus
// comentarios y los botones Terminar revisión y Verificar.
export function TusRevisiones({
  revisiones,
  yo,
  versiones,
  titulos,
  onCambio,
}: {
  revisiones: Revision[];
  yo: string | null;
  versiones: Versiones;
  titulos: Record<string, string>;
  onCambio: () => Promise<void>;
}) {
  const [enlazada, setEnlazada] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setEnlazada(new URLSearchParams(window.location.search).get("revision")), 0);
    return () => clearTimeout(t);
  }, []);
  const mias = revisiones.filter(
    (r) => r.estado !== "verificada" && ((yo && r.revisora_id === yo) || (r.id === enlazada && r.mia)),
  );
  if (!mias.length) return null;
  return (
    <div className="flex flex-col gap-3 rounded-[12px] border-2 border-[#8a6d00]/40 bg-[var(--amarillo-bg,#fff8e1)] p-4">
      <p className="text-sm font-semibold text-foreground">Tu revisión pendiente</p>
      {mias.map((r) => (
        <Panel key={r.id} r={r} version={ultimaVersion(versiones, r.paso)} titulo={titulos[r.paso] ?? r.paso} onCambio={onCambio} />
      ))}
    </div>
  );
}

function ultimaVersion(versiones: Versiones, paso: string) {
  const v = versiones[paso];
  return v?.length ? v[v.length - 1] : null;
}

function Panel({
  r,
  version,
  titulo,
  onCambio,
}: {
  r: Revision;
  version: { version: number; texto: string } | null;
  titulo: string;
  onCambio: () => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const deRonda = r.comentarios.filter((c) => c.ronda === r.ronda);
  const anteriores = r.comentarios.filter((c) => c.ronda < r.ronda);

  const accion = async (accion: "comentar" | "terminar" | "verificar") => {
    if (accion === "verificar" && !confirm("¿Verificar este paso? Queda cerrado como Verificado.")) return;
    setOcupado(accion);
    setError(null);
    try {
      const res = await fetch(`/api/sistemas/revisiones/${r.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion, texto }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "No se pudo guardar.");
      if (accion === "comentar") setTexto("");
      await onCambio();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setOcupado(null);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-border bg-background p-3">
      <p className="text-sm font-medium text-foreground">
        Paso {r.paso} · {titulo}{" "}
        <span className="text-xs font-normal text-foreground-muted">
          · v{version?.version ?? r.version_actual} · ronda {r.ronda}
        </span>
      </p>
      <p className="text-sm text-foreground">
        <span className="font-medium">Te toca revisar:</span> {r.alcance}
      </p>
      {version && (
        <details>
          <summary className="cursor-pointer text-xs text-foreground-muted">Ver la versión v{version.version}</summary>
          <div className="mt-2 max-h-[60vh] overflow-auto">
            <Markdown texto={version.texto} />
          </div>
        </details>
      )}
      {anteriores.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-foreground-muted">Comentarios de rondas anteriores ({anteriores.length})</summary>
          <ul className="mt-1 flex flex-col gap-1 text-xs text-foreground-muted">
            {anteriores.map((c) => (
              <li key={c.id}>
                Ronda {c.ronda} · v{c.version}: {c.texto}
              </li>
            ))}
          </ul>
        </details>
      )}
      {deRonda.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-foreground">
          {deRonda.map((c) => (
            <li key={c.id} className="rounded-[8px] bg-surface px-2 py-1">
              {c.texto}
            </li>
          ))}
        </ul>
      )}
      <textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Escribe un comentario sobre esta versión"
        className="min-h-[60px] rounded-[10px] border border-border p-3 text-sm"
        disabled={r.estado === "ajustando"}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground disabled:opacity-40"
          disabled={!texto.trim() || !!ocupado || r.estado === "ajustando"}
          onClick={() => void accion("comentar")}
        >
          {ocupado === "comentar" ? "Guardando…" : "Agregar comentario"}
        </button>
        <button
          type="button"
          className="rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground disabled:opacity-40"
          disabled={!deRonda.length || !!ocupado || r.estado === "ajustando"}
          title={deRonda.length ? "La IA ajusta el paso con tus comentarios y te avisa la versión nueva" : "Agrega al menos un comentario"}
          onClick={() => void accion("terminar")}
        >
          {ocupado === "terminar" || r.estado === "ajustando" ? "Preparando la versión nueva…" : "Terminar revisión"}
        </button>
        <button
          type="button"
          className="rounded-[10px] bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-40"
          disabled={!!ocupado || r.estado === "ajustando"}
          onClick={() => void accion("verificar")}
        >
          {ocupado === "verificar" ? "Guardando…" : "Verificar"}
        </button>
      </div>
      <p className="text-xs text-foreground-muted">
        «Terminar revisión» genera la versión siguiente con tus comentarios y te avisa para revisarla. «Verificar» cierra tu revisión.
      </p>
      {error && <p className="text-sm text-rojo">{error}</p>}
    </div>
  );
}

interface DefRevisora {
  id: string;
  paso: string;
  nombre: string;
  alcance: string;
  perfil_id: string | null;
}

// Quién revisa cada paso. La administradora puede cambiar la cuenta de cada revisora.
export function RevisorasConfig({ sistemaId }: { sistemaId: string }) {
  const [datos, setDatos] = useState<{ revisoras: DefRevisora[]; personas: { id: string; nombre: string }[]; puedeEditar: boolean } | null>(null);
  const cargar = async () => {
    const r = await fetch(`/api/sistemas/revisoras?sistema=${sistemaId}`);
    const d = await r.json().catch(() => null);
    if (r.ok && d && !d.sinTabla) setDatos(d);
  };
  useEffect(() => {
    const t = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sistemaId]);
  if (!datos || !datos.revisoras.length) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-foreground-muted">Quién revisa cada paso</summary>
      <ul className="mt-2 flex flex-col gap-2">
        {datos.revisoras.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-2 text-xs text-foreground">
            <span className="font-medium">Paso {d.paso} · {d.nombre}:</span>
            <span className="text-foreground-muted">{d.alcance}</span>
            {datos.puedeEditar ? (
              <select
                value={d.perfil_id ?? ""}
                onChange={async (e) => {
                  await fetch("/api/sistemas/revisoras", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: d.id, perfil_id: e.target.value || null }),
                  });
                  await cargar();
                }}
                className="rounded-[8px] border border-border px-2 py-1"
              >
                <option value="">Sin cuenta</option>
                {datos.personas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            ) : (
              <span>{datos.personas.find((p) => p.id === d.perfil_id)?.nombre ?? "Sin cuenta"}</span>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

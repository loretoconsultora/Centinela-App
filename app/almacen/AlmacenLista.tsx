"use client";

import { useCallback, useEffect, useState } from "react";

interface Hallazgo {
  id: string;
  sistema: string;
  origen: string;
  corrida_ref: string | null;
  titulo: string;
  descripcion: string | null;
  fuente: string | null;
  categoria_id: string | null;
  asignado_a: string | null;
  fecha_compromiso: string | null;
  resuelto: boolean;
  created_at: string;
}
interface Datos {
  hallazgos: Hallazgo[];
  categorias: { id: string; nombre: string }[];
  personas: { id: string; nombre: string }[];
  yo: string;
  nucleo: boolean;
  resuelveTodo: boolean;
  sinTabla?: boolean;
}

const NOMBRE_SISTEMA: Record<string, string> = {
  s1: "Sistema 1",
  s2: "Sistema 2",
  s3: "Metodología Transversal (S3)",
};

// Hallazgos del Almacén de Viabilidad agrupados por categoría. Mientras no se
// marca «Resuelto», el hallazgo sale en amarillo como pendiente.
export function AlmacenLista({
  sistema,
  corrida,
  compacto,
  silencioso,
}: {
  sistema?: string;
  corrida?: string | null;
  compacto?: boolean;
  /** Si la persona no tiene acceso al Almacén, no se muestra nada. */
  silencioso?: boolean;
}) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filtroSistema, setFiltroSistema] = useState(sistema ?? "");
  const [verResueltos, setVerResueltos] = useState(true);
  const [nuevaCat, setNuevaCat] = useState("");
  const [sinAcceso, setSinAcceso] = useState(false);
  const [form, setForm] = useState<null | { sistema: string; titulo: string; descripcion: string; fuente: string; categoria_id: string; asignado_a: string; fecha_compromiso: string }>(null);
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const q = new URLSearchParams();
    if (sistema) q.set("sistema", sistema);
    if (corrida) q.set("corrida", corrida);
    const r = await fetch(`/api/almacen?${q}`);
    const d = await r.json().catch(() => null);
    if (!r.ok) {
      if (r.status === 403) setSinAcceso(true);
      setError(d?.error || "No se pudo leer el Almacén.");
      return;
    }
    setDatos(d);
  }, [sistema, corrida]);

  useEffect(() => {
    const t = setTimeout(() => void cargar(), 0);
    return () => clearTimeout(t);
  }, [cargar]);

  const cambiar = async (id: string, cambios: Record<string, unknown>) => {
    setError(null);
    const r = await fetch(`/api/almacen/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cambios),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(d.error || "No se pudo guardar.");
      return;
    }
    setDatos((x) => (x ? { ...x, hallazgos: x.hallazgos.map((h) => (h.id === id ? d.hallazgo : h)) } : x));
  };

  const crearCategoria = async () => {
    const nombre = nuevaCat.trim();
    if (!nombre) return;
    const r = await fetch("/api/almacen/categorias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(d.error || "No se pudo crear la categoría.");
      return;
    }
    setNuevaCat("");
    setDatos((x) => (x ? { ...x, categorias: [...x.categorias, d.categoria] } : x));
  };

  const agregar = async () => {
    if (!form) return;
    setGuardando(true);
    setError(null);
    const r = await fetch("/api/almacen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        corrida_ref: corrida ?? null,
        categoria_id: form.categoria_id || null,
        asignado_a: form.asignado_a || null,
        fecha_compromiso: form.fecha_compromiso || null,
      }),
    });
    const d = await r.json().catch(() => ({}));
    setGuardando(false);
    if (!r.ok) {
      setError(d.error || "No se pudo guardar.");
      return;
    }
    setForm(null);
    setDatos((x) => (x ? { ...x, hallazgos: [d.hallazgo, ...x.hallazgos] } : x));
  };

  if (sinAcceso && silencioso) return null;
  if (error && !datos) return <p className="text-sm text-rojo">{error}</p>;
  if (!datos) return <p className="text-sm text-foreground-muted">Cargando el almacén…</p>;
  if (datos.sinTabla) {
    return <p className="text-sm text-foreground-muted">El Almacén se activa al correr el SQL 12 en Supabase.</p>;
  }

  const visibles = datos.hallazgos.filter(
    (h) => (!filtroSistema || h.sistema === filtroSistema) && (verResueltos || !h.resuelto),
  );
  const grupos = [...datos.categorias, { id: "", nombre: "Sin categoría" }]
    .map((c) => ({ c, items: visibles.filter((h) => (h.categoria_id ?? "") === c.id) }))
    .filter((g) => g.items.length);
  const pendientes = datos.hallazgos.filter((h) => !h.resuelto).length;

  return (
    <div className="flex flex-col gap-4">
      {!compacto && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-foreground-muted">
            {datos.hallazgos.length} hallazgos · {pendientes} pendientes
          </span>
          <select
            value={filtroSistema}
            onChange={(e) => setFiltroSistema(e.target.value)}
            className="rounded-[10px] border border-border px-3 py-1.5 text-sm"
            aria-label="Filtrar por sistema"
          >
            <option value="">Todos los sistemas</option>
            {Object.entries(NOMBRE_SISTEMA).map(([id, n]) => (
              <option key={id} value={id}>
                {n}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-sm text-foreground">
            <input type="checkbox" checked={verResueltos} onChange={(e) => setVerResueltos(e.target.checked)} />
            Ver resueltos
          </label>
          {datos.nucleo && (
            <span className="flex items-center gap-2">
              <input
                value={nuevaCat}
                onChange={(e) => setNuevaCat(e.target.value)}
                placeholder="Nueva categoría"
                className="rounded-[10px] border border-border px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                disabled={!nuevaCat.trim()}
                onClick={() => void crearCategoria()}
                className="rounded-[10px] border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-40"
              >
                Crear
              </button>
            </span>
          )}
        </div>
      )}
      {datos.nucleo && !form && (
        <button
          type="button"
          className="self-start rounded-[10px] bg-foreground px-3.5 py-2 text-sm font-medium text-background"
          onClick={() =>
            setForm({ sistema: sistema ?? "s1", titulo: "", descripcion: "", fuente: "", categoria_id: "", asignado_a: "", fecha_compromiso: "" })
          }
        >
          Agregar hallazgo
        </button>
      )}
      {form && (
        <div className="rounded-[10px] border border-border p-3 flex flex-col gap-2 text-sm">
          <p className="font-medium text-foreground">Nuevo hallazgo para el Almacén</p>
          {!sistema && (
            <select
              value={form.sistema}
              onChange={(e) => setForm({ ...form, sistema: e.target.value })}
              className="rounded-[10px] border border-border px-3 py-2"
              aria-label="Sistema"
            >
              {Object.entries(NOMBRE_SISTEMA).map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          )}
          <input
            value={form.titulo}
            onChange={(e) => setForm({ ...form, titulo: e.target.value })}
            placeholder="Hallazgo (frase corta)"
            className="rounded-[10px] border border-border px-3 py-2"
          />
          <textarea
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            placeholder="Descripción o comentarios (opcional)"
            className="min-h-[60px] rounded-[10px] border border-border p-3"
          />
          <input
            value={form.fuente}
            onChange={(e) => setForm({ ...form, fuente: e.target.value })}
            placeholder="Fuente (opcional)"
            className="rounded-[10px] border border-border px-3 py-2"
          />
          <div className="flex flex-wrap gap-2">
            <select
              value={form.categoria_id}
              onChange={(e) => setForm({ ...form, categoria_id: e.target.value })}
              className="rounded-[10px] border border-border px-3 py-2"
              aria-label="Categoría"
            >
              <option value="">Categoría</option>
              {datos.categorias.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nombre}
                </option>
              ))}
            </select>
            <select
              value={form.asignado_a}
              onChange={(e) => setForm({ ...form, asignado_a: e.target.value })}
              className="rounded-[10px] border border-border px-3 py-2"
              aria-label="Asignar a"
            >
              <option value="">Asignar a (opcional)</option>
              {datos.personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={form.fecha_compromiso}
              onChange={(e) => setForm({ ...form, fecha_compromiso: e.target.value })}
              className="rounded-[10px] border border-border px-3 py-2"
              aria-label="Fecha (opcional)"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" className="rounded-[10px] border border-border px-3.5 py-2 font-medium" onClick={() => setForm(null)}>
              Cancelar
            </button>
            <button
              type="button"
              disabled={!form.titulo.trim() || guardando}
              onClick={() => void agregar()}
              className="rounded-[10px] bg-foreground px-3.5 py-2 font-medium text-background disabled:opacity-40"
            >
              {guardando ? "Guardando…" : "Guardar hallazgo"}
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rojo">{error}</p>}
      {!grupos.length && <p className="text-sm text-foreground-muted">Todavía no hay hallazgos aquí.</p>}
      {grupos.map(({ c, items }) => (
        <section key={c.id || "sin"} className="flex flex-col gap-2">
          <p className="text-sm font-semibold text-foreground">
            {c.nombre} <span className="font-normal text-foreground-muted">({items.length})</span>
          </p>
          {items.map((h) => {
            const puedeResolver = datos.resuelveTodo || h.asignado_a === datos.yo;
            return (
              <div
                key={h.id}
                className="rounded-[10px] border border-border p-3 flex flex-col gap-2"
                style={h.resuelto ? undefined : { background: "var(--amarillo-bg, #fff8e1)" }}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{h.titulo}</p>
                    {h.descripcion && <p className="text-sm text-foreground-muted">{h.descripcion}</p>}
                    <p className="text-xs text-foreground-muted">
                      {NOMBRE_SISTEMA[h.sistema] ?? h.sistema} · {h.origen}
                      {h.fuente ? ` · Fuente: ${h.fuente}` : ""} ·{" "}
                      {new Date(h.created_at).toLocaleDateString("es-MX", { dateStyle: "medium" })}
                    </p>
                  </div>
                  <label className="flex items-center gap-1.5 text-sm font-medium" style={{ color: h.resuelto ? "var(--verde)" : "#8a6d00" }}>
                    <input
                      type="checkbox"
                      checked={h.resuelto}
                      disabled={!puedeResolver}
                      title={puedeResolver ? undefined : "Lo marcan Any, Mónica o la persona asignada"}
                      onChange={(e) => void cambiar(h.id, { resuelto: e.target.checked })}
                    />
                    {h.resuelto ? "Resuelto" : "Pendiente"}
                  </label>
                </div>
                {datos.nucleo && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={h.categoria_id ?? ""}
                      onChange={(e) => void cambiar(h.id, { categoria_id: e.target.value || null })}
                      className="rounded-[8px] border border-border px-2 py-1"
                      aria-label="Categoría"
                    >
                      <option value="">Sin categoría</option>
                      {datos.categorias.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nombre}
                        </option>
                      ))}
                    </select>
                    <span className="text-foreground-muted">Asignar a</span>
                    <select
                      value={h.asignado_a ?? ""}
                      onChange={(e) => void cambiar(h.id, { asignado_a: e.target.value || null })}
                      className="rounded-[8px] border border-border px-2 py-1"
                      aria-label="Asignar a"
                    >
                      <option value="">Sin asignar</option>
                      {datos.personas.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={h.fecha_compromiso ?? ""}
                      onChange={(e) => void cambiar(h.id, { fecha_compromiso: e.target.value || null })}
                      className="rounded-[8px] border border-border px-2 py-1"
                      aria-label="Fecha (opcional)"
                    />
                  </div>
                )}
                {!datos.nucleo && h.fecha_compromiso && <p className="text-xs text-foreground-muted">Fecha: {h.fecha_compromiso}</p>}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

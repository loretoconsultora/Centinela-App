"use client";

import { useState } from "react";
import { TIPO_INSUMO_LABEL, type CorridaDetalle, type TipoInsumo } from "@/lib/consenso/tipos";

const campo = "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

const CAMPOS: { tipo: TipoInsumo; obligatorio: boolean; ayuda: string }[] = [
  { tipo: "debate", obligatorio: true, ayuda: "La tabla donde el equipo aporta. Es la base de todo el proceso." },
  { tipo: "planeacion_macro", obligatorio: false, ayuda: "Opcional: permite verificar los tópicos contra la planeación (paso 1B)." },
  { tipo: "ejes_transversales", obligatorio: false, ayuda: "Opcional: se usa junto con la planeación macro en el paso 1B." },
];

function Campo({
  corridaId,
  tipo,
  obligatorio,
  ayuda,
  actual,
  puedeCoordinar,
  onCambio,
}: {
  corridaId: string;
  tipo: TipoInsumo;
  obligatorio: boolean;
  ayuda: string;
  actual: CorridaDetalle["insumos"][number] | undefined;
  puedeCoordinar: boolean;
  onCambio: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [link, setLink] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subir() {
    setError(null);
    setEnviando(true);
    try {
      const form = new FormData();
      form.set("tipo", tipo);
      if (archivo) form.set("archivo", archivo);
      else form.set("link", link.trim());
      const res = await fetch(`/api/consenso/corridas/${corridaId}/insumos`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || "No se pudo cargar el documento.");
      setLink("");
      setArchivo(null);
      setAbierto(false);
      onCambio();
    } catch {
      setError("Error de conexión.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rounded-[10px] border border-border p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-medium text-foreground">
            {TIPO_INSUMO_LABEL[tipo]} {obligatorio && <span className="text-rojo">*</span>}
          </p>
          <p className="text-xs text-foreground-muted">{ayuda}</p>
        </div>
        {actual ? (
          <span className="text-xs text-verde">Cargado</span>
        ) : (
          <span className={`text-xs ${obligatorio ? "text-rojo" : "text-foreground-muted"}`}>
            {obligatorio ? "Falta cargarlo" : "No cargado"}
          </span>
        )}
      </div>
      {actual && (
        <p className="text-xs text-foreground-muted break-all">
          {actual.nombre} · {actual.caracteres.toLocaleString("es-MX")} caracteres
        </p>
      )}
      {actual?.advertencia && <p className="text-xs text-[#8a6d00]">{actual.advertencia}</p>}
      {puedeCoordinar && !abierto && (
        <button
          onClick={() => setAbierto(true)}
          className="self-start text-xs text-foreground underline underline-offset-2"
        >
          {actual ? "Reemplazar" : "Cargar"}
        </button>
      )}
      {abierto && (
        <div className="flex flex-col gap-2">
          <input
            className={campo}
            value={link}
            onChange={(e) => {
              setLink(e.target.value);
              setArchivo(null);
            }}
            placeholder="Link de Google Doc o de Drive"
          />
          <p className="text-xs text-foreground-muted">o sube un archivo (hasta 4 MB):</p>
          <input
            type="file"
            accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md"
            onChange={(e) => {
              setArchivo(e.target.files?.[0] ?? null);
              setLink("");
            }}
            className="text-sm"
          />
          {error && <p className="text-xs text-rojo">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={subir}
              disabled={enviando || (!archivo && link.trim().length < 10)}
              className="rounded-[10px] bg-foreground px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
            >
              {enviando ? "Leyendo el documento…" : "Guardar"}
            </button>
            <button onClick={() => setAbierto(false)} className="text-xs text-foreground-muted">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function InsumosPanel({ detalle, onCambio }: { detalle: CorridaDetalle; onCambio: () => void }) {
  return (
    <section className="grid gap-3 lg:grid-cols-3">
      {CAMPOS.map((c) => (
        <Campo
          key={c.tipo}
          corridaId={detalle.corrida.id}
          tipo={c.tipo}
          obligatorio={c.obligatorio}
          ayuda={c.ayuda}
          actual={detalle.insumos.find((i) => i.tipo === c.tipo)}
          puedeCoordinar={detalle.puedeCoordinar}
          onCambio={onCambio}
        />
      ))}
    </section>
  );
}

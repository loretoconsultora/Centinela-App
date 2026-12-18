"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ContextoPendiente, formDeEntrada, type BorradorEntrada } from "@/app/consenso-dialogo/ContextoPanel";
import { SelectorRevisores } from "@/app/consenso-dialogo/SelectorRevisores";
import { TIPOLOGIAS, type Dimension, type Tipologia } from "@/lib/consenso/tipos";

type Modo = "link" | "archivo" | "texto";
const LIMITE_ARCHIVO = 4 * 1024 * 1024;
const OTRA = "__otra";

const campo =
  "w-full rounded-[10px] border border-border bg-background px-3 py-2 text-sm text-foreground";

// Formulario de «Nueva corrida». Antes de poder correr nada hay que dar el
// título, la dimensión, la persona responsable (que firma) y el documento de
// debate (link de Drive, archivo o texto).
export function NuevaCorrida({ onCancelar }: { onCancelar: () => void }) {
  const router = useRouter();
  const [dimensiones, setDimensiones] = useState<Dimension[]>([]);
  const [responsables, setResponsables] = useState<{ id: string; nombre: string }[]>([]);
  const [personasConAcceso, setPersonasConAcceso] = useState<{ id: string; nombre: string }[]>([]);
  const [revisores, setRevisores] = useState<string[]>([]);
  const [tipologia, setTipologia] = useState<Tipologia>("A");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const [titulo, setTitulo] = useState("");
  const [dimensionId, setDimensionId] = useState("");
  const [dimensionOtra, setDimensionOtra] = useState("");
  const [responsableId, setResponsableId] = useState("");
  const [responsableOtro, setResponsableOtro] = useState("");
  const [tema, setTema] = useState("");
  const [pregunta, setPregunta] = useState("");
  const [profesionales, setProfesionales] = useState("");
  const [entradas, setEntradas] = useState<Record<"decision_previa" | "info_complementaria", BorradorEntrada[]>>({
    decision_previa: [],
    info_complementaria: [],
  });
  const [modo, setModo] = useState<Modo>("link");
  const [link, setLink] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    fetch("/api/consenso/dimensiones")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) return setError(data.error || "No se pudo cargar el formulario.");
        setDimensiones(data.dimensiones);
        setResponsables(data.responsables);
        setPersonasConAcceso(data.profesionales ?? []);
        if (data.responsables.some((r: { id: string }) => r.id === data.yo)) setResponsableId(data.yo);
      })
      .catch(() => setError("Error de conexión."));
  }, []);

  function elegirDimension(id: string) {
    setDimensionId(id);
    const d = dimensiones.find((x) => x.id === id);
    setPregunta(d?.pregunta_detonadora ?? "");
  }

  const hayDebate =
    (modo === "link" && link.trim().length > 10) ||
    (modo === "archivo" && !!archivo) ||
    (modo === "texto" && texto.trim().length > 20);
  const dimensionLista = dimensionId === OTRA ? dimensionOtra.trim().length > 2 : !!dimensionId;
  const responsableListo = responsableId === OTRA ? responsableOtro.trim().length > 2 : !!responsableId;
  const puedeCrear = titulo.trim() && dimensionLista && responsableListo && hayDebate && !enviando;

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const res = await fetch("/api/consenso/corridas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo,
          tipologia,
          revisores,
          dimension_id: dimensionId === OTRA ? "" : dimensionId,
          dimension_otra: dimensionId === OTRA ? dimensionOtra : "",
          responsable_id: responsableId === OTRA ? "" : responsableId,
          responsable_otro: responsableId === OTRA ? responsableOtro : "",
          tema,
          pregunta_detonadora: pregunta,
          profesionales,
        }),
      });
      const data = await res.json();
      if (!res.ok) return setError(data.error || "No se pudo crear la corrida.");

      const form = new FormData();
      form.set("tipo", "debate");
      if (modo === "link") form.set("link", link.trim());
      if (modo === "archivo" && archivo) form.set("archivo", archivo);
      if (modo === "texto") form.set("texto", texto);
      const up = await fetch(`/api/consenso/corridas/${data.id}/insumos`, { method: "POST", body: form });
      if (!up.ok) {
        const d = await up.json().catch(() => null);
        // La corrida ya existe: se abre para reintentar la carga del documento.
        const motivo = d?.error || `El servidor no alcanzó a leer el documento (código ${up.status}).`;
        router.push(`/consenso-dialogo/${data.id}?aviso=${encodeURIComponent(motivo)}`);
        return;
      }
      // Las decisiones tomadas y la información complementaria se guardan ya con la corrida creada.
      const fallos: string[] = [];
      for (const tipo of ["decision_previa", "info_complementaria"] as const) {
        for (const e of entradas[tipo]) {
          const r = await fetch(`/api/consenso/corridas/${data.id}/insumos`, { method: "POST", body: formDeEntrada(tipo, e) });
          if (!r.ok) {
            const d = await r.json().catch(() => null);
            fallos.push(`«${e.nombre.trim() || e.archivo?.name || "entrada"}»: ${d?.error || `código ${r.status}`}`);
          }
        }
      }
      if (fallos.length) {
        const aviso = `La corrida se creó, pero no se pudo guardar parte del contexto (${fallos.join("; ")}). Vuelve a cargarlo en la pestaña del papel de trabajo.`;
        router.push(`/consenso-dialogo/${data.id}?aviso=${encodeURIComponent(aviso)}`);
        return;
      }
      router.push(`/consenso-dialogo/${data.id}`);
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={crear} className="card card-lg p-6 sm:p-8 flex flex-col gap-5 max-w-3xl">
      <h2 className="text-lg font-semibold tracking-tight text-foreground">Nueva corrida</h2>

      <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
        Título de lo que se está trabajando *
        <input
          className={campo}
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Ej.: Dimensión conceptual · Debate de inclusión, parte 1"
          maxLength={200}
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-foreground">Tipología de la corrida *</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {TIPOLOGIAS.map((t) => (
            <label
              key={t.id}
              className={`flex flex-col gap-0.5 rounded-[10px] border p-3 text-sm ${
                tipologia === t.id ? "border-foreground bg-surface" : "border-border"
              } ${t.disponible ? "cursor-pointer" : "opacity-50"}`}
            >
              <span className="flex items-center gap-2 font-medium text-foreground">
                <input
                  type="radio"
                  name="tipologia"
                  checked={tipologia === t.id}
                  disabled={!t.disponible}
                  onChange={() => setTipologia(t.id)}
                />
                {t.nombre}
              </span>
              <span className="text-xs text-foreground-muted">{t.detalle}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
          Dimensión *
          <select className={campo} value={dimensionId} onChange={(e) => elegirDimension(e.target.value)}>
            <option value="">Elige…</option>
            {dimensiones.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))}
            <option value={OTRA}>Otra (escribirla)…</option>
          </select>
          {dimensionId === OTRA && (
            <input
              className={campo}
              value={dimensionOtra}
              onChange={(e) => setDimensionOtra(e.target.value)}
              placeholder="Nombre de la dimensión"
              maxLength={200}
              autoFocus
            />
          )}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
          Responsable (firma el documento final) *
          <select className={campo} value={responsableId} onChange={(e) => setResponsableId(e.target.value)}>
            <option value="">Elige…</option>
            {responsables.map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
            <option value={OTRA}>Otra persona (escribir nombre)…</option>
          </select>
          {responsableId === OTRA && (
            <input
              className={campo}
              value={responsableOtro}
              onChange={(e) => setResponsableOtro(e.target.value)}
              placeholder="Nombre completo de quien firma"
              maxLength={120}
              autoFocus
            />
          )}
        </label>
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-foreground">
          Documento de debate (la tabla donde el equipo aporta) *
        </legend>
        <div className="flex gap-1 rounded-full bg-surface border border-border p-1 self-start">
          {(
            [
              ["link", "Link de Drive (recomendado)"],
              ["archivo", "Subir archivo"],
              ["texto", "Pegar texto"],
            ] as [Modo, string][]
          ).map(([m, etiqueta]) => (
            <button
              type="button"
              key={m}
              onClick={() => setModo(m)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${
                modo === m ? "bg-foreground text-white" : "text-foreground-muted hover:text-foreground"
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
        {modo === "link" && (
          <>
            <input
              className={campo}
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://docs.google.com/document/d/…"
            />
            <p className="text-xs text-foreground-muted">
              El documento debe estar compartido como «cualquier persona con el link puede ver».
            </p>
          </>
        )}
        {modo === "archivo" && (
          <>
            <input
              type="file"
              accept=".pdf,.docx,.xlsx,.xls,.csv,.txt,.md"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && f.size > LIMITE_ARCHIVO) {
                  setArchivo(null);
                  setError("El archivo pesa más de 4 MB. Usa el link de Drive o pega el texto.");
                } else {
                  setError(null);
                  setArchivo(f);
                }
              }}
              className="text-sm"
            />
            <p className="text-xs text-foreground-muted">PDF, Word (.docx), Excel o CSV, hasta 4 MB.</p>
          </>
        )}
        {modo === "texto" && (
          <textarea
            className={`${campo} min-h-40`}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Pega aquí el contenido de la tabla de debate"
          />
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-foreground">
          ¿Quiénes pueden comentar el borrador? (paso 10)
        </legend>
        <p className="text-xs text-foreground-muted">
          Cuando apruebes el borrador (paso 9), a estas personas les llega un aviso en la campanita. Puedes
          cambiar la lista después.
        </p>
        <SelectorRevisores personas={personasConAcceso} elegidas={revisores} onCambio={setRevisores} />
      </fieldset>

      <details open className="rounded-[10px] border border-border p-4">
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          Contexto de la corrida (opcional, mejora los resultados y alimenta el papel de trabajo)
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Tema del debate
            <input className={campo} value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej.: inclusión en el aula" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Pregunta detonadora
            <textarea className={`${campo} min-h-16`} value={pregunta} onChange={(e) => setPregunta(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-foreground">
            Profesionales que participaron
            <input className={campo} value={profesionales} onChange={(e) => setProfesionales(e.target.value)} />
          </label>
          <ContextoPendiente entradas={entradas} onCambio={setEntradas} />
        </div>
      </details>

      {error && <p className="text-sm text-rojo">{error}</p>}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={!puedeCrear}
          className="rounded-[10px] bg-foreground px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {enviando ? "Creando y leyendo el documento…" : "Crear corrida"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-[10px] border border-border px-4 py-2 text-sm text-foreground-muted hover:text-foreground"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

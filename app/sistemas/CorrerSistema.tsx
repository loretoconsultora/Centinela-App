"use client";

import { useEffect, useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { PASOS_SISTEMA } from "@/lib/sistemas-pasos";
import { BASE_SISTEMA, EVENTO_CORRIDA, claveCorrida } from "@/lib/sistemas-documentos";

interface Insumo {
  nombre: string;
  texto: string;
  /** id del documento acordado, si vino solo desde el Drive. */
  acordado?: string;
  fecha?: string;
  responsable?: string;
  porque?: string;
  comentarios?: string;
}
interface Resultado {
  texto: string;
  aprobado: boolean;
  fecha?: string;
}
interface Registro {
  paso: string;
  titulo: string;
  fecha: string;
  texto: string;
  aprobado?: boolean;
}
interface Estado {
  insumos: Insumo[];
  resultados: Record<string, Resultado>;
  notas: string;
  /** Cada vez que se corrió un paso, con su resultado, en orden. */
  historial?: Registro[];
  /** Pantalla abierta (1 a 4) en los sistemas con documentos acordados. */
  pantalla?: number;
}

const VACIO: Estado = { insumos: [], resultados: {}, notas: "", historial: [] };

const ahora = () =>
  new Date().toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });

// Corre S1 o S2 de punta a punta: documentos, pasos con IA en orden, aprobación
// humana de cada paso y descarga del resultado. El avance se guarda en este navegador.
export function CorrerSistema({
  sistemaId,
  nombre,
  descripcion,
  salida,
  detalle,
}: {
  sistemaId: string;
  nombre?: string;
  descripcion?: string;
  salida?: string;
  detalle?: React.ReactNode;
}) {
  const pasos = PASOS_SISTEMA[sistemaId] ?? [];
  const base = BASE_SISTEMA[sistemaId];
  const clave = claveCorrida(sistemaId);
  const [estado, setEstado] = useState<Estado>(() => {
    if (typeof window === "undefined") return VACIO;
    try {
      const g = localStorage.getItem(clave);
      return g ? (JSON.parse(g) as Estado) : VACIO;
    } catch {
      return VACIO;
    }
  });
  const [corriendo, setCorriendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [pegado, setPegado] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const [modal, setModal] = useState(false);
  const [tituloNuevo, setTituloNuevo] = useState("");
  const [porqueNuevo, setPorqueNuevo] = useState("");
  const [comentariosNuevo, setComentariosNuevo] = useState("");
  const [archivoNuevo, setArchivoNuevo] = useState<File | null>(null);
  const [fecha, setFecha] = useState("");
  const [responsable, setResponsable] = useState("");
  const [fallidos, setFallidos] = useState<Record<string, string>>({});
  const [cargandoBase, setCargandoBase] = useState<Record<string, boolean>>({});

  useEffect(() => {
    localStorage.setItem(clave, JSON.stringify(estado));
    window.dispatchEvent(new Event(EVENTO_CORRIDA));
  }, [clave, estado]);

  // Trae desde el Drive los documentos acordados que todavía no están cargados.
  const cargarBase = async (soloId?: string) => {
    if (!base) return;
    const faltan = base.documentos.filter(
      (d) => (!soloId || d.id === soloId) && !estado.insumos.some((i) => i.acordado === d.id),
    );
    for (const d of faltan) {
      setCargandoBase((c) => ({ ...c, [d.id]: true }));
      try {
        const form = new FormData();
        form.append("link", d.enlace);
        const res = await fetch("/api/sistemas/extraer", { method: "POST", body: form });
        const j = await res.json().catch(() => ({ error: `El servidor no respondió (código ${res.status}).` }));
        if (!res.ok) throw new Error(j.error || "No se pudo leer desde el Drive.");
        setEstado((e) =>
          e.insumos.some((i) => i.acordado === d.id)
            ? e
            : { ...e, insumos: [...e.insumos, { nombre: d.titulo, texto: j.texto, acordado: d.id }] },
        );
        setFallidos((f) => {
          const { [d.id]: _quitado, ...resto } = f;
          void _quitado;
          return resto;
        });
      } catch (err) {
        setFallidos((f) => ({ ...f, [d.id]: err instanceof Error ? err.message : "No se pudo leer desde el Drive." }));
      } finally {
        setCargandoBase((c) => ({ ...c, [d.id]: false }));
      }
    }
  };

  useEffect(() => {
    const t = setTimeout(() => void cargarBase(), 0);
    return () => clearTimeout(t);
    // Solo al abrir el sistema.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desde la guía lateral, «Ir al paso» abre la pantalla de la corrida.
  useEffect(() => {
    if (!base) return;
    const alCambiar = () => {
      const h = window.location.hash;
      if (!h.startsWith("#paso-")) return;
      setEstado((e) => ({ ...e, pantalla: 3 }));
      setTimeout(() => document.getElementById(h.slice(1))?.scrollIntoView({ behavior: "smooth" }), 50);
    };
    window.addEventListener("hashchange", alCambiar);
    return () => window.removeEventListener("hashchange", alCambiar);
  }, [base]);

  const agregar = async (form: FormData): Promise<boolean> => {
    setSubiendo(true);
    setError(null);
    try {
      const res = await fetch("/api/sistemas/extraer", { method: "POST", body: form });
      const d = await res.json().catch(() => ({ error: `El servidor no respondió (código ${res.status}).` }));
      if (!res.ok) throw new Error(d.error || "No se pudo leer el documento.");
      const extra = base
        ? {
            fecha: fecha || undefined,
            responsable: responsable.trim() || undefined,
            porque: porqueNuevo.trim() || undefined,
            comentarios: comentariosNuevo.trim() || undefined,
          }
        : {};
      const nombre = base && tituloNuevo.trim() ? tituloNuevo.trim() : d.nombre;
      setEstado((e) => ({ ...e, insumos: [...e.insumos, { nombre, texto: d.texto, ...extra }] }));
      if (base) {
        setFecha("");
        setResponsable("");
        setTituloNuevo("");
        setPorqueNuevo("");
        setComentariosNuevo("");
        setArchivoNuevo(null);
        setLink("");
        setModal(false);
      }
      if (d.advertencia) setError(d.advertencia);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el documento.");
      return false;
    } finally {
      setSubiendo(false);
    }
  };

  const correr = async (id: string) => {
    const i = pasos.findIndex((p) => p.id === id);
    const previos = pasos
      .slice(0, i)
      .filter((p) => estado.resultados[p.id]?.aprobado)
      .map((p) => ({ id: p.id, titulo: p.titulo, texto: estado.resultados[p.id].texto }));
    if (base?.pasoDefinido) {
      previos.unshift({ id: base.pasoDefinido.id, titulo: base.pasoDefinido.titulo, texto: base.pasoDefinido.texto });
    }
    setCorriendo(id);
    setError(null);
    setEstado((e) => ({ ...e, resultados: { ...e.resultados, [id]: { texto: "", aprobado: false } } }));
    try {
      const res = await fetch("/api/sistemas/correr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sistema: sistemaId,
          paso: id,
          insumos: estado.insumos.map((d) => ({
            nombre: [
              d.nombre,
              d.fecha && `nuevo insumo del ${d.fecha}`,
              d.responsable && `responsable ${d.responsable}`,
              d.porque && `se incluye porque: ${d.porque}`,
              d.comentarios && `comentarios: ${d.comentarios}`,
            ]
              .filter(Boolean)
              .join(" · "),
            texto: d.texto,
          })),
          previos,
          notas: base?.pasosFijos[id] ? "" : estado.notas,
        }),
      });
      if (!res.ok || !res.body) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "No se pudo correr el paso.");
      }
      const lector = res.body.getReader();
      const dec = new TextDecoder();
      let acumulado = "";
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        acumulado += dec.decode(value, { stream: true });
        const texto = acumulado;
        setEstado((e) => ({ ...e, resultados: { ...e.resultados, [id]: { texto, aprobado: false } } }));
      }
      const fechaCorrida = ahora();
      const final = acumulado;
      const titulo = pasos.find((p) => p.id === id)?.titulo ?? id;
      setEstado((e) => ({
        ...e,
        resultados: { ...e.resultados, [id]: { texto: final, aprobado: false, fecha: fechaCorrida } },
        historial: [...(e.historial ?? []), { paso: id, titulo, fecha: fechaCorrida, texto: final }],
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo correr el paso.");
    } finally {
      setCorriendo(null);
    }
  };

  const aprobar = (id: string) =>
    setEstado((e) => {
      const historial = [...(e.historial ?? [])];
      for (let k = historial.length - 1; k >= 0; k--) {
        if (historial[k].paso === id) {
          historial[k] = { ...historial[k], aprobado: true };
          break;
        }
      }
      return { ...e, historial, resultados: { ...e.resultados, [id]: { ...e.resultados[id], aprobado: true } } };
    });

  const descargar = () => {
    const definido = base?.pasoDefinido ? `# ${base.pasoDefinido.id} · ${base.pasoDefinido.titulo}\n\n${base.pasoDefinido.texto}\n\n` : "";
    const md = definido + pasos
      .filter((p) => estado.resultados[p.id]?.texto)
      .map((p) => `# ${p.id} · ${p.titulo}${estado.resultados[p.id].aprobado ? "" : " (sin aprobar)"}\n\n${estado.resultados[p.id].texto}`)
      .join("\n\n");
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `VTG-${sistemaId.toUpperCase()}-resultado.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const reiniciar = () => {
    if (base) {
      if (!confirm("¿Empezar una corrida nueva? Se conservan los documentos y los pasos fijos ya aprobados.")) return;
      setEstado((e) => ({
        insumos: e.insumos,
        notas: "",
        historial: e.historial,
        resultados: Object.fromEntries(
          Object.entries(e.resultados).filter(([id, r]) => base.pasosFijos[id] && r.aprobado),
        ),
      }));
      return;
    }
    if (confirm("¿Borrar los documentos y resultados de esta corrida en este navegador?")) setEstado(VACIO);
  };

  const pantalla = base ? (estado.pantalla ?? 1) : 0;
  const ver = (n: number) => !base || pantalla === n;
  const ultimo = pasos[pasos.length - 1];
  const resultadoListo = !!(ultimo && estado.resultados[ultimo.id]?.texto);
  const irA = (n: number) => {
    setEstado((e) => ({ ...e, pantalla: n }));
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const PANTALLAS = ["Inicio", "Documentos", "Corrida de pasos", "Resultado"];

  const boton = "rounded-[10px] border border-border px-3.5 py-2 text-sm font-medium text-foreground disabled:opacity-40";
  const primario = "rounded-[10px] bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-40";

  return (
    <section className="card card-lg p-5 sm:p-6 flex flex-col gap-4">
      {!base && <h2 className="text-base font-semibold tracking-tight text-foreground">Correr el sistema</h2>}

      {base && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Pantallas">
          {PANTALLAS.map((t, i) => {
            const n = i + 1;
            const bloqueada = n === 4 && !resultadoListo;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={pantalla === n}
                disabled={bloqueada}
                title={bloqueada ? "Se habilita al correr el paso 1.7" : undefined}
                onClick={() => irA(n)}
                className={`rounded-full border px-3 py-1 text-xs font-medium disabled:opacity-40 ${
                  pantalla === n ? "border-foreground bg-foreground text-background" : "border-border text-foreground"
                }`}
              >
                {n}. {t}
              </button>
            );
          })}
        </div>
      )}

      {base && pantalla === 1 && (
        <div className="flex flex-col gap-4">
          {nombre && <h1 className="text-2xl font-semibold tracking-tight text-foreground">{nombre}</h1>}
          {descripcion && <p className="text-sm text-foreground max-w-3xl">{descripcion}</p>}
          <div>
            <p className="text-sm font-medium text-foreground">Alcance del diagnóstico</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-foreground-muted">
              {base.alcance.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
          <button type="button" className={primario + " self-start"} onClick={() => irA(2)}>
            Iniciar
          </button>
          {detalle && (
            <details className="border-t border-border pt-3">
              <summary className="cursor-pointer text-sm text-foreground-muted">Decisiones, casos y lo que falta</summary>
              <div className="mt-3 flex flex-col gap-4">{detalle}</div>
            </details>
          )}
        </div>
      )}

      {base && pantalla === 2 && (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-sm font-medium text-foreground">1. Documentos acordados</p>
            <p className="text-xs text-foreground-muted">Se traen solos desde el Drive de VTG. No hay que adjuntarlos.</p>
            <ul className="mt-2 flex flex-col gap-2">
              {base.documentos.map((d) => {
                const cargado = estado.insumos.find((i) => i.acordado === d.id);
                return (
                  <li key={d.id} className="rounded-[10px] border border-border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a href={d.enlace} target="_blank" rel="noreferrer" className="font-medium text-foreground underline">
                        {d.titulo}
                      </a>
                      <span className={cargado ? "text-xs text-verde" : fallidos[d.id] ? "text-xs text-rojo" : "text-xs text-foreground-muted"}>
                        {cargado
                          ? `Cargado · ${cargado.texto.length.toLocaleString("es-MX")} caracteres`
                          : cargandoBase[d.id]
                            ? "Leyendo desde el Drive…"
                            : fallidos[d.id]
                              ? "No se pudo leer"
                              : "Pendiente"}
                      </span>
                    </div>
                    <p className="mt-1 text-foreground-muted">{d.porque}</p>
                    {!cargado && fallidos[d.id] && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <p className="text-xs text-rojo">{fallidos[d.id]}</p>
                        <button type="button" className="text-xs underline text-foreground" onClick={() => void cargarBase(d.id)}>
                          Reintentar
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {ver(2) && (
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-foreground">
          {base ? `Nuevos insumos de diagnóstico (${estado.insumos.filter((i) => !i.acordado).length})` : `1. Documentos (${estado.insumos.length})`}
        </p>
        <ul className="flex flex-col gap-1">
          {estado.insumos.map((d, i) => d.acordado ? null : (
            <li key={i} className="flex items-center justify-between gap-2 text-sm text-foreground">
              <span className="truncate">
                {d.nombre}{" "}
                <span className="text-foreground-muted">
                  {d.fecha && `· ${d.fecha} `}
                  {d.responsable && `· ${d.responsable} `}· {d.texto.length.toLocaleString("es-MX")} caracteres
                </span>
                {d.porque && <span className="block text-xs text-foreground-muted">{d.porque}</span>}
                {d.comentarios && <span className="block text-xs text-foreground-muted">Comentarios: {d.comentarios}</span>}
              </span>
              <button
                type="button"
                className="text-xs text-foreground-muted underline"
                onClick={() => setEstado((e) => ({ ...e, insumos: e.insumos.filter((_, j) => j !== i) }))}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
        {base ? (
          <button type="button" className={primario + " self-start"} onClick={() => setModal(true)}>
            Nuevo insumo
          </button>
        ) : (
          <>
        <div className="flex flex-wrap items-center gap-2">
          <label className={boton + " cursor-pointer" + (base && (!fecha || !responsable.trim()) ? " opacity-40 pointer-events-none" : "")}>
            {subiendo ? "Leyendo…" : base ? "Subir nuevo insumo" : "Subir archivo (PDF, Word, Excel)"}
            <input
              type="file"
              className="hidden"
              disabled={subiendo}
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (!f) return;
                const form = new FormData();
                form.append("archivo", f);
                void agregar(form);
                ev.target.value = "";
              }}
            />
          </label>
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Link de Google Doc compartido"
            className="min-w-[220px] flex-1 rounded-[10px] border border-border px-3 py-2 text-sm"
          />
          <button
            type="button"
            className={boton}
            disabled={!link.trim() || subiendo || (!!base && (!fecha || !responsable.trim()))}
            onClick={() => {
              const form = new FormData();
              form.append("link", link);
              void agregar(form);
              setLink("");
            }}
          >
            Agregar link
          </button>
        </div>
          </>
        )}
        {!base && (
        <>
        <textarea
          value={pegado}
          onChange={(e) => setPegado(e.target.value)}
          placeholder="O pega aquí el texto de un documento"
          className="min-h-[70px] rounded-[10px] border border-border p-3 text-sm"
        />
        <button
          type="button"
          className={boton + " self-start"}
          disabled={!pegado.trim()}
          onClick={() => {
            setEstado((e) => ({ ...e, insumos: [...e.insumos, { nombre: `Texto pegado ${e.insumos.length + 1}`, texto: pegado }] }));
            setPegado("");
          }}
        >
          Agregar texto
        </button>
        </>
        )}

        {!base && (
          <textarea
            value={estado.notas}
            onChange={(e) => setEstado((s) => ({ ...s, notas: e.target.value }))}
            placeholder="Notas o decisiones para esta corrida (opcional)"
            className="min-h-[50px] rounded-[10px] border border-border p-3 text-sm"
          />
        )}
        {base && (
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            <button type="button" className={boton} onClick={() => irA(1)}>
              Anterior
            </button>
            <button type="button" className={primario} onClick={() => irA(3)}>
              Continuar a la corrida
            </button>
          </div>
        )}
      </div>
      )}

      {ver(3) && (
      <div className="flex flex-col gap-3">
        <p className="text-sm font-medium text-foreground">{base ? "Corrida de pasos" : "2. Pasos"}</p>
        {base && (
          <details>
            <summary className="cursor-pointer text-xs text-foreground-muted">Comentarios o decisiones para esta corrida (opcional)</summary>
            <textarea
              value={estado.notas}
              onChange={(e) => setEstado((s) => ({ ...s, notas: e.target.value }))}
              placeholder="No cambian el paso de fichas."
              className="mt-2 w-full min-h-[50px] rounded-[10px] border border-border p-3 text-sm"
            />
          </details>
        )}
        {base?.pasoDefinido && (
          <div id={`paso-${base.pasoDefinido.id}`} className="scroll-mt-4 rounded-[10px] border border-border p-3 flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">
              ✔ {base.pasoDefinido.id} · {base.pasoDefinido.titulo}
              <span className="ml-2 text-xs font-normal text-foreground-muted">{base.pasoDefinido.estado}</span>
            </p>
            <p className="text-xs text-foreground-muted">
              {base.pasoDefinido.pregunta} Salida: {base.pasoDefinido.salida}. Ya está definido: no se corre, y los demás pasos lo usan.
            </p>
            <details>
              <summary className="cursor-pointer text-xs text-foreground-muted">Ver propósito y variables</summary>
              <div className="mt-2 overflow-x-auto">
                <Markdown texto={base.pasoDefinido.texto} />
              </div>
            </details>
          </div>
        )}
        {pasos.map((p, i) => {
          const r = estado.resultados[p.id];
          const anterior = i === 0 || !!estado.resultados[pasos[i - 1].id]?.aprobado;
          const fijo = base?.pasosFijos[p.id];
          return (
            <div key={p.id} id={`paso-${p.id}`} className="scroll-mt-4 rounded-[10px] border border-border p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-foreground">
                  {r?.aprobado ? "✔" : r?.texto ? "✋" : "○"} {p.id} · {p.titulo}
                  {fijo && <span className="ml-2 text-xs font-normal text-foreground-muted">Corrida de {fijo} · se corre una sola vez</span>}
                  {r?.fecha && <span className="ml-2 text-xs font-normal text-foreground-muted">Corrido el {r.fecha}</span>}
                </p>
                <div className="flex gap-2">
                  {!(fijo && r?.aprobado) && (
                  <button
                    type="button"
                    className={r?.texto ? boton : primario}
                    disabled={!!corriendo || !estado.insumos.length || !anterior}
                    onClick={() => void correr(p.id)}
                  >
                    {corriendo === p.id ? "Corriendo…" : r?.texto ? "Volver a correr" : "Correr"}
                  </button>
                  )}
                  {r?.texto && !r.aprobado && corriendo !== p.id && (
                    <button type="button" className={primario} onClick={() => aprobar(p.id)}>
                      Aprobar
                    </button>
                  )}
                </div>
              </div>
              {!anterior && <p className="text-xs text-foreground-muted">Se habilita al aprobar el paso anterior.</p>}
              {r?.texto && (
                <details open={!r.aprobado}>
                  <summary className="cursor-pointer text-xs text-foreground-muted">Ver resultado</summary>
                  <div className="mt-2 overflow-x-auto">
                    <Markdown texto={r.texto} />
                  </div>
                </details>
              )}
            </div>
          );
        })}
      </div>
      )}

      {ver(3) && (estado.historial ?? []).length > 0 && (
        <details className="flex flex-col gap-2 border-t border-border pt-3">
          <summary className="cursor-pointer text-sm font-medium text-foreground">
            {base ? "Ver pasos ya realizados (historial)" : "3. Historial de la corrida"}
          </summary>
          <p className="text-xs text-foreground-muted">Cada paso que se corrió, en orden, con el resultado que dio.</p>
          {(estado.historial ?? []).map((h, k) => (
            <details key={k} className="rounded-[10px] border border-border p-3">
              <summary className="cursor-pointer text-sm text-foreground">
                {h.paso} · {h.titulo} <span className="text-xs text-foreground-muted">· {h.fecha}{h.aprobado ? " · aprobado" : ""}</span>
              </summary>
              <div className="mt-2 overflow-x-auto">
                <Markdown texto={h.texto} />
              </div>
            </details>
          ))}
        </details>
      )}

      {base && pantalla === 3 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={boton} onClick={() => irA(2)}>
            Anterior
          </button>
          <button
            type="button"
            className={primario}
            disabled={!resultadoListo}
            title={resultadoListo ? undefined : "Se habilita al correr el paso 1.7"}
            onClick={() => irA(4)}
          >
            Ver resultado
          </button>
        </div>
      )}

      {base && pantalla === 4 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Resultado {nombre ? nombre.split("·")[0].trim() : ""}</h2>
          {salida && <p className="text-sm text-foreground-muted">{salida}</p>}
          {!resultadoListo ? (
            <p className="text-sm text-foreground-muted">Se habilita al correr el paso {ultimo?.id}.</p>
          ) : (
            [...pasos].reverse().filter((p) => ["1.7", "1.6", "1.4"].includes(p.id) && estado.resultados[p.id]?.texto).map((p) => (
              <details key={p.id} open={p.id === ultimo?.id} className="rounded-[10px] border border-border p-3">
                <summary className="cursor-pointer text-sm font-medium text-foreground">
                  {p.id === "1.7"
                    ? "Resumen de la situación y compuerta 2"
                    : p.id === "1.6"
                      ? "Nota por área, acción y preguntas detonadoras para el Sistema 3"
                      : "Tabla maestra y hallazgos para el almacén de viabilidad"}
                  <span className="ml-2 text-xs font-normal text-foreground-muted">
                    paso {p.id}
                    {estado.resultados[p.id]?.aprobado ? " · aprobado" : " · falta aprobar"}
                  </span>
                </summary>
                <div className="mt-2 overflow-x-auto">
                  <Markdown texto={estado.resultados[p.id].texto} />
                </div>
              </details>
            ))
          )}
          <button type="button" className={boton + " self-start"} onClick={() => irA(3)}>
            Volver a la corrida
          </button>
        </div>
      )}

      {error && <p className="text-sm text-rojo">{error}</p>}

      {(!base || pantalla >= 3) && (
      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <button type="button" className={boton} onClick={descargar} disabled={!Object.keys(estado.resultados).length}>
          Descargar resultado (.md)
        </button>
        <button type="button" className={boton} onClick={reiniciar}>
          Nueva corrida
        </button>
      </div>
      )}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !subiendo && setModal(false)}>
          <div className="card card-lg w-full max-w-lg bg-background p-5 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-foreground">Nuevo insumo de diagnóstico</h3>
            <input
              value={tituloNuevo}
              onChange={(e) => setTituloNuevo(e.target.value)}
              placeholder="Título del documento"
              className="rounded-[10px] border border-border px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="rounded-[10px] border border-border px-3 py-2 text-sm"
                aria-label="Fecha"
              />
              <input
                value={responsable}
                onChange={(e) => setResponsable(e.target.value)}
                placeholder="Responsable"
                className="min-w-[160px] flex-1 rounded-[10px] border border-border px-3 py-2 text-sm"
              />
            </div>
            <textarea
              value={porqueNuevo}
              onChange={(e) => setPorqueNuevo(e.target.value)}
              placeholder="Por qué se incluye"
              className="min-h-[60px] rounded-[10px] border border-border p-3 text-sm"
            />
            <textarea
              value={comentariosNuevo}
              onChange={(e) => setComentariosNuevo(e.target.value)}
              placeholder="Comentarios sobre este insumo (opcional)"
              className="min-h-[60px] rounded-[10px] border border-border p-3 text-sm"
            />
            <label className={boton + " cursor-pointer self-start"}>
              {archivoNuevo ? archivoNuevo.name : "Elegir archivo (PDF, Word, Excel)"}
              <input type="file" className="hidden" onChange={(ev) => setArchivoNuevo(ev.target.files?.[0] ?? null)} />
            </label>
            <input
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="O link de Drive o Google Doc compartido"
              className="rounded-[10px] border border-border px-3 py-2 text-sm"
            />
            <p className="text-xs text-foreground-muted">Fecha y responsable son obligatorios. Sube un archivo o pega un link.</p>
            <div className="flex justify-end gap-2">
              <button type="button" className={boton} disabled={subiendo} onClick={() => setModal(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className={primario}
                disabled={subiendo || !fecha || !responsable.trim() || (!archivoNuevo && !link.trim())}
                onClick={() => {
                  const form = new FormData();
                  if (archivoNuevo) form.append("archivo", archivoNuevo);
                  else form.append("link", link.trim());
                  void agregar(form);
                }}
              >
                {subiendo ? "Leyendo…" : "Agregar insumo"}
              </button>
            </div>
            {error && <p className="text-sm text-rojo">{error}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

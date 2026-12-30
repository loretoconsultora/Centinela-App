"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Markdown } from "@/app/components/Markdown";
import { PASOS_SISTEMA } from "@/lib/sistemas-pasos";
import { BASE_SISTEMA, EVENTO_CORRIDA, casosCodificables, claveCorrida } from "@/lib/sistemas-documentos";
import { RevisionesPaso, TusRevisiones, RevisorasConfig, type Revision } from "@/app/sistemas/Revisiones";
import { AlmacenCorrida } from "@/app/sistemas/AlmacenCorrida";

interface Insumo {
  nombre: string;
  texto: string;
  /** id del documento acordado, si vino solo desde el Drive. */
  acordado?: string;
  /** Si el documento es largo, en qué parte va (1, 2…) y cuántas son. */
  parte?: number;
  partes?: number;
  fecha?: string;
  responsable?: string;
  porque?: string;
  comentarios?: string;
}
interface Resultado {
  texto: string;
  aprobado: boolean;
  fecha?: string;
  /** Versión del paso (v2, v3… tras las revisiones). */
  version?: number;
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

/** JSON con las llaves ordenadas: la base de datos reordena las llaves del jsonb. */
function estable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(estable).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${estable(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Parte un documento largo en trozos de hasta 170 mil caracteres, cortando en un salto de párrafo. */
function partir(texto: string, max = 170_000): string[] {
  const trozos: string[] = [];
  let resto = texto;
  while (resto.length > max) {
    let corte = resto.lastIndexOf("\n\n", max);
    if (corte < max * 0.6) corte = resto.lastIndexOf("\n", max);
    if (corte < max * 0.6) corte = max;
    trozos.push(resto.slice(0, corte).trim());
    resto = resto.slice(corte);
  }
  if (resto.trim()) trozos.push(resto.trim());
  return trozos.length ? trozos : [""];
}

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
      if (!g) return VACIO;
      // Los documentos acordados se vuelven a traer completos del Drive al abrir.
      const e = JSON.parse(g) as Estado;
      return { ...e, insumos: (e.insumos ?? []).filter((i) => !i.acordado) };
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

  // Corrida compartida en la base de datos: la ve todo el equipo. Si el SQL 12
  // todavía no se corrió, la corrida sigue guardándose solo en este navegador.
  const [servidor, setServidor] = useState<"cargando" | "si" | "no">("cargando");
  const [corridaId, setCorridaId] = useState<string | null>(null);
  const [puedeAprobarSrv, setPuedeAprobarSrv] = useState(true);
  const [yo, setYo] = useState<string | null>(null);
  const [revisiones, setRevisiones] = useState<Revision[]>([]);
  const [versiones, setVersiones] = useState<Record<string, { version: number; texto: string; origen: string; created_at: string }[]>>({});
  const [aprobando, setAprobando] = useState<string | null>(null);
  const guardadoRef = useRef<string>("");
  const corridaRef = useRef<string | null>(null);
  const ocupadoRef = useRef(false);

  // Lo que se guarda: sin la pantalla y sin el texto de los documentos
  // acordados, que se vuelven a traer solos del Drive (así no pesa la corrida).
  const sinPantalla = (e: Estado) => {
    const { pantalla: _p, ...resto } = e;
    void _p;
    return { ...resto, insumos: resto.insumos.filter((i) => !i.acordado) };
  };

  const traerCorrida = useCallback(async (inicial: boolean) => {
    try {
      const r = await fetch(`/api/sistemas/corridas?sistema=${sistemaId}`);
      const d = await r.json();
      if (!r.ok || d.sinTabla) {
        if (inicial) setServidor("no");
        return;
      }
      setPuedeAprobarSrv(!!d.puedeAprobar);
      setYo(d.yo ?? null);
      setServidor("si");
      if (d.corrida) {
        corridaRef.current = d.corrida.id;
        setCorridaId(d.corrida.id);
        const remoto = estable(d.corrida.estado ?? {});
        // Mientras corre o se aprueba un paso no se pisa lo que hay en pantalla.
        if (remoto !== guardadoRef.current && !ocupadoRef.current) {
          guardadoRef.current = remoto;
          setEstado((e) => {
            const r = { ...VACIO, ...(d.corrida.estado as Estado) };
            const propios = (r.insumos ?? []).filter((i) => !i.acordado);
            return { ...r, insumos: [...e.insumos.filter((i) => i.acordado), ...propios], pantalla: e.pantalla };
          });
        }
      }
    } catch {
      if (inicial) setServidor("no");
    }
  }, [sistemaId]);

  const traerRevisiones = useCallback(async () => {
    const id = corridaRef.current;
    if (!id) return;
    try {
      const r = await fetch(`/api/sistemas/revisiones?corrida=${id}`);
      const d = await r.json();
      if (r.ok) {
        setRevisiones(d.revisiones ?? []);
        setVersiones(d.versiones ?? {});
      }
    } catch {
      /* sin conexión */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(async () => {
      await traerCorrida(true);
      await traerRevisiones();
    }, 0);
    const cada = setInterval(async () => {
      if (document.hidden) return;
      await traerCorrida(false);
      await traerRevisiones();
    }, 30000);
    return () => {
      clearTimeout(t);
      clearInterval(cada);
    };
  }, [traerCorrida, traerRevisiones]);

  const guardarServidor = useCallback(async (e: Estado) => {
    const cuerpo = sinPantalla(e);
    const texto = estable(cuerpo);
    if (texto === guardadoRef.current) return corridaRef.current;
    const r = await fetch("/api/sistemas/corridas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sistema: sistemaId, id: corridaRef.current, estado: cuerpo }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d.id) {
      guardadoRef.current = texto;
      corridaRef.current = d.id;
      setCorridaId(d.id);
      return d.id as string;
    }
    return null;
  }, [sistemaId]);

  useEffect(() => {
    ocupadoRef.current = !!corriendo || !!aprobando;
  }, [corriendo, aprobando]);

  useEffect(() => {
    try {
      localStorage.setItem(clave, JSON.stringify({ ...sinPantalla(estado), pantalla: estado.pantalla }));
    } catch {
      /* sin espacio en el navegador */
    }
    window.dispatchEvent(new Event(EVENTO_CORRIDA));
    if (servidor !== "si" || corriendo) return;
    const t = setTimeout(() => void guardarServidor(estado), 1500);
    return () => clearTimeout(t);
  }, [clave, estado, servidor, corriendo, guardarServidor]);

  // Al abrir un aviso de revisión, se abre la corrida.
  useEffect(() => {
    if (!base || typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("revision")) {
      const t = setTimeout(() => setEstado((e) => ({ ...e, pantalla: 3 })), 0);
      return () => clearTimeout(t);
    }
  }, [base]);

  // Trae desde el Drive los documentos acordados que todavía no están cargados.
  const cargarBase = async (soloId?: string) => {
    if (!base) return;
    const faltan = base.documentos.filter(
      (d) => !d.pendiente && !d.soloConsulta && (!soloId || d.id === soloId) && !estado.insumos.some((i) => i.acordado === d.id),
    );
    for (const d of faltan) {
      setCargandoBase((c) => ({ ...c, [d.id]: true }));
      try {
        let texto = "";
        if (d.deSistema) {
          // Resultado aprobado de otro sistema (por ejemplo, el diagnóstico de S1).
          const r = await fetch(`/api/sistemas/corridas?sistema=${d.deSistema.sistema}`);
          const j = await r.json().catch(() => ({}));
          const res = (j.corrida?.estado?.resultados ?? {}) as Record<string, Resultado>;
          const listos = d.deSistema.pasos.filter((p) => res[p]?.aprobado && res[p].texto);
          if (!listos.length) {
            throw new Error(`Todavía no hay pasos aprobados en ${d.deSistema.sistema.toUpperCase()} (${d.deSistema.pasos.join(" y ")}). Se suma solo en cuanto Mónica los apruebe.`);
          }
          texto = listos.map((p) => `## ${d.deSistema!.sistema.toUpperCase()}, paso ${p}\n\n${res[p].texto}`).join("\n\n");
        } else {
          const form = new FormData();
          form.append("link", d.enlace);
          form.append("completo", "1");
          const res = await fetch("/api/sistemas/extraer", { method: "POST", body: form });
          const j = await res.json().catch(() => ({ error: `El servidor no respondió (código ${res.status}).` }));
          if (!res.ok) throw new Error(j.error || "No se pudo leer desde el Drive.");
          texto = j.texto as string;
        }
        const trozos = partir(texto);
        setEstado((e) =>
          e.insumos.some((i) => i.acordado === d.id)
            ? e
            : {
                ...e,
                insumos: [
                  ...e.insumos,
                  ...trozos.map((t, k) => ({
                    nombre: trozos.length > 1 ? `${d.titulo} (parte ${k + 1} de ${trozos.length})` : d.titulo,
                    texto: t,
                    acordado: d.id,
                    ...(trozos.length > 1 ? { parte: k + 1, partes: trozos.length } : {}),
                  })),
                ],
              },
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

  const nombreInsumo = (d: Insumo) =>
    [
      d.nombre,
      d.fecha && `nuevo insumo del ${d.fecha}`,
      d.responsable && `responsable ${d.responsable}`,
      d.porque && `se incluye porque: ${d.porque}`,
      d.comentarios && `comentarios: ${d.comentarios}`,
    ]
      .filter(Boolean)
      .join(" · ");

  // Qué documentos lee cada paso (para gastar menos): todos, ninguno, solo el
  // inicio de cada uno (fichas) o una lista de documentos acordados.
  const insumosDelPaso = (id: string, caso?: string) => {
    const def = pasos.find((p) => p.id === id);
    const docs = def?.docs ?? "todos";
    if (docs === "ninguno") return [];
    const casoDe = (i: Insumo) => base?.documentos.find((d) => d.id === i.acordado)?.caso;
    let lista = estado.insumos;
    if (Array.isArray(docs)) lista = lista.filter((i) => !i.acordado || docs.includes(i.acordado));
    if (docs === "fichas") lista = lista.filter((i) => !i.parte || i.parte === 1);
    if (caso) {
      // Un caso se codifica solo si tiene documentos propios; los nuevos insumos se suman.
      if (!lista.some((i) => i.acordado && casoDe(i) === caso)) return [];
      lista = lista.filter((i) => !i.acordado || casoDe(i) === caso);
    }
    return lista.map((d) => ({
      nombre: [casoDe(d) && `caso ${casoDe(d)}`, nombreInsumo(d)].filter(Boolean).join(" · "),
      texto: docs === "fichas" ? d.texto.slice(0, 15000) : d.texto,
    }));
  };

  const pedir = async (cuerpo: Record<string, unknown>, alAvanzar: (texto: string) => void) => {
    const res = await fetch("/api/sistemas/correr", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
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
      alAvanzar(acumulado);
    }
    return acumulado;
  };

  const correr = async (id: string) => {
    const i = pasos.findIndex((p) => p.id === id);
    const def = pasos[i];
    const previos = pasos
      .slice(0, i)
      .filter((p) => estado.resultados[p.id]?.aprobado)
      .map((p) => ({ id: p.id, titulo: p.titulo, texto: estado.resultados[p.id].texto }));
    if (base?.pasoDefinido) {
      previos.unshift({ id: base.pasoDefinido.id, titulo: base.pasoDefinido.titulo, texto: base.pasoDefinido.texto });
    }
    const requeridos = Array.isArray(def?.docs)
      ? (base?.documentos ?? []).filter((d) => (def.docs as string[]).includes(d.id) && !d.deSistema)
      : [];
    const exige = !def?.porCaso && def?.docs !== "ninguno" && (!Array.isArray(def?.docs) || requeridos.length > 0);
    if (exige && !insumosDelPaso(id).length) {
      const faltan = requeridos.length ? requeridos.map((d) => `«${d.titulo}»`).join(", ") : "los documentos acordados";
      setError(`Este paso necesita ${faltan}, que todavía no está cargado.`);
      return;
    }
    setCorriendo(id);
    setError(null);
    const mostrar = (texto: string) =>
      setEstado((e) => ({ ...e, resultados: { ...e.resultados, [id]: { texto, aprobado: false } } }));
    mostrar("");
    try {
      const comun = { sistema: sistemaId, paso: id, previos, notas: base?.pasosFijos[id] ? "" : estado.notas };
      let final = "";
      if (def?.porCaso && base) {
        // Un caso a la vez, cada uno solo con sus documentos: cabe completo y cuesta menos.
        for (const caso of casosCodificables(base)) {
          const insumos = insumosDelPaso(id, caso);
          const previo = final ? `${final}\n\n` : "";
          if (!insumos.length) {
            final = `${previo}## Caso: ${caso}\n\nSin documentos cargados de este caso: no se codifica.`;
            mostrar(final);
            continue;
          }
          const texto = await pedir({ ...comun, insumos, caso }, (t) => mostrar(`${previo}## Caso: ${caso}\n\n${t}`));
          final = `${previo}## Caso: ${caso}\n\n${texto}`;
          if (texto.includes("[ERROR]")) break;
        }
      } else {
        final = await pedir({ ...comun, insumos: insumosDelPaso(id) }, mostrar);
      }
      const fechaCorrida = ahora();
      const titulo = def?.titulo ?? id;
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


  // Para pasos aprobados antes de que la corrida viviera en la base de datos:
  // abre sus revisiones y pasa sus hallazgos al Almacén (no duplica nada).
  const sincronizar = async () => {
    for (const p of pasos) {
      if (estado.resultados[p.id]?.aprobado) await aprobar(p.id);
    }
  };

  const marcarAprobado = (id: string) =>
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

  const aprobar = async (id: string) => {
    if (servidor !== "si") {
      marcarAprobado(id);
      return;
    }
    setAprobando(id);
    setError(null);
    try {
      const idCorrida = (await guardarServidor(estado)) ?? corridaRef.current;
      if (!idCorrida) throw new Error("No se pudo guardar la corrida en la base de datos.");
      const titulo = pasos.find((p) => p.id === id)?.titulo ?? id;
      const r = await fetch(`/api/sistemas/corridas/${idCorrida}/aprobar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paso: id, titulo, texto: estado.resultados[id]?.texto ?? "" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "No se pudo aprobar.");
      marcarAprobado(id);
      setEstado((e) => ({ ...e, resultados: { ...e.resultados, [id]: { ...e.resultados[id], aprobado: true, version: d.version } } }));
      await traerRevisiones();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo aprobar.");
    } finally {
      setAprobando(null);
    }
  };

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

  const reiniciar = async () => {
    if (base) {
      if (!confirm("¿Empezar una corrida nueva? Se conservan los documentos y los pasos fijos ya aprobados.")) return;
      const nuevo: Estado = {
        insumos: estado.insumos,
        notas: "",
        historial: estado.historial,
        pantalla: estado.pantalla,
        resultados: Object.fromEntries(
          Object.entries(estado.resultados).filter(([id, r]) => base.pasosFijos[id] && r.aprobado),
        ),
      };
      if (servidor === "si") {
        const r = await fetch("/api/sistemas/corridas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sistema: sistemaId, estado: sinPantalla(nuevo) }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) {
          setError(d.error || "No se pudo empezar una corrida nueva.");
          return;
        }
        corridaRef.current = d.id;
        setCorridaId(d.id);
        guardadoRef.current = estable(sinPantalla(nuevo));
        setRevisiones([]);
        setVersiones({});
      }
      setEstado(nuevo);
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
                title={bloqueada ? `Se habilita al correr el paso ${ultimo?.id}` : undefined}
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
            <p className="text-sm font-medium text-foreground">Alcance del {base.palabra}</p>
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
                const totalCar = estado.insumos.filter((i) => i.acordado === d.id).reduce((n, i) => n + i.texto.length, 0);
                return (
                  <li key={d.id} className="rounded-[10px] border border-border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {d.caso && <span className="mr-2 text-xs text-foreground-muted">{d.caso}</span>}
                        <a href={d.enlace} target="_blank" rel="noreferrer" className="font-medium text-foreground underline">
                          {d.titulo}
                        </a>
                      </span>
                      <span className={cargado ? "text-xs text-verde" : fallidos[d.id] || d.pendiente ? "text-xs text-rojo" : "text-xs text-foreground-muted"}>
                        {d.soloConsulta
                          ? "Solo consulta"
                          : d.pendiente && !cargado
                          ? "Falta el permiso del Drive"
                          : cargado
                          ? `Cargado${cargado.partes ? ` en ${cargado.partes} partes` : ""} · ${totalCar.toLocaleString("es-MX")} caracteres`
                          : cargandoBase[d.id]
                            ? "Leyendo desde el Drive…"
                            : fallidos[d.id]
                              ? "No se pudo leer"
                              : "Pendiente"}
                      </span>
                    </div>
                    <p className="mt-1 text-foreground-muted">{d.porque}</p>
                    {d.pendiente && !cargado && <p className="mt-1 text-xs text-rojo">{d.pendiente}</p>}
                    {d.soloConsulta && <p className="mt-1 text-xs text-foreground-muted">{d.soloConsulta}</p>}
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
          {base ? `Nuevos insumos de ${base.palabra} (${estado.insumos.filter((i) => !i.acordado).length})` : `1. Documentos (${estado.insumos.length})`}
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
        {servidor === "no" && (
          <p className="text-xs text-[#8a6d00]">
            Esta corrida se guarda solo en este navegador hasta que se corra el SQL 12 en Supabase.
          </p>
        )}
        <TusRevisiones
          revisiones={revisiones}
          yo={yo}
          versiones={versiones}
          titulos={Object.fromEntries(pasos.map((p) => [p.id, p.titulo]))}
          onCambio={async () => {
            await traerRevisiones();
            await traerCorrida(false);
          }}
        />
        {base && servidor === "si" && <RevisorasConfig sistemaId={sistemaId} />}
        {servidor === "si" && puedeAprobarSrv && pasos.some((p) => estado.resultados[p.id]?.aprobado) && (
          <button
            type="button"
            className="self-start text-xs underline text-foreground-muted disabled:opacity-40"
            disabled={!!aprobando || !!corriendo}
            onClick={() => void sincronizar()}
          >
            {aprobando ? "Enviando…" : "Enviar a revisión y al Almacén los pasos ya aprobados"}
          </button>
        )}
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
                    <button
                      type="button"
                      className={primario}
                      disabled={!!aprobando || (servidor === "si" && !puedeAprobarSrv)}
                      title={servidor === "si" && !puedeAprobarSrv ? "Lo aprueba Mónica, como dueña del sistema" : undefined}
                      onClick={() => void aprobar(p.id)}
                    >
                      {aprobando === p.id ? "Aprobando…" : "Aprobar"}
                    </button>
                  )}
                </div>
              </div>
              {!anterior && <p className="text-xs text-foreground-muted">Se habilita al aprobar el paso anterior.</p>}
              {r?.texto && (
                <details open={!r.aprobado}>
                  <summary className="cursor-pointer text-xs text-foreground-muted">
                    Ver resultado{r.version && r.version > 1 ? ` · v${r.version}` : ""}
                  </summary>
                  <div className="mt-2 overflow-x-auto">
                    <Markdown texto={r.texto} />
                  </div>
                </details>
              )}
              <RevisionesPaso revisiones={revisiones.filter((x) => x.paso === p.id)} />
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

      {servidor === "si" && (!base || pantalla === 3) && <AlmacenCorrida sistemaId={sistemaId} corridaId={corridaId} />}

      {base && pantalla === 3 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={boton} onClick={() => irA(2)}>
            Anterior
          </button>
          <button
            type="button"
            className={primario}
            disabled={!resultadoListo}
            title={resultadoListo ? undefined : `Se habilita al correr el paso ${ultimo?.id}`}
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
          {resultadoListo && <AlmacenCorrida sistemaId={sistemaId} corridaId={corridaId} />}
          {!resultadoListo ? (
            <p className="text-sm text-foreground-muted">Se habilita al correr el paso {ultimo?.id}.</p>
          ) : (
            base.resultado.filter((r) => estado.resultados[r.paso]?.texto).map((r) => (
              <details key={r.paso} open={r.paso === ultimo?.id} className="rounded-[10px] border border-border p-3">
                <summary className="cursor-pointer text-sm font-medium text-foreground">
                  {r.titulo}
                  <span className="ml-2 text-xs font-normal text-foreground-muted">
                    paso {r.paso}
                    {estado.resultados[r.paso]?.aprobado ? " · aprobado" : " · falta aprobar"}
                  </span>
                </summary>
                <div className="mt-2 overflow-x-auto">
                  <Markdown texto={estado.resultados[r.paso].texto} />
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
        <button type="button" className={boton} onClick={() => void reiniciar()}>
          Nueva corrida
        </button>
      </div>
      )}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => !subiendo && setModal(false)}>
          <div className="card card-lg w-full max-w-lg bg-background p-5 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-foreground">Nuevo insumo de {base?.palabra ?? "diagnóstico"}</h3>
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

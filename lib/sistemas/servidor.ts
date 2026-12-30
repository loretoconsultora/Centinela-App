import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { obtenerSesion, type Sesion } from "@/lib/sesion";
import { puedeUsarApp } from "@/lib/acceso";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export type SesionOk = Extract<Sesion, { estado: "ok" }>;
export const UUID_RE = /^[0-9a-f-]{36}$/i;
export const MODELO = process.env.SISTEMAS_MODEL || process.env.CENTINELA_MODEL || "claude-opus-5-5";

/**
 * Último paso de cada sistema: al aprobarlo se compila el almacén con las
 * secciones «Almacén de viabilidad» de todos los pasos (una sola consulta a la IA).
 */
export const PASO_ALMACEN: Record<string, string> = { s1: "1.7", s2: "2.6" };

/**
 * Saca de un resultado solo sus secciones «Almacén de viabilidad» (para gastar
 * menos). Un paso corrido por caso trae una por caso: se juntan todas.
 */
export function seccionAlmacen(texto: string): string {
  const lineas = texto.split("\n");
  const secciones: string[] = [];
  for (let i = 0; i < lineas.length; i++) {
    if (!(/^\s*(#{1,6}|\*\*)/.test(lineas[i]) && /almac[eé]n de viabilidad/i.test(lineas[i]))) continue;
    const nivel = lineas[i].match(/^\s*(#+)/)?.[1].length ?? 6;
    let fin = lineas.length;
    for (let j = i + 1; j < lineas.length; j++) {
      const m = lineas[j].match(/^\s*(#+)\s/);
      if (m && m[1].length <= nivel) {
        fin = j;
        break;
      }
    }
    const sec = lineas.slice(i, fin).join("\n").trim();
    // Sin filas de tabla (solo «Sin hallazgos nuevos»): no hay nada que compilar.
    const filas = sec.split("\n").filter((l) => /^\s*\|/.test(l) && !/^\s*\|[\s|:-]+\|\s*$/.test(l));
    if (filas.length > 1) {
      // El caso al que pertenece, si el paso se corrió por caso.
      const caso = [...lineas.slice(0, i)].reverse().find((l) => /^##\s+Caso:/.test(l));
      secciones.push(caso ? `${caso.replace(/^##\s+/, "")}\n${sec}` : sec);
    }
    i = fin - 1;
  }
  return secciones.join("\n\n");
}

export const esAdmin = (s: SesionOk) => s.perfil.roles.includes("administradora");
export const esNucleo = (s: SesionOk) => esAdmin(s) || s.perfil.roles.includes("revisora_nucleo");

/** Sesión con acceso a Sistemas, o la respuesta de error lista para devolver. */
export async function sesionSistemas(): Promise<{ sesion: SesionOk; admin: SupabaseClient } | { error: NextResponse }> {
  const sesion = await obtenerSesion();
  if (sesion.estado !== "ok") return { error: NextResponse.json({ error: "No autenticado." }, { status: 401 }) };
  if (!puedeUsarApp(sesion.perfil, "sistemas")) {
    return { error: NextResponse.json({ error: "Tu cuenta no tiene acceso a Sistemas." }, { status: 403 }) };
  }
  return { sesion, admin: crearClienteAdmin() };
}

/** ¿Puede aprobar las salidas de este sistema? Administradoras y las aprobadoras (Mónica). */
export async function puedeAprobar(admin: SupabaseClient, sesion: SesionOk, sistema: string) {
  if (esAdmin(sesion)) return true;
  const { data } = await admin
    .from("sistemas_aprobadoras")
    .select("perfil_id")
    .eq("sistema", sistema)
    .eq("perfil_id", sesion.user.id)
    .maybeSingle();
  return !!data;
}

/** ¿Es aprobadora de algún sistema? (para resolver en el Almacén). */
export async function esAprobadoraAlguna(admin: SupabaseClient, sesion: SesionOk) {
  if (esAdmin(sesion)) return true;
  const { data } = await admin.from("sistemas_aprobadoras").select("perfil_id").eq("perfil_id", sesion.user.id).limit(1);
  return !!data?.length;
}

export const nombreDe = (s: SesionOk) => s.perfil.nombre || s.perfil.email;

/** Aviso en la campanita. Nunca lanza. */
export async function avisar(
  admin: SupabaseClient,
  usuarios: (string | null | undefined)[],
  tipo: "sistema_revision" | "almacen_asignado",
  mensaje: string,
  enlace: string,
) {
  const ids = [...new Set(usuarios.filter((u): u is string => !!u))];
  if (!ids.length) return;
  try {
    await admin.from("notificaciones").insert(
      ids.map((usuario_id) => ({ usuario_id, vista: "revisora_nucleo", tipo, mensaje, enlace })),
    );
  } catch {
    /* sin el SQL 12 se omite el aviso */
  }
}

function cliente() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("Falta configurar ANTHROPIC_API_KEY en el servidor.");
  return new Anthropic({ apiKey });
}

async function textoDe(prompt: string, system: string, max = 16000) {
  const stream = cliente().messages.stream({
    model: MODELO,
    max_tokens: max,
    system,
    messages: [{ role: "user", content: prompt }],
  });
  const msg = await stream.finalMessage();
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

/** La IA ajusta el resultado de un paso con los comentarios de una revisión terminada. */
export async function ajustarConComentarios(opts: {
  paso: string;
  titulo: string;
  texto: string;
  revisora: string;
  alcance: string;
  comentarios: string[];
}) {
  const prompt = [
    `# Resultado actual del paso ${opts.paso} · ${opts.titulo}`,
    opts.texto,
    `# Qué revisó ${opts.revisora}`,
    opts.alcance,
    `# Comentarios de ${opts.revisora}`,
    opts.comentarios.map((c, i) => `${i + 1}. ${c}`).join("\n"),
    `# Tarea`,
    "Entrega el resultado completo del paso, corregido con estos comentarios. Cambia solo lo que los comentarios piden y deja igual todo lo demás, con el mismo formato y las mismas tablas. Si un comentario no se puede aplicar con los documentos, déjalo como está y anótalo al final en una sección «Comentarios no aplicados», con el motivo. No inventes cifras ni fuentes. No escribas notas sobre el proceso de revisión fuera de esa sección.",
  ].join("\n\n");
  return textoDe(
    prompt,
    "Trabajas para el equipo núcleo de Venezuela, Tierra de Gracia (VTG). Corriges resultados de un sistema de diseño curricular a partir de la revisión de una persona del equipo. Responde en español, en markdown.",
  );
}

export interface HallazgoExtraido {
  titulo: string;
  descripcion: string;
  fuente: string;
  categoria: string;
}

/** Saca los hallazgos no curriculares de un resultado, clasificados en las categorías dadas. */
export async function extraerHallazgos(texto: string, categorias: string[]): Promise<HallazgoExtraido[]> {
  const prompt = [
    "# Resultado",
    texto.slice(0, 200_000),
    "# Tarea",
    `Busca en el resultado los hallazgos que no son curriculares: los que aparecen en una tabla o sección de «Almacén de viabilidad», «Requerimientos no curriculares» o equivalente. No agregues hallazgos que no estén en el texto.
Clasifica cada uno en una de estas categorías, escrita igual: ${categorias.join(" | ")}. Si ninguna encaja, usa «Otros».
Responde solo con un arreglo JSON, sin texto antes ni después: [{"titulo": "frase corta", "descripcion": "una o dos oraciones", "fuente": "documento y página o lámina, o vacío", "categoria": "una de la lista"}]. Si no hay hallazgos, responde [].`,
  ].join("\n\n");
  const salida = await textoDe(prompt, "Extraes datos estructurados en JSON, sin comentarios.", 16000);
  const inicio = salida.indexOf("[");
  const fin = salida.lastIndexOf("]");
  if (inicio < 0 || fin < inicio) return [];
  try {
    const lista = JSON.parse(salida.slice(inicio, fin + 1)) as HallazgoExtraido[];
    return lista.filter((h) => h && typeof h.titulo === "string" && h.titulo.trim());
  } catch {
    return [];
  }
}

/** Guarda en el Almacén los hallazgos de un resultado, una sola vez por corrida y origen. */
export async function guardarHallazgos(
  admin: SupabaseClient,
  opts: { sistema: string; origen: string; corridaRef: string; texto: string; usuario: string },
) {
  try {
    const { count } = await admin
      .from("almacen_hallazgos")
      .select("id", { count: "exact", head: true })
      .eq("sistema", opts.sistema)
      .eq("corrida_ref", opts.corridaRef)
      .eq("origen", opts.origen);
    if (count) return 0;
    const { data: cats } = await admin.from("almacen_categorias").select("id, nombre").order("orden");
    const categorias = (cats ?? []) as { id: string; nombre: string }[];
    if (!categorias.length) return 0;
    const lista = await extraerHallazgos(opts.texto, categorias.map((c) => c.nombre));
    if (!lista.length) return 0;
    const porNombre = new Map(categorias.map((c) => [c.nombre.toLowerCase(), c.id]));
    const otros = porNombre.get("otros") ?? null;
    const { error } = await admin.from("almacen_hallazgos").insert(
      lista.map((h) => ({
        sistema: opts.sistema,
        origen: opts.origen,
        corrida_ref: opts.corridaRef,
        titulo: h.titulo.trim().slice(0, 300),
        descripcion: (h.descripcion || "").trim() || null,
        fuente: (h.fuente || "").trim() || null,
        categoria_id: porNombre.get((h.categoria || "").toLowerCase()) ?? otros,
        creado_por: opts.usuario,
      })),
    );
    return error ? 0 : lista.length;
  } catch {
    return 0;
  }
}

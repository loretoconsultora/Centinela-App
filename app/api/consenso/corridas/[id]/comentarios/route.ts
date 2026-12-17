import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { asegurarPaso10, cargarCorrida } from "@/lib/consenso/datos";
import { extraerDeArchivo } from "@/lib/extract";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

const COLUMNAS = "id, autor_id, autor_nombre, origen, seccion, texto, archivo_nombre, decision, decision_texto, created_at";
const DECISIONES = ["pendiente", "acepta", "ajuste", "descarta"] as const;

async function estadoDeRonda(admin: ReturnType<typeof crearClienteAdmin>, id: string) {
  const { data } = await admin
    .from("consenso_pasos")
    .select("subpaso, estado, desactualizado")
    .eq("corrida_id", id)
    .in("subpaso", ["9A", "10", "11"]);
  const p = (k: string) => (data ?? []).find((x) => x.subpaso === k);
  const borrador = p("9A")?.estado === "aprobado" && !p("9A")?.desactualizado;
  return {
    borrador,
    cerrada: p("10")?.estado === "aprobado" && !p("10")?.desactualizado,
    finalAprobada: p("11")?.estado === "aprobado" && !p("11")?.desactualizado,
  };
}

// Paso 10. Agrega un comentario al borrador:
//  · JSON { texto, seccion? }: lo escribe una revisora (o la coordinación) en la plataforma.
//  · multipart { archivo, autor_nombre, seccion? }: la coordinación sube el Word que le
//    devolvió alguien que revisó sin conexión; se lee el texto y queda como un comentario.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const admin = crearClienteAdmin();
  const base = await cargarCorrida(admin, id);
  if (!base) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  const yo = ctx.sesion.user.id;
  const esRevisora = (base.corrida.revisores ?? []).includes(yo);
  if (!ctx.puedeCoordinar && !esRevisora) {
    return NextResponse.json({ error: "No fuiste elegida para comentar este borrador." }, { status: 403 });
  }
  const ronda = await estadoDeRonda(admin, id);
  if (!ronda.borrador) {
    return NextResponse.json({ error: "El borrador todavía no está aprobado." }, { status: 409 });
  }
  if (ronda.cerrada || ronda.finalAprobada) {
    return NextResponse.json({ error: "La ronda de comentarios está cerrada." }, { status: 409 });
  }
  await asegurarPaso10(admin, id);

  const tipoContenido = request.headers.get("content-type") ?? "";
  let texto = "";
  let seccion = "";
  let autorNombre = ctx.sesion.perfil.nombre || ctx.sesion.user.email || "Sin nombre";
  let autorId: string | null = yo;
  let origen: "plataforma" | "archivo" = "plataforma";
  let archivoNombre: string | null = null;

  if (tipoContenido.includes("multipart/form-data")) {
    if (!ctx.puedeCoordinar) {
      return NextResponse.json({ error: "Solo la coordinación puede cargar archivos." }, { status: 403 });
    }
    const form = await request.formData();
    const archivo = form.get("archivo") as File | null;
    const autor = typeof form.get("autor_nombre") === "string" ? (form.get("autor_nombre") as string).trim() : "";
    seccion = typeof form.get("seccion") === "string" ? (form.get("seccion") as string).trim() : "";
    if (!autor) return NextResponse.json({ error: "Escribe de quién es el comentario." }, { status: 400 });
    if (!archivo || archivo.size === 0) return NextResponse.json({ error: "Elige el archivo con los comentarios." }, { status: 400 });
    if (archivo.size > 4 * 1024 * 1024) {
      return NextResponse.json({ error: "El archivo pesa más de 4 MB." }, { status: 400 });
    }
    try {
      const r = await extraerDeArchivo(Buffer.from(await archivo.arrayBuffer()), archivo.name);
      texto = r.texto;
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo leer el archivo." }, { status: 400 });
    }
    autorNombre = autor.slice(0, 120);
    autorId = null;
    origen = "archivo";
    archivoNombre = archivo.name.slice(0, 200);
  } else {
    let b: { texto?: unknown; seccion?: unknown };
    try {
      b = await request.json();
    } catch {
      return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
    }
    texto = typeof b.texto === "string" ? b.texto : "";
    seccion = typeof b.seccion === "string" ? b.seccion.trim() : "";
  }
  texto = texto.trim().slice(0, 30000);
  if (texto.length < 3) return NextResponse.json({ error: "Escribe el comentario." }, { status: 400 });

  const { data, error } = await admin
    .from("consenso_comentarios")
    .insert({
      corrida_id: id,
      autor_id: autorId,
      autor_nombre: autorNombre,
      origen,
      seccion: seccion.slice(0, 200) || null,
      texto,
      archivo_nombre: archivoNombre,
    })
    .select(COLUMNAS)
    .single();
  if (error) {
    return NextResponse.json({ error: "No se pudo guardar el comentario. ¿Ya se corrió el SQL 09 en Supabase?" }, { status: 500 });
  }
  return NextResponse.json({ comentario: data });
}

// Paso 11: la responsable valida cada comentario.
// Cuerpo: { comentario_id, decision: "acepta" | "ajuste" | "descarta" | "pendiente", decision_texto? }
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede validar comentarios." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  let b: { comentario_id?: unknown; decision?: unknown; decision_texto?: unknown };
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  if (typeof b.comentario_id !== "string" || !UUID_RE.test(b.comentario_id)) {
    return NextResponse.json({ error: "Comentario no válido." }, { status: 400 });
  }
  const decision = DECISIONES.find((d) => d === b.decision);
  if (!decision) return NextResponse.json({ error: "Decisión no válida." }, { status: 400 });
  const ajuste = typeof b.decision_texto === "string" ? b.decision_texto.trim().slice(0, 8000) : "";
  if (decision === "ajuste" && ajuste.length < 3) {
    return NextResponse.json({ error: "Escribe cómo debe quedar (el ajuste)." }, { status: 400 });
  }
  const admin = crearClienteAdmin();
  const ronda = await estadoDeRonda(admin, id);
  if (ronda.finalAprobada) {
    return NextResponse.json({ error: "La versión corregida ya está aprobada. Reábrela para cambiar decisiones." }, { status: 409 });
  }
  const { error } = await admin
    .from("consenso_comentarios")
    .update({
      decision,
      decision_texto: decision === "ajuste" ? ajuste : null,
      decidido_por: decision === "pendiente" ? null : ctx.sesion.user.id,
      decidido_en: decision === "pendiente" ? null : new Date().toISOString(),
    })
    .eq("id", b.comentario_id)
    .eq("corrida_id", id);
  if (error) return NextResponse.json({ error: "No se pudo guardar la decisión." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// Borra un comentario: su autora mientras la ronda esté abierta, o la coordinación.
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  const cid = request.nextUrl.searchParams.get("cid") ?? "";
  if (!UUID_RE.test(id) || !UUID_RE.test(cid)) {
    return NextResponse.json({ error: "Comentario no encontrado." }, { status: 404 });
  }
  const admin = crearClienteAdmin();
  const { data: c } = await admin.from("consenso_comentarios").select("autor_id").eq("id", cid).eq("corrida_id", id).maybeSingle();
  if (!c) return NextResponse.json({ error: "Comentario no encontrado." }, { status: 404 });
  const ronda = await estadoDeRonda(admin, id);
  if (ronda.finalAprobada || (!ctx.puedeCoordinar && ronda.cerrada)) {
    return NextResponse.json({ error: "La ronda de comentarios está cerrada." }, { status: 409 });
  }
  if (!ctx.puedeCoordinar && c.autor_id !== ctx.sesion.user.id) {
    return NextResponse.json({ error: "Solo puedes borrar tus comentarios." }, { status: 403 });
  }
  await admin.from("consenso_comentarios").delete().eq("id", cid);
  return NextResponse.json({ ok: true });
}

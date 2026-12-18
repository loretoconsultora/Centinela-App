import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import type { TipoInsumo } from "@/lib/consenso/tipos";
import { extraerDeArchivo, extraerDeLink, extraerDeTexto } from "@/lib/extract";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

const TIPOS_ACEPTADOS: TipoInsumo[] = ["debate", "planeacion_macro", "ejes_transversales", "transcripcion", "notas_manuales", "documento_apoyo", "cuadro_previo", "decision_previa", "info_complementaria"];
// Estos dos admiten varias entradas y cada una trae su casilla «usar en la redacción».
const TIPOS_CONTEXTO: TipoInsumo[] = ["decision_previa", "info_complementaria"];
// La información adicional del paso 6 también admite varias entradas (sin casilla).
const TIPOS_MULTIPLES: TipoInsumo[] = [...TIPOS_CONTEXTO, "documento_apoyo"];

// Carga un insumo: archivo, link de Drive (recomendado) o texto pegado.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede cargar insumos." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  const admin = crearClienteAdmin();
  const { data: corrida } = await admin.from("consenso_corridas").select("id").eq("id", id).maybeSingle();
  if (!corrida) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  try {
    const form = await request.formData();
    const tipo = form.get("tipo");
    if (typeof tipo !== "string" || !TIPOS_ACEPTADOS.includes(tipo as TipoInsumo)) {
      return NextResponse.json({ error: "Tipo de insumo no válido." }, { status: 400 });
    }
    const nombreForm = typeof form.get("nombre") === "string" ? (form.get("nombre") as string).trim() : "";
    const archivo = form.get("archivo") as File | null;
    const link = form.get("link");
    const textoPegado = form.get("texto");

    let nombre = nombreForm;
    let origenUrl: string | null = null;
    let resultado: { texto: string; advertencia?: string };
    if (archivo && archivo.size > 0) {
      if (archivo.size > 4 * 1024 * 1024) {
        return NextResponse.json(
          { error: "El archivo pesa más de 4 MB. Usa el link de Google Doc o pega el texto." },
          { status: 400 }
        );
      }
      nombre = nombre || archivo.name;
      resultado = await extraerDeArchivo(Buffer.from(await archivo.arrayBuffer()), archivo.name);
    } else if (typeof link === "string" && link.trim()) {
      nombre = nombre || link.trim();
      origenUrl = link.trim().slice(0, 1000);
      resultado = await extraerDeLink(link.trim());
    } else if (typeof textoPegado === "string" && textoPegado.trim()) {
      nombre = nombre || "Texto pegado";
      resultado = extraerDeTexto(textoPegado);
    } else {
      return NextResponse.json(
        { error: "Pega el link del documento, sube un archivo o pega el texto." },
        { status: 400 }
      );
    }
    if (resultado.texto.trim().length < 20) {
      return NextResponse.json({ error: "No se pudo leer texto del documento." }, { status: 400 });
    }

    // Un solo insumo por tipo: el nuevo reemplaza al anterior (salvo el contexto: varias entradas).
    const esContexto = TIPOS_CONTEXTO.includes(tipo as TipoInsumo);
    if (!TIPOS_MULTIPLES.includes(tipo as TipoInsumo)) await admin.from("consenso_insumos").delete().eq("corrida_id", id).eq("tipo", tipo);
    const { error } = await admin.from("consenso_insumos").insert({
      corrida_id: id,
      tipo,
      ...(esContexto ? { usar_en_redaccion: form.get("usar") === "1" } : {}),
      nombre: nombre.slice(0, 200),
      texto_extraido: resultado.texto,
      advertencia: resultado.advertencia ?? null,
      origen_url: origenUrl,
      subido_por: ctx.sesion.user.id,
    });
    if (error) return NextResponse.json({ error: "No se pudo guardar el insumo." }, { status: 500 });

    // Si cambió el debate, todo lo calculado a partir de él queda desactualizado.
    if (tipo === "debate") await marcarSiguientesDesactualizados(admin, id, "1A");
    // Si cambió lo dicho en la reunión, el prellenado y lo que sigue quedan desactualizados.
    // Si cambió el contexto, la redacción (paso 9 en adelante) queda desactualizada.
    if (esContexto) await marcarSiguientesDesactualizados(admin, id, "8");
    if (tipo === "transcripcion" || tipo === "notas_manuales" || tipo === "documento_apoyo" || tipo === "cuadro_previo") await marcarSiguientesDesactualizados(admin, id, "5");
    return NextResponse.json({ ok: true });
  } catch (e) {
    const mensaje = (e instanceof Error && e.message) || "No se pudo leer el documento.";
    return NextResponse.json({ error: mensaje }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede quitar insumos." }, { status: 403 });
  }
  const { id } = await params;
  const insumoId = request.nextUrl.searchParams.get("insumo") ?? "";
  if (!UUID_RE.test(id) || !UUID_RE.test(insumoId)) {
    return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  }
  const admin = crearClienteAdmin();
  const { data: borrado } = await admin
    .from("consenso_insumos")
    .delete()
    .eq("id", insumoId)
    .eq("corrida_id", id)
    .select("tipo");
  if (borrado?.some((b) => TIPOS_CONTEXTO.includes(b.tipo as TipoInsumo))) {
    await marcarSiguientesDesactualizados(admin, id, "8");
  }
  if (borrado?.some((b) => b.tipo === "documento_apoyo" || b.tipo === "cuadro_previo")) {
    await marcarSiguientesDesactualizados(admin, id, "5");
  }
  return NextResponse.json({ ok: true });
}

// Marca o desmarca «usar en la redacción» de una entrada de contexto.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede cambiar el contexto." }, { status: 403 });
  }
  const { id } = await params;
  const insumoId = request.nextUrl.searchParams.get("insumo") ?? "";
  if (!UUID_RE.test(id) || !UUID_RE.test(insumoId)) {
    return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  }
  let usar = false;
  try {
    usar = (await request.json()).usar_en_redaccion === true;
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  const admin = crearClienteAdmin();
  const { data } = await admin
    .from("consenso_insumos")
    .update({ usar_en_redaccion: usar })
    .eq("id", insumoId)
    .eq("corrida_id", id)
    .in("tipo", TIPOS_CONTEXTO)
    .select("id");
  if (!data?.length) return NextResponse.json({ error: "No encontrado." }, { status: 404 });
  await marcarSiguientesDesactualizados(admin, id, "8");
  return NextResponse.json({ ok: true });
}

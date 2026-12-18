import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import { topicosDeTexto } from "@/lib/consenso/topicos";
import { extraerDeArchivo, extraerDeLink } from "@/lib/extract";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Paso 1A con los tópicos de la persona: para dimensiones que ya se trabajaron antes de la
// plataforma. Se guardan como la lista del paso (por revisar): se pueden editar con el lápiz
// y el bote de basura y se aprueban como cualquier otra lista. Lo que dependía de la lista
// anterior queda desactualizado.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede modificar los pasos." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  let texto = "";
  try {
    const form = await request.formData();
    const link = String(form.get("link") ?? "").trim();
    const archivo = (form.get("archivo") as File | null) ?? null;
    texto = String(form.get("texto") ?? "");
    if (archivo && archivo.size > 0) {
      if (archivo.size > 4 * 1024 * 1024) {
        return NextResponse.json({ error: "El archivo pesa más de 4 MB." }, { status: 400 });
      }
      texto = (await extraerDeArchivo(Buffer.from(await archivo.arrayBuffer()), archivo.name)).texto;
    } else if (link) {
      texto = (await extraerDeLink(link)).texto;
    }
  } catch (e) {
    return NextResponse.json({ error: (e instanceof Error && e.message) || "No se pudo leer el documento." }, { status: 400 });
  }
  const tabla = topicosDeTexto(texto.trim().slice(0, 100000));
  if (!tabla) {
    return NextResponse.json(
      { error: "No encontré tópicos. Escribe uno por línea (puede llevar «: descripción») o pega una tabla con la columna «Tópico»." },
      { status: 400 }
    );
  }

  const admin = crearClienteAdmin();
  const { data: previo } = await admin
    .from("consenso_pasos")
    .select("estado")
    .eq("corrida_id", id)
    .eq("subpaso", "1A")
    .maybeSingle();
  if (previo?.estado === "corriendo") {
    return NextResponse.json({ error: "El paso 1A se está corriendo. Espera a que termine." }, { status: 409 });
  }
  const ahora = new Date().toISOString();
  const { error } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: "1A",
      numero: 1,
      resultado: tabla,
      estado: "por_revisar",
      truncado: false,
      desactualizado: false,
      error: null,
      modelo: null,
      tokens_entrada: 0,
      tokens_salida: 0,
      revisado_por: null,
      revisado_en: null,
      updated_at: ahora,
    },
    { onConflict: "corrida_id,subpaso" }
  );
  if (error) return NextResponse.json({ error: "No se pudo guardar la lista." }, { status: 500 });
  await marcarSiguientesDesactualizados(admin, id, "1A");
  return NextResponse.json({ ok: true });
}

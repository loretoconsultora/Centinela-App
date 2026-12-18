import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { conCuadroPropio, cuadroDeLinkGoogle, docxAMarkdown, textoACuadro } from "@/lib/consenso/cuadro";
import { marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import { extraerDeArchivo, extraerDeLink, tipoPorNombre } from "@/lib/extract";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Paso 4 · opción 2: el cuadro resumen (tópico, coincidencias, desacuerdos y tensiones,
// comentarios del encuentro online) se hizo fuera de la plataforma y se carga a mano.
// Reemplaza el cuadro del paso 4; el resto del paso se conserva. Queda por revisar.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede modificar los pasos." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  let cuadro = "";
  try {
    const form = await request.formData();
    const link = String(form.get("link") ?? "").trim();
    const archivo = (form.get("archivo") as File | null) ?? null;
    cuadro = String(form.get("texto") ?? "");
    if (archivo && archivo.size > 0) {
      if (archivo.size > 4 * 1024 * 1024) {
        return NextResponse.json({ error: "El archivo pesa más de 4 MB." }, { status: 400 });
      }
      const buf = Buffer.from(await archivo.arrayBuffer());
      cuadro =
        tipoPorNombre(archivo.name) === "docx"
          ? await docxAMarkdown(buf)
          : (await extraerDeArchivo(buf, archivo.name)).texto;
    } else if (link) {
      cuadro = (await cuadroDeLinkGoogle(link)) ?? (await extraerDeLink(link)).texto;
    }
  } catch (e) {
    return NextResponse.json({ error: (e instanceof Error && e.message) || "No se pudo leer el documento." }, { status: 400 });
  }
  cuadro = textoACuadro(cuadro.slice(0, 200000));
  if (cuadro.length < 20) {
    return NextResponse.json({ error: "Pega el cuadro, sube un archivo o pega un link." }, { status: 400 });
  }

  const admin = crearClienteAdmin();
  const { data: previo } = await admin
    .from("consenso_pasos")
    .select("estado, resultado")
    .eq("corrida_id", id)
    .eq("subpaso", "4")
    .maybeSingle();
  if (previo?.estado === "corriendo") {
    return NextResponse.json({ error: "El paso 4 se está corriendo. Espera a que termine." }, { status: 409 });
  }
  const ahora = new Date().toISOString();
  const { error } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: "4",
      numero: 4,
      resultado: conCuadroPropio(previo?.resultado, cuadro),
      estado: "por_revisar",
      truncado: false,
      desactualizado: false,
      error: null,
      revisado_por: null,
      revisado_en: null,
      updated_at: ahora,
    },
    { onConflict: "corrida_id,subpaso" }
  );
  if (error) return NextResponse.json({ error: "No se pudo guardar el cuadro." }, { status: 500 });
  await marcarSiguientesDesactualizados(admin, id, "4");
  return NextResponse.json({ ok: true });
}

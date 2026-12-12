import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { cargarCorrida } from "@/lib/consenso/datos";
import { generarDocx, generarPdf, nombreArchivo, type DatosExport } from "@/lib/consenso/exportar";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Descarga de la conclusión final (9A) o del anexo (9B) en Word o PDF.
// ?parte=conclusion|anexo&formato=docx|pdf
// Quien no es núcleo ni administradora solo puede bajar la conclusión ya aprobada.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  const parte = request.nextUrl.searchParams.get("parte") === "anexo" ? "anexo" : "conclusion";
  const formato = request.nextUrl.searchParams.get("formato") === "pdf" ? "pdf" : "docx";
  if (parte === "anexo" && !ctx.puedeCoordinar) {
    return NextResponse.json({ error: "El anexo es solo para la coordinación." }, { status: 403 });
  }

  const admin = crearClienteAdmin();
  const base = await cargarCorrida(admin, id);
  if (!base) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const { data: paso } = await admin
    .from("consenso_pasos")
    .select("resultado, estado, desactualizado, revisado_en, updated_at")
    .eq("corrida_id", id)
    .eq("subpaso", parte === "anexo" ? "9B" : "9A")
    .maybeSingle();

  const aprobado = paso?.estado === "aprobado" && !paso.desactualizado;
  if (!paso?.resultado || (!ctx.puedeCoordinar && !aprobado)) {
    return NextResponse.json({ error: "Todavía no hay un documento para descargar." }, { status: 404 });
  }

  const fechaIso = (aprobado && paso.revisado_en) || paso.updated_at;
  const datos: DatosExport = {
    titulo: base.corrida.titulo,
    subtitulo: aprobado ? base.dimension.nombre : `${base.dimension.nombre} · BORRADOR sin aprobar`,
    parte,
    responsable: base.corrida.responsable_nombre,
    fecha: new Date(fechaIso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
    markdown: paso.resultado,
  };
  const archivo = formato === "pdf" ? await generarPdf(datos) : await generarDocx(datos);
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type":
        formato === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${nombreArchivo(datos, formato)}"`,
      "Cache-Control": "no-store",
    },
  });
}

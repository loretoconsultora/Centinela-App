import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso } from "@/lib/consenso/acceso";
import { cargarCompilado, compiladoAMarkdown } from "@/lib/consenso/compilado";
import { generarDocx, generarPdf, nombreArchivo, type DatosExport } from "@/lib/consenso/exportar";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Paso 12: compilado de las versiones corregidas de todas las dimensiones.
// ?formato=json (por defecto) | docx | pdf. Solo la coordinación.
export async function GET(request: NextRequest) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "El compilado es solo para la coordinación." }, { status: 403 });
  }
  const compilado = await cargarCompilado(crearClienteAdmin());
  const formato = request.nextUrl.searchParams.get("formato");
  if (formato !== "docx" && formato !== "pdf") return NextResponse.json(compilado);

  if (compilado.secciones.length === 0) {
    return NextResponse.json({ error: "Todavía no hay ninguna dimensión con versión corregida aprobada." }, { status: 404 });
  }
  const datos: DatosExport = {
    titulo: "Venezuela, Tierra de Gracia · Proyecto curricular",
    subtitulo: `${compilado.secciones.length} dimensión${compilado.secciones.length === 1 ? "" : "es"}${
      compilado.faltan.length ? ` · faltan: ${compilado.faltan.join(", ")}` : ""
    }`,
    parte: "compilado",
    responsable: "Equipo núcleo",
    fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
    markdown: compiladoAMarkdown(compilado.secciones),
  };
  const archivo = formato === "pdf" ? await generarPdf(datos) : await generarDocx(datos);
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type":
        formato === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${nombreArchivo(datos, formato)}"`,
      "Cache-Control": "no-store",
    },
  });
}

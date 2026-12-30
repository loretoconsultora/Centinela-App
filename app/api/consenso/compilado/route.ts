import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso } from "@/lib/consenso/acceso";
import { cargarCompilado, compiladoAMarkdown, elegirSecciones } from "@/lib/consenso/compilado";
import { generarDocx, generarPdf, nombreArchivo, type DatosExport } from "@/lib/consenso/exportar";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Paso 12: compilado de las versiones corregidas de todas las dimensiones.
// ?formato=json (por defecto) | docx | pdf. Solo la coordinación.
// ?corridas=id1,id2,… (opcional): solo esas dimensiones, en ese orden.
export async function GET(request: NextRequest) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "El compilado es solo para la coordinación." }, { status: 403 });
  }
  const compilado = await cargarCompilado(crearClienteAdmin());
  const formato = request.nextUrl.searchParams.get("formato");
  if (formato !== "docx" && formato !== "pdf") return NextResponse.json(compilado);

  const ids = request.nextUrl.searchParams.get("corridas")?.split(",").map((x) => x.trim()).filter(Boolean) ?? null;
  const secciones = elegirSecciones(compilado.secciones, ids);
  if (secciones.length === 0) {
    return NextResponse.json(
      { error: ids ? "Ninguna de las dimensiones elegidas tiene versión corregida aprobada." : "Todavía no hay ninguna dimensión con versión corregida aprobada." },
      { status: 404 }
    );
  }
  const datos: DatosExport = {
    titulo: "Venezuela, Tierra de Gracia · Proyecto curricular",
    subtitulo: `${secciones.length} dimensión${secciones.length === 1 ? "" : "es"}${
      !ids && compilado.faltan.length ? ` · faltan: ${compilado.faltan.join(", ")}` : ""
    }`,
    parte: "compilado",
    responsable: "Equipo núcleo",
    fecha: new Date().toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }),
    markdown: compiladoAMarkdown(secciones),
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

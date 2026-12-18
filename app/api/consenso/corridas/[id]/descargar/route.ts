import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { cargarCorrida } from "@/lib/consenso/datos";
import {
  generarDocx,
  generarPdf,
  generarPlantillaComentarios,
  nombreArchivo,
  type DatosExport,
} from "@/lib/consenso/exportar";
import { partesDe11 } from "@/lib/consenso/pasos";
import { leerRevision, tablaDeDecisiones } from "@/lib/consenso/revision";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

// Descargas en Word o PDF. ?parte=conclusion|borrador|anexo|tabla|plantilla&formato=docx|pdf
//  · tabla: la tabla de decisiones del paso 8 (vista en tabla del papel de trabajo).
//  · conclusion: la versión corregida (paso 11); si todavía no existe, el borrador (9A).
//  · borrador: el borrador del paso 9A, para compartirlo con quien revisa sin conexión.
//  · anexo: el anexo de pendientes (9B), solo coordinación.
//  · plantilla: Word en blanco para que el equipo registre sus comentarios (solo Word).
// Quien no es núcleo ni administradora solo baja la versión final aprobada o, si fue
// elegida para comentar, el borrador aprobado y la plantilla.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  const q = request.nextUrl.searchParams.get("parte");
  const pedida = q === "anexo" || q === "borrador" || q === "plantilla" || q === "tabla" ? q : "conclusion";
  const formato = request.nextUrl.searchParams.get("formato") === "pdf" ? "pdf" : "docx";
  if (pedida === "anexo" && !ctx.puedeCoordinar) {
    return NextResponse.json({ error: "El anexo es solo para la coordinación." }, { status: 403 });
  }

  const admin = crearClienteAdmin();
  const base = await cargarCorrida(admin, id);
  if (!base) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const esRevisora = (base.corrida.revisores ?? []).includes(ctx.sesion.user.id);

  const { data: pasos } = await admin
    .from("consenso_pasos")
    .select("subpaso, resultado, estado, desactualizado, revisado_en, updated_at")
    .eq("corrida_id", id)
    .in("subpaso", ["8", "9A", "9B", "11"]);
  const paso = (k: string) => (pasos ?? []).find((p) => p.subpaso === k);
  const vigente = (k: string) => paso(k)?.estado === "aprobado" && !paso(k)?.desactualizado && !!paso(k)?.resultado;
  const fechaDe = (k: string) => {
    const p = paso(k);
    return new Date(((vigente(k) && p?.revisado_en) || p?.updated_at) as string).toLocaleDateString("es-MX", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  const descarga = (archivo: Buffer, tipoMime: string, nombre: string) =>
    new Response(new Uint8Array(archivo), {
      headers: {
        "Content-Type": tipoMime,
        "Content-Disposition": `attachment; filename="${nombre}"`,
        "Cache-Control": "no-store",
      },
    });
  const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  if (pedida === "plantilla") {
    if (!ctx.puedeCoordinar && !(esRevisora && vigente("9A"))) {
      return NextResponse.json({ error: "Todavía no hay borrador para comentar." }, { status: 403 });
    }
    const archivo = await generarPlantillaComentarios({
      titulo: base.corrida.titulo,
      dimension: base.dimension.nombre,
      responsable: base.corrida.responsable_nombre,
    });
    return descarga(archivo, WORD, "Plantilla_de_comentarios.docx");
  }

  // La tabla de decisiones sale del paso 8 y es solo para la coordinación.
  if (pedida === "tabla") {
    if (!ctx.puedeCoordinar) {
      return NextResponse.json({ error: "La tabla de decisiones es solo para la coordinación." }, { status: 403 });
    }
    const rev = leerRevision(paso("8")?.resultado);
    if (!rev) return NextResponse.json({ error: "Todavía no hay decisiones validadas en el paso 8." }, { status: 404 });
    const datosTabla: DatosExport = {
      titulo: base.corrida.titulo,
      subtitulo: base.dimension.nombre,
      parte: "tabla",
      responsable: base.corrida.responsable_nombre,
      fecha: fechaDe("8"),
      markdown: tablaDeDecisiones(rev),
    };
    const archivoTabla = formato === "pdf" ? await generarPdf(datosTabla) : await generarDocx(datosTabla);
    return descarga(archivoTabla, formato === "pdf" ? "application/pdf" : WORD, nombreArchivo(datosTabla, formato));
  }

  // Qué texto se baja y cómo se llama.
  let parte: DatosExport["parte"];
  let origen: "9A" | "9B" | "11";
  if (pedida === "anexo") {
    parte = "anexo";
    origen = "9B";
  } else if (pedida === "borrador") {
    parte = "borrador";
    origen = "9A";
  } else if (vigente("11") || (ctx.puedeCoordinar && paso("11")?.resultado)) {
    parte = "conclusion";
    origen = "11";
  } else if (ctx.puedeCoordinar || esRevisora) {
    // Todavía no hay versión corregida: lo que se puede bajar es el borrador.
    parte = "borrador";
    origen = "9A";
  } else {
    return NextResponse.json({ error: "Todavía no hay un documento para descargar." }, { status: 404 });
  }

  const p = paso(origen);
  const aprobado = vigente(origen);
  // Quien no coordina: la versión final aprobada, o el borrador aprobado si es revisora.
  if (!p?.resultado || (!ctx.puedeCoordinar && !(aprobado && (origen === "11" || (origen === "9A" && esRevisora))))) {
    return NextResponse.json({ error: "Todavía no hay un documento para descargar." }, { status: 404 });
  }

  const datos: DatosExport = {
    titulo: base.corrida.titulo,
    subtitulo: aprobado ? base.dimension.nombre : `${base.dimension.nombre} · BORRADOR sin aprobar`,
    parte,
    responsable: base.corrida.responsable_nombre,
    fecha: fechaDe(origen),
    markdown: origen === "11" ? partesDe11(p.resultado).version : p.resultado,
  };
  const archivo = formato === "pdf" ? await generarPdf(datos) : await generarDocx(datos);
  return descarga(archivo, formato === "pdf" ? "application/pdf" : WORD, nombreArchivo(datos, formato));
}

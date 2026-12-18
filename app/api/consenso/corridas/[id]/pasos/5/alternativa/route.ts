import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import { esSinPreguntas } from "@/lib/consenso/pasos";
import { SIN_PREGUNTAS } from "@/lib/consenso/prompts";
import { extraerDeArchivo, extraerDeLink } from "@/lib/extract";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export const maxDuration = 300;

// Alternativas al paso 5 cuando las preguntas generadas no se trabajaron con el equipo:
//  · { modo: "sin_preguntas" }: no se usan preguntas; el paso 7 saca las respuestas directo
//    de la transcripción de la reunión. El paso queda aprobado.
//  · { modo: "propias", texto | link | archivo }: la responsable carga sus propias preguntas.
//    Quedan como resultado del paso 5, por revisar, para aprobarlas.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede modificar los pasos." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  let modo = "";
  let texto = "";
  let link = "";
  let archivo: File | null = null;
  let agregar = false;
  try {
    if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const form = await request.formData();
      modo = String(form.get("modo") ?? "");
      texto = String(form.get("texto") ?? "");
      link = String(form.get("link") ?? "").trim();
      archivo = (form.get("archivo") as File | null) ?? null;
      agregar = String(form.get("accion") ?? "") === "agregar";
    } else {
      const b = await request.json();
      modo = String(b.modo ?? "");
    }
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  if (modo !== "sin_preguntas" && modo !== "propias") {
    return NextResponse.json({ error: "Opción no válida." }, { status: 400 });
  }

  const admin = crearClienteAdmin();
  const { data: previo } = await admin
    .from("consenso_pasos")
    .select("subpaso, estado, desactualizado, resultado")
    .eq("corrida_id", id)
    .in("subpaso", ["1A", "5"]);
  const p1A = (previo ?? []).find((p) => p.subpaso === "1A");
  const p5 = (previo ?? []).find((p) => p.subpaso === "5");
  if (!p1A || p1A.estado !== "aprobado" || p1A.desactualizado) {
    return NextResponse.json({ error: "Primero hay que aprobar el paso 1A (lista de tópicos)." }, { status: 409 });
  }
  if (p5?.estado === "corriendo") {
    return NextResponse.json({ error: "El paso 5 se está corriendo. Espera a que termine." }, { status: 409 });
  }

  let resultado = SIN_PREGUNTAS;
  let estado: "aprobado" | "por_revisar" = "aprobado";
  if (modo === "propias") {
    try {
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
    texto = texto.trim().slice(0, 300000);
    if (texto.length < 10) {
      return NextResponse.json({ error: "Pega tus preguntas, sube un archivo o pega un link." }, { status: 400 });
    }
    const hayGeneradas = !!p5?.resultado?.trim() && !esSinPreguntas(p5.resultado);
    resultado =
      agregar && hayGeneradas
        ? `${p5!.resultado!.trim()}\n\n## Preguntas detonadoras añadidas por la responsable\n\n${texto}`
        : `## Preguntas orientadoras (cargadas por la responsable)\n\n${texto}`;
    estado = "por_revisar";
  }

  const ahora = new Date().toISOString();
  const { error } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: "5",
      numero: 5,
      resultado,
      estado,
      truncado: false,
      desactualizado: false,
      error: null,
      modelo: null,
      tokens_entrada: 0,
      tokens_salida: 0,
      revisado_por: estado === "aprobado" ? ctx.sesion.user.id : null,
      revisado_en: estado === "aprobado" ? ahora : null,
      updated_at: ahora,
    },
    { onConflict: "corrida_id,subpaso" }
  );
  if (error) return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
  await marcarSiguientesDesactualizados(admin, id, "5");
  return NextResponse.json({ ok: true, estado });
}

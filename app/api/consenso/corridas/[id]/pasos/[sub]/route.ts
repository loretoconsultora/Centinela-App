import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { avisarBorradorListo, avisarCorridaCompletada } from "@/lib/consenso/avisos";
import { asegurarPaso10, cargarCorrida, marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import { PASOS_POR_ID, esSubpaso } from "@/lib/consenso/pasos";
import { leerRevision, pendientesDeRevision } from "@/lib/consenso/revision";
import { crearClienteAdmin } from "@/lib/supabase/admin";
import { guardarHallazgos } from "@/lib/sistemas/servidor";

export const maxDuration = 300;

// Edita el resultado o las notas de un paso, lo aprueba o lo reabre.
// Cuerpo: { resultado?: string, notas?: string, accion?: "aprobar" | "reabrir" }
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; sub: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede modificar los pasos." }, { status: 403 });
  }
  const { id, sub } = await params;
  if (!UUID_RE.test(id) || !esSubpaso(sub)) {
    return NextResponse.json({ error: "Paso no encontrado." }, { status: 404 });
  }
  let b: { resultado?: unknown; notas?: unknown; accion?: unknown };
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }

  const admin = crearClienteAdmin();
  if (sub === "10") await asegurarPaso10(admin, id);
  const { data: paso } = await admin
    .from("consenso_pasos")
    .select("*")
    .eq("corrida_id", id)
    .eq("subpaso", sub)
    .maybeSingle();
  if (!paso) return NextResponse.json({ error: "Este paso todavía no se ha corrido." }, { status: 404 });
  if (paso.estado === "corriendo") {
    return NextResponse.json({ error: "El paso se está corriendo. Espera a que termine." }, { status: 409 });
  }

  const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() };
  let invalidarSiguientes = false;

  if (typeof b.notas === "string") cambios.notas = b.notas.slice(0, 20000);

  if (typeof b.resultado === "string") {
    const nuevo = b.resultado.slice(0, 400000);
    if (nuevo.trim().length === 0) {
      return NextResponse.json({ error: "El resultado no puede quedar vacío." }, { status: 400 });
    }
    // El paso 8 se guarda como JSON de la tabla de revisión: se valida la forma.
    if (sub === "8" && !leerRevision(nuevo)) {
      return NextResponse.json({ error: "La tabla de revisión no tiene un formato válido." }, { status: 400 });
    }
    if (nuevo !== paso.resultado) {
      cambios.resultado = nuevo;
      cambios.truncado = false; // quien edita a mano se hace cargo del contenido
      if (paso.estado === "aprobado") cambios.estado = "por_revisar";
      invalidarSiguientes = true;
    }
  }

  if (b.accion === "aprobar") {
    const resultadoFinal = (cambios.resultado as string | undefined) ?? paso.resultado;
    if (!resultadoFinal) return NextResponse.json({ error: "No hay resultado que aprobar." }, { status: 400 });
    if (sub === "8") {
      const rev = leerRevision(resultadoFinal);
      const faltas = rev ? pendientesDeRevision(rev) : ["La tabla de revisión no es válida."];
      if (faltas.length > 0) {
        return NextResponse.json(
          { error: `Falta completar la revisión. ${faltas.slice(0, 3).join(" ")}${faltas.length > 3 ? ` (y ${faltas.length - 3} más)` : ""}` },
          { status: 400 }
        );
      }
    }
    if ((cambios.truncado ?? paso.truncado) === true) {
      return NextResponse.json(
        { error: "El resultado se cortó por longitud. Vuelve a correr el paso o complétalo a mano antes de aprobar." },
        { status: 400 }
      );
    }
    const { data: previos } = await admin
      .from("consenso_pasos")
      .select("subpaso, estado, desactualizado")
      .eq("corrida_id", id)
      .in("subpaso", PASOS_POR_ID[sub].requiere);
    for (const req of PASOS_POR_ID[sub].requiere) {
      const p = (previos ?? []).find((x) => x.subpaso === req);
      if (!p || p.estado !== "aprobado" || p.desactualizado) {
        return NextResponse.json(
          { error: `Primero hay que aprobar el paso ${req} (${PASOS_POR_ID[req].titulo}).` },
          { status: 409 }
        );
      }
    }
    cambios.estado = "aprobado";
    cambios.desactualizado = false;
    cambios.revisado_por = ctx.sesion.user.id;
    cambios.revisado_en = new Date().toISOString();
  } else if (b.accion === "reabrir") {
    if (paso.estado === "aprobado") {
      cambios.estado = "por_revisar";
      invalidarSiguientes = true;
    }
  }

  const { error } = await admin.from("consenso_pasos").update(cambios).eq("id", paso.id);
  if (error) return NextResponse.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
  if (invalidarSiguientes) await marcarSiguientesDesactualizados(admin, id, sub);
  const recienAprobado = cambios.estado === "aprobado" && !(paso.estado === "aprobado" && !paso.desactualizado);
  // Borrador aprobado: se abre la ronda de comentarios y se avisa a las revisoras.
  if (sub === "9A" && recienAprobado) {
    await asegurarPaso10(admin, id);
    const base = await cargarCorrida(admin, id);
    if (base) await avisarBorradorListo(admin, base.corrida, base.corrida.revisores ?? [], ctx.sesion.user.id);
  }
  // Anexo aprobado: los requerimientos no curriculares pasan al Almacén de Viabilidad.
  if (sub === "9B" && recienAprobado) {
    const texto = (typeof cambios.resultado === "string" ? cambios.resultado : paso.resultado) as string | null;
    if (texto) {
      await guardarHallazgos(admin, {
        sistema: "s3",
        origen: "Paso 9B · requerimientos no curriculares",
        corridaRef: id,
        texto,
        usuario: ctx.sesion.user.id,
      });
    }
  }
  // Versión corregida aprobada: la corrida queda completa.
  if (sub === "11" && recienAprobado) {
    const base = await cargarCorrida(admin, id);
    if (base) await avisarCorridaCompletada(admin, base.corrida, ctx.sesion.user.id);
  }
  return NextResponse.json({ ok: true });
}

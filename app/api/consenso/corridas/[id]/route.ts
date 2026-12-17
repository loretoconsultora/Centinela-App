import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { avisarBorradorListo } from "@/lib/consenso/avisos";
import { borradorAprobado, cargarDetalle, detalleParaLector } from "@/lib/consenso/datos";
import { crearClienteAdmin } from "@/lib/supabase/admin";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  const detalle = await cargarDetalle(crearClienteAdmin(), id, ctx.puedeCoordinar);
  if (!detalle) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  if (ctx.puedeCoordinar) return NextResponse.json(detalle);

  // Quien no es núcleo ni administradora solo ve la versión final; si fue
  // elegida como revisora, también el borrador para comentar.
  const lector = detalleParaLector(detalle, ctx.sesion.user.id);
  if (!lector) {
    return NextResponse.json(
      { error: "Esta corrida todavía no tiene una versión para ver." },
      { status: 403 }
    );
  }
  return NextResponse.json(lector);
}

// Cambia quiénes pueden comentar el borrador (paso 10). Cuerpo: { revisores: string[] }
// Si el borrador ya está aprobado, a las personas recién agregadas les llega un aviso.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede elegir a las revisoras." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  let b: { revisores?: unknown };
  try {
    b = await request.json();
  } catch {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  if (!Array.isArray(b.revisores) || b.revisores.some((r) => typeof r !== "string" || !UUID_RE.test(r))) {
    return NextResponse.json({ error: "Lista de revisoras no válida." }, { status: 400 });
  }
  const nuevos = [...new Set(b.revisores as string[])].slice(0, 60);

  const admin = crearClienteAdmin();
  const detalle = await cargarDetalle(admin, id, true);
  if (!detalle) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const { data: activos } = nuevos.length
    ? await admin.from("profiles").select("id").eq("activo", true).in("id", nuevos)
    : { data: [] as { id: string }[] };
  const validos = nuevos.filter((n) => (activos ?? []).some((a) => a.id === n));

  const { error } = await admin.from("consenso_corridas").update({ revisores: validos, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) {
    return NextResponse.json({ error: "No se pudo guardar. ¿Ya se corrió el SQL 09 en Supabase?" }, { status: 500 });
  }
  const antes = detalle.revisores.map((r) => r.id);
  const agregados = validos.filter((v) => !antes.includes(v));
  const paso10 = detalle.pasos.find((p) => p.subpaso === "10");
  if (borradorAprobado(detalle) && paso10?.estado !== "aprobado" && agregados.length > 0) {
    await avisarBorradorListo(admin, detalle.corrida, agregados, ctx.sesion.user.id);
  }
  return NextResponse.json({ ok: true });
}

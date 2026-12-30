import { NextResponse, type NextRequest } from "next/server";
import { sesionAlmacen } from "@/lib/sistemas/almacen";
import { avisar, UUID_RE } from "@/lib/sistemas/servidor";

// Cambia categoría, persona asignada, fecha o «resuelto» de un hallazgo.
// Asignar y clasificar: equipo núcleo. Resolver: Any, Mónica o la persona asignada.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionAlmacen();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Hallazgo no encontrado." }, { status: 404 });
  const { admin, sesion } = ctx;
  const { data: h } = await admin.from("almacen_hallazgos").select("*").eq("id", id).maybeSingle();
  if (!h) return NextResponse.json({ error: "Hallazgo no encontrado." }, { status: 404 });
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const cambios: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if ("categoria_id" in b || "asignado_a" in b || "fecha_compromiso" in b) {
    if (!ctx.nucleo) return NextResponse.json({ error: "Solo el equipo núcleo asigna y clasifica." }, { status: 403 });
    if ("categoria_id" in b) {
      if (b.categoria_id !== null && (typeof b.categoria_id !== "string" || !UUID_RE.test(b.categoria_id))) {
        return NextResponse.json({ error: "Categoría inválida." }, { status: 400 });
      }
      cambios.categoria_id = b.categoria_id;
    }
    if ("asignado_a" in b) {
      if (b.asignado_a !== null && (typeof b.asignado_a !== "string" || !UUID_RE.test(b.asignado_a))) {
        return NextResponse.json({ error: "Persona inválida." }, { status: 400 });
      }
      cambios.asignado_a = b.asignado_a;
    }
    if ("fecha_compromiso" in b) {
      if (b.fecha_compromiso !== null && (typeof b.fecha_compromiso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(b.fecha_compromiso))) {
        return NextResponse.json({ error: "Fecha inválida." }, { status: 400 });
      }
      cambios.fecha_compromiso = b.fecha_compromiso;
    }
  }
  if ("resuelto" in b) {
    const puede = ctx.resuelveTodo || h.asignado_a === sesion.user.id;
    if (!puede) return NextResponse.json({ error: "Lo marcan como resuelto Any, Mónica o la persona asignada." }, { status: 403 });
    cambios.resuelto = !!b.resuelto;
    cambios.resuelto_por = b.resuelto ? sesion.user.id : null;
    cambios.resuelto_en = b.resuelto ? new Date().toISOString() : null;
  }
  const { data, error } = await admin.from("almacen_hallazgos").update(cambios).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  if (typeof cambios.asignado_a === "string" && cambios.asignado_a !== h.asignado_a && cambios.asignado_a !== sesion.user.id) {
    await avisar(admin, [cambios.asignado_a], "almacen_asignado", `📦 Te asignaron un hallazgo del Almacén de Viabilidad: ${h.titulo}`, "/almacen");
  }
  return NextResponse.json({ hallazgo: data });
}

import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { cargarDetalle } from "@/lib/consenso/datos";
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
  return NextResponse.json(detalle);
}

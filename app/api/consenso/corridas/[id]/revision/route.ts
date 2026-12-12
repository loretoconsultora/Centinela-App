import { NextResponse, type NextRequest } from "next/server";
import { sesionConsenso, UUID_RE } from "@/lib/consenso/acceso";
import { marcarSiguientesDesactualizados } from "@/lib/consenso/datos";
import { PASOS_POR_ID, disponibilidad, type EstadoDePaso } from "@/lib/consenso/pasos";
import { escribirRevision, leerRevision, revisionDesdePaso7, tieneAvance } from "@/lib/consenso/revision";
import { crearClienteAdmin } from "@/lib/supabase/admin";

// Paso 8: arma la tabla de revisión a partir del prellenado del paso 7 (no usa
// IA). Si ya había decisiones tomadas, pide confirmar antes de reemplazarlas:
// cuerpo { confirmar: true }.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await sesionConsenso();
  if ("error" in ctx) return ctx.error;
  if (!ctx.puedeCoordinar) {
    return NextResponse.json({ error: "Solo la coordinación puede preparar la revisión." }, { status: 403 });
  }
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });

  let confirmar = false;
  try {
    const b = await request.json();
    confirmar = b?.confirmar === true;
  } catch {
    /* sin cuerpo */
  }

  const admin = crearClienteAdmin();
  const { data: pasos } = await admin.from("consenso_pasos").select("*").eq("corrida_id", id);
  const estados: Record<string, EstadoDePaso> = {};
  for (const p of pasos ?? []) estados[p.subpaso] = { estado: p.estado, desactualizado: p.desactualizado };
  const disp = disponibilidad(PASOS_POR_ID["8"], estados, []);
  if (!disp.puede) return NextResponse.json({ error: disp.motivo }, { status: 409 });

  const paso7 = (pasos ?? []).find((p) => p.subpaso === "7");
  const revision = revisionDesdePaso7(paso7?.resultado ?? "");
  if (!revision) {
    return NextResponse.json(
      { error: "No encontré la tabla de preguntas y respuestas en el paso 7. Revisa el paso 7 (o vuelve a correrlo)." },
      { status: 422 }
    );
  }

  const previo = (pasos ?? []).find((p) => p.subpaso === "8");
  if (!confirmar && tieneAvance(leerRevision(previo?.resultado))) {
    return NextResponse.json(
      { error: "Ya hay decisiones en la revisión. Si la vuelves a generar, se pierden.", requiereConfirmar: true },
      { status: 409 }
    );
  }

  const { error } = await admin.from("consenso_pasos").upsert(
    {
      corrida_id: id,
      subpaso: "8",
      numero: 8,
      resultado: escribirRevision(revision),
      estado: "por_revisar",
      truncado: false,
      desactualizado: false,
      error: null,
      revisado_por: null,
      revisado_en: null,
      corrido_por: ctx.sesion.user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "corrida_id,subpaso" }
  );
  if (error) return NextResponse.json({ error: "No se pudo preparar la revisión." }, { status: 500 });
  await marcarSiguientesDesactualizados(admin, id, "8");
  return NextResponse.json({ ok: true, filas: revision.filas.length });
}

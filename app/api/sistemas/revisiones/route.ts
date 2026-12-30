import { NextResponse, type NextRequest } from "next/server";
import { esAdmin, sesionSistemas, UUID_RE } from "@/lib/sistemas/servidor";

// Revisiones de una corrida: estado de cada revisora, sus comentarios y la
// última versión de cada paso. Lo ve todo el equipo con acceso a Sistemas.
export async function GET(request: NextRequest) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const corrida = request.nextUrl.searchParams.get("corrida");
  if (!corrida || !UUID_RE.test(corrida)) return NextResponse.json({ revisiones: [], versiones: {} });
  const { admin, sesion } = ctx;
  const { data: revisiones, error } = await admin
    .from("sistemas_revisiones")
    .select("*")
    .eq("corrida_id", corrida)
    .order("paso")
    .order("created_at");
  if (error) return NextResponse.json({ revisiones: [], versiones: {}, sinTabla: true });
  const ids = (revisiones ?? []).map((r) => r.id as string);
  const { data: comentarios } = ids.length
    ? await admin.from("sistemas_revision_comentarios").select("*").in("revision_id", ids).order("created_at")
    : { data: [] };
  const { data: versiones } = await admin
    .from("sistemas_paso_versiones")
    .select("paso, version, texto, origen, created_at")
    .eq("corrida_id", corrida)
    .order("version", { ascending: true });
  const porPaso: Record<string, { version: number; texto: string; origen: string; created_at: string }[]> = {};
  for (const v of versiones ?? []) (porPaso[v.paso as string] ??= []).push(v as never);
  return NextResponse.json({
    revisiones: (revisiones ?? []).map((r) => ({
      ...r,
      mia: r.revisora_id === sesion.user.id || esAdmin(sesion),
      comentarios: (comentarios ?? []).filter((c) => c.revision_id === r.id),
    })),
    versiones: porPaso,
  });
}

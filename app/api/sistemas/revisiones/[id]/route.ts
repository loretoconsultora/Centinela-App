import { NextResponse, type NextRequest } from "next/server";
import { PASOS_SISTEMA } from "@/lib/sistemas-pasos";
import { ajustarConComentarios, avisar, esAdmin, nombreDe, sesionSistemas, UUID_RE } from "@/lib/sistemas/servidor";

export const maxDuration = 300;

// Acciones de la revisora: comentar, terminar la revisión (la IA genera la
// versión siguiente con sus comentarios y se le vuelve a avisar) o verificar.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Revisión no encontrada." }, { status: 404 });
  const b = (await request.json().catch(() => ({}))) as { accion?: unknown; texto?: unknown };
  const { admin, sesion } = ctx;
  const { data: rev } = await admin.from("sistemas_revisiones").select("*").eq("id", id).maybeSingle();
  if (!rev) return NextResponse.json({ error: "Revisión no encontrada." }, { status: 404 });
  if (rev.revisora_id !== sesion.user.id && !esAdmin(sesion)) {
    return NextResponse.json({ error: "Esta revisión le toca a otra persona." }, { status: 403 });
  }
  if (rev.estado === "verificada") return NextResponse.json({ error: "Esta revisión ya está verificada." }, { status: 409 });
  if (rev.estado === "ajustando") return NextResponse.json({ error: "La IA está preparando la versión nueva." }, { status: 409 });

  if (b.accion === "comentar") {
    const texto = typeof b.texto === "string" ? b.texto.trim() : "";
    if (!texto) return NextResponse.json({ error: "Escribe el comentario." }, { status: 400 });
    const { error } = await admin.from("sistemas_revision_comentarios").insert({
      revision_id: id,
      ronda: rev.ronda,
      version: rev.version_actual,
      autor_id: sesion.user.id,
      autor_nombre: nombreDe(sesion),
      texto,
    });
    if (error) return NextResponse.json({ error: "No se pudo guardar el comentario." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (b.accion === "verificar") {
    await admin
      .from("sistemas_revisiones")
      .update({ estado: "verificada", verificada_en: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", id);
    return NextResponse.json({ ok: true });
  }

  if (b.accion === "terminar") {
    const { data: coms } = await admin
      .from("sistemas_revision_comentarios")
      .select("texto")
      .eq("revision_id", id)
      .eq("ronda", rev.ronda);
    if (!coms?.length) {
      return NextResponse.json({ error: "No hay comentarios en esta ronda. Si está todo bien, usa Verificar." }, { status: 409 });
    }
    const { data: ultima } = await admin
      .from("sistemas_paso_versiones")
      .select("version, texto")
      .eq("corrida_id", rev.corrida_id)
      .eq("paso", rev.paso)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!ultima) return NextResponse.json({ error: "No se encontró la versión del paso." }, { status: 404 });
    await admin.from("sistemas_revisiones").update({ estado: "ajustando" }).eq("id", id);
    try {
      const titulo = PASOS_SISTEMA[rev.sistema as string]?.find((p) => p.id === rev.paso)?.titulo ?? rev.paso;
      const nuevo = await ajustarConComentarios({
        paso: rev.paso as string,
        titulo,
        texto: ultima.texto as string,
        revisora: rev.revisora_nombre as string,
        alcance: rev.alcance as string,
        comentarios: coms.map((c) => c.texto as string),
      });
      const version = (ultima.version as number) + 1;
      await admin.from("sistemas_paso_versiones").insert({
        corrida_id: rev.corrida_id,
        paso: rev.paso,
        version,
        texto: nuevo,
        origen: "ajuste_ia",
        nota: `Ajuste con los comentarios de ${rev.revisora_nombre}, ronda ${rev.ronda}`,
      });
      // El resultado del paso en la corrida pasa a la versión nueva.
      const { data: corrida } = await admin.from("sistemas_corridas").select("estado").eq("id", rev.corrida_id).maybeSingle();
      const estado = (corrida?.estado ?? {}) as { resultados?: Record<string, { texto: string; aprobado: boolean; fecha?: string; version?: number }> };
      const resultados = { ...(estado.resultados ?? {}) };
      resultados[rev.paso as string] = { ...(resultados[rev.paso as string] ?? { aprobado: true }), texto: nuevo, version };
      await admin
        .from("sistemas_corridas")
        .update({ estado: { ...estado, resultados }, updated_at: new Date().toISOString() })
        .eq("id", rev.corrida_id);
      // Todas las revisiones abiertas del paso pasan a la versión nueva y se les avisa.
      const { data: abiertas } = await admin
        .from("sistemas_revisiones")
        .select("id, revisora_id, ronda")
        .eq("corrida_id", rev.corrida_id)
        .eq("paso", rev.paso)
        .neq("estado", "verificada");
      for (const a of abiertas ?? []) {
        await admin
          .from("sistemas_revisiones")
          .update({
            estado: "pendiente",
            version_actual: version,
            ronda: a.id === id ? (rev.ronda as number) + 1 : a.ronda,
            updated_at: new Date().toISOString(),
          })
          .eq("id", a.id);
        await avisar(
          admin,
          [a.revisora_id as string],
          "sistema_revision",
          `✋ Versión v${version} lista para revisar en ${String(rev.sistema).toUpperCase()}, paso ${rev.paso}.`,
          `/sistemas/${rev.sistema}?revision=${a.id}`,
        );
      }
      return NextResponse.json({ ok: true, version });
    } catch (e) {
      await admin.from("sistemas_revisiones").update({ estado: "pendiente" }).eq("id", id);
      return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo generar la versión nueva." }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
}

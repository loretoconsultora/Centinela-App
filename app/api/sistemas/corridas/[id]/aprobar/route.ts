import { NextResponse, type NextRequest } from "next/server";
import { avisar, guardarHallazgos, PASO_ALMACEN, puedeAprobar, seccionAlmacen, sesionSistemas, UUID_RE } from "@/lib/sistemas/servidor";
import { PASOS_SISTEMA } from "@/lib/sistemas-pasos";

export const maxDuration = 300;

// Aprueba la salida de un paso: guarda la versión, abre la revisión de las
// revisoras de ese paso (con aviso en la campanita) y, si el paso trae el
// almacén de viabilidad, pasa sus hallazgos al Almacén.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await sesionSistemas();
  if ("error" in ctx) return ctx.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const b = (await request.json().catch(() => ({}))) as { paso?: unknown; titulo?: unknown; texto?: unknown };
  if (typeof b.paso !== "string" || typeof b.texto !== "string" || !b.texto.trim()) {
    return NextResponse.json({ error: "Petición inválida." }, { status: 400 });
  }
  const { admin, sesion } = ctx;
  const { data: corrida } = await admin.from("sistemas_corridas").select("id, sistema").eq("id", id).maybeSingle();
  if (!corrida) return NextResponse.json({ error: "Corrida no encontrada." }, { status: 404 });
  const sistema = corrida.sistema as string;
  if (!(await puedeAprobar(admin, sesion, sistema))) {
    return NextResponse.json({ error: "Solo Mónica, como dueña del sistema, o la administradora aprueban cada salida." }, { status: 403 });
  }

  // Versión: si el texto cambió respecto de la última, se guarda como nueva.
  const { data: ultima } = await admin
    .from("sistemas_paso_versiones")
    .select("version, texto")
    .eq("corrida_id", id)
    .eq("paso", b.paso)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();
  let version = (ultima?.version as number | undefined) ?? 0;
  // Un texto que ya fue una versión anterior no se vuelve a guardar (evita
  // regresar a la v1 si el navegador todavía no recibió el ajuste).
  const { data: repetida } = await admin
    .from("sistemas_paso_versiones")
    .select("version")
    .eq("corrida_id", id)
    .eq("paso", b.paso)
    .eq("texto", b.texto)
    .limit(1)
    .maybeSingle();
  if (!ultima || (!repetida && ultima.texto !== b.texto)) {
    version += 1;
    await admin.from("sistemas_paso_versiones").insert({ corrida_id: id, paso: b.paso, version, texto: b.texto, origen: "corrida" });
  }

  // Revisión: una por revisora definida para este paso.
  const { data: defs } = await admin
    .from("sistemas_revisoras")
    .select("perfil_id, nombre, alcance, orden")
    .eq("sistema", sistema)
    .eq("paso", b.paso)
    .order("orden");
  const nuevas: string[] = [];
  for (const d of defs ?? []) {
    const { data: existe } = await admin
      .from("sistemas_revisiones")
      .select("id, estado")
      .eq("corrida_id", id)
      .eq("paso", b.paso)
      .eq("revisora_nombre", d.nombre)
      .maybeSingle();
    if (existe) continue;
    const { data: rev } = await admin
      .from("sistemas_revisiones")
      .insert({
        corrida_id: id,
        sistema,
        paso: b.paso,
        revisora_id: d.perfil_id,
        revisora_nombre: d.nombre,
        alcance: d.alcance,
        version_actual: version,
      })
      .select("id")
      .single();
    if (rev && d.perfil_id) {
      nuevas.push(d.perfil_id as string);
      await avisar(
        admin,
        [d.perfil_id as string],
        "sistema_revision",
        `✋ Revisión pendiente en ${sistema.toUpperCase()}, paso ${b.paso}: ${d.alcance}`,
        `/sistemas/${sistema}?revision=${rev.id}`,
      );
    }
  }

  // Almacén de viabilidad.
  let hallazgos = 0;
  // Cada paso deja su sección «Almacén de viabilidad»; al aprobar el último
  // paso se juntan todas y la IA las clasifica en una sola consulta.
  if (PASO_ALMACEN[sistema] === b.paso) {
    const { data: versiones } = await admin
      .from("sistemas_paso_versiones")
      .select("paso, version, texto")
      .eq("corrida_id", id)
      .order("version", { ascending: false });
    const ultimaPorPaso = new Map<string, string>();
    for (const v of versiones ?? []) if (!ultimaPorPaso.has(v.paso as string)) ultimaPorPaso.set(v.paso as string, v.texto as string);
    ultimaPorPaso.set(b.paso, b.texto);
    const bloques = (PASOS_SISTEMA[sistema] ?? [])
      .map((p) => {
        const texto = ultimaPorPaso.get(p.id);
        const sec = texto ? seccionAlmacen(texto) : "";
        return sec ? `## Paso ${p.id} · ${p.titulo}\n${sec}` : "";
      })
      .filter(Boolean);
    if (bloques.length) {
      hallazgos = await guardarHallazgos(admin, {
        sistema,
        origen: "Compilado al cierre de la corrida",
        corridaRef: id,
        texto: `Junta los hallazgos de todos los pasos en una sola lista, sin repetir los que aparecen en más de un paso. En la fuente indica también el paso de donde sale.\n\n${bloques.join("\n\n")}`,
        usuario: sesion.user.id,
      });
    }
  }
  return NextResponse.json({ ok: true, version, avisadas: nuevas.length, hallazgos });
}

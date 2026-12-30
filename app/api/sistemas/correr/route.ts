import Anthropic from "@anthropic-ai/sdk";
import { NextResponse, type NextRequest } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { puedeUsarApp } from "@/lib/acceso";
import { PASOS_SISTEMA, REGLAS_SISTEMA } from "@/lib/sistemas-pasos";

export const maxDuration = 300;

const MODELO = process.env.SISTEMAS_MODEL || process.env.CENTINELA_MODEL || "claude-opus-5-5";
const MAX_ENTRADA = 1_800_000; // caracteres de documentos por paso (unos 500 mil tokens, dentro del contexto de 1 millón)

interface Cuerpo {
  sistema: string;
  paso: string;
  insumos: { nombre: string; texto: string }[];
  previos: { id: string; titulo: string; texto: string }[];
  notas?: string;
  /** En los pasos que se corren por caso, el caso de esta llamada. */
  caso?: string;
}

// Corre un paso de S1 o S2 y devuelve el texto en streaming.
export async function POST(request: NextRequest) {
  const sesion = await obtenerSesion();
  if (sesion.estado !== "ok") return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  if (!puedeUsarApp(sesion.perfil, "sistemas")) {
    return NextResponse.json({ error: "Tu cuenta no tiene acceso a Sistemas." }, { status: 403 });
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Falta configurar ANTHROPIC_API_KEY en el servidor." }, { status: 500 });

  const cuerpo = (await request.json()) as Cuerpo;
  const def = PASOS_SISTEMA[cuerpo.sistema]?.find((p) => p.id === cuerpo.paso);
  if (!def) return NextResponse.json({ error: "Paso desconocido." }, { status: 400 });
  const sinDocs = def.docs === "ninguno";
  const exigeDocs = !def.docs || def.docs === "todos" || def.docs === "fichas";
  if (exigeDocs && !cuerpo.insumos?.length) return NextResponse.json({ error: "Carga al menos un documento." }, { status: 409 });

  let restante = MAX_ENTRADA;
  const docs = sinDocs
    ? ""
    : (cuerpo.insumos ?? [])
        .map((d) => {
          const t = d.texto.slice(0, Math.max(0, restante));
          restante -= t.length;
          return `<documento nombre="${d.nombre.replace(/"/g, "'")}">\n${t}\n</documento>`;
        })
        .join("\n\n");
  const previos = (cuerpo.previos ?? [])
    .map((p) => `<resultado_paso id="${p.id}" titulo="${p.titulo}">\n${p.texto}\n</resultado_paso>`)
    .join("\n\n");
  const resto = [
    previos ? `# Resultados aprobados de pasos anteriores\n${previos}` : "",
    cuerpo.notas?.trim() ? `# Notas de la persona responsable\n${cuerpo.notas.trim()}` : "",
    `# Paso ${def.id} · ${def.titulo}\n${def.prompt}`,
    cuerpo.caso ? `# Caso de esta corrida\n${cuerpo.caso}. Trabaja solo este caso, con los documentos de arriba.` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  // Los documentos van primero y se guardan en caché una hora: los pasos
  // siguientes de la misma corrida los leen a una fracción del costo.
  // Solo conviene en los pasos que leen todos los documentos (se repiten en
  // cada paso); escribir la caché cuesta el doble, así que no se usa cuando
  // los documentos no se van a volver a leer (por caso o una sola lista).
  const reusa = !def.docs || def.docs === "todos";
  const contenido: Anthropic.TextBlockParam[] = docs && reusa && !cuerpo.caso
    ? [
        { type: "text", text: `# Documentos cargados\n${docs}`, cache_control: { type: "ephemeral", ttl: "1h" } },
        { type: "text", text: resto },
      ]
    : [{ type: "text", text: docs ? `# Documentos cargados\n${docs}\n\n${resto}` : resto }];

  const client = new Anthropic({ apiKey });
  const cod = new TextEncoder();
  const flujo = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const stream = client.messages.stream({
          model: MODELO,
          max_tokens: 24000,
          system: REGLAS_SISTEMA,
          messages: [{ role: "user", content: contenido }],
        });
        stream.on("text", (t) => controller.enqueue(cod.encode(t)));
        await stream.finalMessage();
      } catch (e) {
        controller.enqueue(cod.encode(`\n\n[ERROR] ${e instanceof Error ? e.message : "No se pudo correr el paso."}`));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(flujo, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Avisa en la campanita que una corrida quedó completa (conclusión final
 * aprobada): a todas las personas activas con acceso al módulo, menos a quien
 * la aprobó. Nunca lanza: un aviso que falla no debe impedir la aprobación.
 */
export async function avisarCorridaCompletada(
  admin: SupabaseClient,
  corrida: { id: string; titulo: string; responsable_nombre: string },
  aprobadoPor: string
) {
  try {
    const { data: perfiles } = await admin
      .from("profiles")
      .select("id, roles, apps")
      .eq("activo", true);
    const destinatarias = (perfiles ?? []).filter(
      (p) =>
        p.id !== aprobadoPor &&
        ((p.roles as string[]).includes("administradora") || (p.apps as string[]).includes("consenso_dialogo"))
    );
    if (destinatarias.length === 0) return;
    const mensaje = `✔ Corrida completada: «${corrida.titulo}». Firma: ${corrida.responsable_nombre}.`;
    await admin.from("notificaciones").insert(
      destinatarias.map((p) => ({
        usuario_id: p.id as string,
        corrida_id: corrida.id,
        vista: "revisora_nucleo" as const,
        tipo: "consenso_completada" as const,
        mensaje,
      }))
    );
  } catch {
    /* sin SQL 08 o sin conexión: se omite el aviso */
  }
}

/**
 * Avisa en la campanita a las personas elegidas como revisoras que ya hay un
 * borrador para comentar (paso 9 aprobado). Nunca lanza.
 */
export async function avisarBorradorListo(
  admin: SupabaseClient,
  corrida: { id: string; titulo: string; responsable_nombre: string },
  revisoresIds: string[],
  aprobadoPor: string
) {
  try {
    const ids = revisoresIds.filter((id) => id !== aprobadoPor);
    if (ids.length === 0) return;
    const mensaje = `📝 Hay un borrador para comentar: «${corrida.titulo}». Responsable: ${corrida.responsable_nombre}.`;
    await admin.from("notificaciones").insert(
      ids.map((id) => ({
        usuario_id: id,
        corrida_id: corrida.id,
        vista: "revisora_nucleo" as const,
        tipo: "consenso_borrador" as const,
        mensaje,
      }))
    );
  } catch {
    /* sin SQL 09 o sin conexión: se omite el aviso */
  }
}

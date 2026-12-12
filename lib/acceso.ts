import type { AppId } from "./apps";
import type { PerfilPublico } from "./roles";

/**
 * ¿Esta persona puede usar esta aplicación? Las administradoras ven todas;
 * el resto, solo las que tiene habilitadas en su perfil (profiles.apps).
 * Es la única regla de acceso por aplicación: se usa en el home, en cada
 * página de aplicación y en cada ruta de API.
 */
export function puedeUsarApp(
  perfil: Pick<PerfilPublico, "roles" | "apps">,
  app: AppId
): boolean {
  return perfil.roles.includes("administradora") || perfil.apps.includes(app);
}

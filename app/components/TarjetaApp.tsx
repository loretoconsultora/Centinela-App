import Link from "next/link";
import { Logo } from "@/app/components/Logo";
import { ESTADO_APP_LABEL, type EstadoApp } from "@/lib/apps";

// Card de una aplicación (o de un sistema) del home. Centinela lleva su logo;
// el resto, una inicial con los colores de la bandera.
export function TarjetaApp({
  href,
  nombre,
  descripcion,
  estado,
  conLogo,
}: {
  href: string;
  nombre: string;
  descripcion: string;
  estado: EstadoApp;
  conLogo?: boolean;
}) {
  return (
    <Link
      href={href}
      className="card card-lg p-6 flex flex-col gap-4 hover:border-foreground transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground"
    >
      <div className="flex items-start justify-between gap-3">
        {conLogo ? (
          <Logo size={44} />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-surface border border-border text-lg font-semibold text-foreground"
          >
            {nombre.charAt(0).toUpperCase()}
          </span>
        )}
        <span
          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
            estado === "activa" || estado === "por_correr"
              ? "border-border bg-surface text-verde"
              : "border-border bg-surface text-[#8a6d00]"
          }`}
        >
          {ESTADO_APP_LABEL[estado]}
        </span>
      </div>
      <div>
        <h2 className="text-base font-semibold tracking-tight text-foreground">{nombre}</h2>
        <p className="text-sm text-foreground-muted mt-1">{descripcion}</p>
      </div>
    </Link>
  );
}

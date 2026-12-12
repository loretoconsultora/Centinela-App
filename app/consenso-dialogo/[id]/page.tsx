import { Suspense } from "react";
import { CorridaVista } from "@/app/consenso-dialogo/CorridaVista";

// Con Cache Components, leer params exige un límite de Suspense.
async function Contenido({ params }: { params: PageProps<"/consenso-dialogo/[id]">["params"] }) {
  const { id } = await params;
  return <CorridaVista id={id} />;
}

export default function CorridaPage({ params }: PageProps<"/consenso-dialogo/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <p className="text-sm text-foreground-muted">Cargando…</p>
        </div>
      }
    >
      <Contenido params={params} />
    </Suspense>
  );
}

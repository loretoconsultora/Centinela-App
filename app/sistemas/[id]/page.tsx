import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SistemaVista } from "@/app/sistemas/SistemaVista";
import { sistemaPorId } from "@/lib/sistemas";

// Con Cache Components, leer params exige un límite de Suspense.
async function Contenido({ params }: { params: PageProps<"/sistemas/[id]">["params"] }) {
  const { id } = await params;
  const sistema = sistemaPorId(id);
  if (!sistema) notFound();
  return <SistemaVista sistema={sistema} />;
}

export default function SistemaPage({ params }: PageProps<"/sistemas/[id]">) {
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

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Centinela - App de Revisión Interna",
  description:
    "Centinela — herramienta de revisión de alineación curricular para Venezuela Tierra de Gracia.",
};

export default function CentinelaLayout({ children }: { children: React.ReactNode }) {
  return children;
}

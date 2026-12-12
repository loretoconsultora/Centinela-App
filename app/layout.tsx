import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plataforma de trabajo · Venezuela, Tierra de Gracia",
  description:
    "Plataforma de trabajo del proyecto Venezuela, Tierra de Gracia: Centinela, metodología de consenso y diálogo y los sistemas de VTG.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  );
}

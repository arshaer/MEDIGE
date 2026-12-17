import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MEDIGE · Il tuo studio, finalmente connesso",
  description: "Piattaforma personale per trasformare il programma d'esame in un percorso chiaro."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="it"><body>{children}</body></html>;
}

import "./studio.css";
import "./security.css";

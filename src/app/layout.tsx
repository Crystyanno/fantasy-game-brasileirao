import type { Metadata, Viewport } from "next";
import { GameNav } from "@/components/game-nav";
import { OfflineNotice } from "@/components/offline-notice";
import { site } from "@/config/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
  appleWebApp: { title: site.shortName },
  // Ambiente de desenvolvimento: não deve ser indexado por buscadores.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  // Usa a tela toda; globals.css desvia do recorte e da barra do aparelho.
  viewportFit: "cover",
  // As mesmas cores de fundo de globals.css.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f6f4" },
    { media: "(prefers-color-scheme: dark)", color: "#101512" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="manifest" href="/app.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>
        <GameNav />
        {children}
        <OfflineNotice />
      </body>
    </html>
  );
}

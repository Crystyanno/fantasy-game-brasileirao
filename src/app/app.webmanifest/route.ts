import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/**
 * Dados da instalação do site como aplicativo. Não usa o arquivo especial
 * manifest.ts porque ele não permite pedir o manifesto com cookies, o que é
 * necessário enquanto o site de teste fica atrás do login da Vercel.
 */
const manifest: MetadataRoute.Manifest = {
  id: "/",
  name: site.name,
  short_name: site.shortName,
  description: site.description,
  lang: "pt-BR",
  start_url: "/time",
  scope: "/",
  display: "standalone",
  background_color: site.color,
  theme_color: site.color,
  // O desenho fica na área central, então serve também para ícones recortados.
  icons: [192, 512].flatMap((size) =>
    (["any", "maskable"] as const).map((purpose) => ({
      src: `/icones/icone-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose,
    })),
  ),
};

export function GET() {
  return Response.json(manifest, {
    headers: { "Content-Type": "application/manifest+json" },
  });
}

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import { site } from "@/config/site";

describe("página inicial", () => {
  const html = renderToStaticMarkup(<Home />);

  it("mostra o nome provisório do projeto como título", () => {
    expect(html).toContain(`<h1>${site.name}</h1>`);
  });

  it("avisa que o jogo ainda não está disponível", () => {
    expect(html).toContain("ainda não estão disponíveis");
  });
});

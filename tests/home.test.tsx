import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import { site } from "@/config/site";
import { BUDGET } from "@/domain/lineup/rules";

describe("página inicial", () => {
  const html = renderToStaticMarkup(<Home />);

  it("mostra o nome provisório do projeto como título", () => {
    expect(html).toContain(`<h1>${site.name}</h1>`);
  });

  it("avisa que os dados são fictícios", () => {
    expect(html).toContain("dados fictícios");
  });

  it("explica o jogo em três passos, com o orçamento em vigor", () => {
    expect(html.match(/<h3>/g)).toHaveLength(3);
    expect(html).toContain(`${BUDGET / 100} moedas virtuais`);
  });

  it("leva ao time, ao cadastro e aos textos legais", () => {
    for (const path of ["/time", "/cadastro", "/termos", "/privacidade"]) {
      expect(html).toContain(`href="${path}"`);
    }
  });
});

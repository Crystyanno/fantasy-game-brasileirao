import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LineupBuilder } from "@/components/lineup-builder";
import type { Position } from "@/domain/lineup/rules";
import type { MarketEntry } from "@/lib/market";

vi.mock("@/app/time/actions", () => ({ saveLineup: vi.fn() }));

const POSITIONS: Position[] = [
  "goalkeeper",
  ...Array<Position>(5).fill("defender"),
  ...Array<Position>(5).fill("midfielder"),
  ...Array<Position>(3).fill("forward"),
  "coach",
];
const market: MarketEntry[] = POSITIONS.map((position, index) => ({
  id: index + 1, position, name: `Atleta ${index + 1}`, club: "Clube Fictício", price: 500, isSynthetic: true,
}));
// 4-3-3 completo: goleiro 1, defensores 2 a 5, meias 7 a 9, atacantes 12 a 14, técnico 15.
const lineup = {
  formation: "4-3-3" as const,
  starters: [1, 2, 3, 4, 5, 7, 8, 9, 12, 13, 14],
  coach: 15,
  reserves: [6],
  captain: 12,
};
const saved = { ...lineup, savedAt: "2026-12-24T20:22:00Z" };

const render = (props: Partial<ComponentProps<typeof LineupBuilder>>) =>
  renderToStaticMarkup(
    <LineupBuilder roundId={1} roundNumber={2} market={market} saved={null} suggestion={null} {...props} />,
  );
const count = (html: string, text: string) => html.split(text).length - 1;

describe("time no campo", () => {
  it("sem time, mostra as 11 vagas, o técnico e 4 reservas, e não deixa salvar", () => {
    const html = render({});
    expect(count(html, 'class="vaga vazia"')).toBe(16);
    expect(html).toMatch(/<button type="submit" disabled=""/);
    expect(html).toContain("Faltam 3 ajustes para salvar.");
  });

  it("com o time salvo, mostra atletas, capitão, custo e quando foi salvo", () => {
    const html = render({ saved });
    expect(count(html, 'class="vaga"')).toBe(13);
    expect(count(html, 'class="vaga vazia"')).toBe(3);
    expect(html.match(/class="faixa".*?class="nome">([^<]+)/)?.[1]).toBe("Atleta 12");
    expect(html).toContain("<dd>60,00</dd>");
    expect(html).toContain("<dd>40,00</dd>");
    expect(html).toContain("Salva em 24/12/2026, 17:22.");
    expect(html).not.toContain('disabled=""');
  });

  it("o time da rodada anterior aparece como não salvo", () => {
    const html = render({ suggestion: { roundNumber: 1, lineup, removed: 1 } });
    expect(html).toContain("Ainda não vale.");
    expect(html).toContain("Um atleta saiu do mercado");
    expect(html).toContain("Alterações ainda não salvas.");
  });

  it("mostra quem sobra quando a formação tem menos vagas", () => {
    const html = render({ saved: { ...saved, formation: "3-4-3" } });
    expect(html).toContain("Defensor: 4 de 3. Remova 1.");
    expect(html).toMatch(/<button type="submit" disabled=""/);
  });

  it("avisa que os dados são fictícios", () => {
    expect(render({})).toContain("Dados fictícios.");
  });
});

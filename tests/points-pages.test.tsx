import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MyPlace } from "@/components/my-place";
import { TeamPoints } from "@/components/team-points";
import type { PointSlot, RoundPoints } from "@/lib/scores";

const slot = (athleteId: number, change: Partial<PointSlot> = {}): PointSlot => ({
  athleteId, name: `Atleta ${athleteId}`, position: "midfielder", role: "starter", reason: "played",
  points: 0, isCaptain: false, reserve: null, lines: [], ...change,
});
const render = (change: Partial<RoundPoints>) =>
  renderToStaticMarkup(
    <TeamPoints
      roundNumber={1}
      points={{ total: 0, captainBonus: 0, captainPlayed: false, slots: [], ...change }}
    />,
  );
const names = (html: string) => [...html.matchAll(/<strong>([^<]+)/g)].map((match) => match[1]);

describe("pontos do time", () => {
  it("separa quem jogou, do maior para o menor, de quem não pontuou", () => {
    const html = render({
      slots: [
        slot(1, { reason: "did_not_play" }),
        slot(2, { points: -200 }),
        slot(3, { points: 900 }),
        slot(4, { reason: "postponed" }),
        slot(5, { points: 100, reason: "replaced_by_reserve", reserve: { id: 9, name: "Reserva 9" } }),
      ],
    });
    expect(names(html)).toEqual(["Atleta 3", "Atleta 5", "Atleta 2", "Atleta 1", "Atleta 4"]);
    expect(html).toContain("Quem jogou (3)");
    expect(html).toContain("Quem não jogou (2)");
    expect(html).toContain("entrou o reserva: Reserva 9");
  });

  it("mostra o total e separa o bônus do capitão", () => {
    const html = render({
      total: 1500, captainBonus: 500, captainPlayed: true,
      slots: [slot(1, { points: 1000, isCaptain: true })],
    });
    expect(html).toContain("15,00 <span>pontos</span>");
    expect(html).toContain("Atletas: 10,00 · Bônus do capitão, Atleta 1: 5,00");
    expect(html).toContain("Atleta 1</strong> (capitão)");
  });

  it("explica quando o capitão não jogou e quando ninguém jogou", () => {
    const html = render({ slots: [slot(1, { reason: "did_not_play", isCaptain: true })] });
    expect(html).toContain("O capitão não jogou");
    expect(html).toContain("Ninguém da sua escalação entrou em campo.");
  });

  it("abre os lances só de quem tem lances", () => {
    const html = render({
      slots: [
        slot(1, { points: 1600, lines: [{ rule: "goal", quantity: 2, points: 1600, note: null }] as PointSlot["lines"] }),
        slot(2),
      ],
    });
    expect(html.match(/<details>/g)).toHaveLength(1);
    expect(html).toMatch(/\(2x\)<\/span><span class="numero">16,00/);
  });
});

describe("sua posição", () => {
  const rows = [
    { place: 1, team_name: "Outro", points: 2000, is_me: false },
    { place: 2, team_name: "Meu", points: 1100, is_me: true },
  ];

  it("mostra o próprio time em cada ranking em que ele está", () => {
    const html = renderToStaticMarkup(
      <MyPlace rankings={[{ label: "Temporada", rows }, { label: "Rodada 2", rows: rows.slice(0, 1) }]} />,
    );
    expect(html).toContain("Meu");
    expect(html).toContain("2º</span> de 2 times");
    expect(html).toContain("11,00 pontos");
    expect(html).not.toContain("Rodada 2");
    expect(html).not.toContain("Outro");
  });

  it("não aparece para quem ainda não pontuou", () => {
    expect(renderToStaticMarkup(<MyPlace rankings={[{ label: "Temporada", rows: [] }]} />)).toBe("");
  });
});

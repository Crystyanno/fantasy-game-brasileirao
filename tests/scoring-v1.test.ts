import { describe, expect, it } from "vitest";
import { scoreLineup, type Participation, type ScoredLineup } from "@/domain/scoring/lineup";
import { RULESET_V1 } from "@/domain/scoring/regulamento";
import { assertValidRuleset } from "@/domain/scoring/ruleset";
import { scoreAthletes } from "@/domain/scoring/score";
import type { Athlete, MatchEvent, Ruleset } from "@/domain/scoring/types";

const base = { revision: 1, status: "valid", matchId: "m1", quantity: 1 } as const;
const athletes: Athlete[] = [
  { id: "gk", position: "goalkeeper" },
  { id: "def", position: "defender" },
  { id: "mid", position: "midfielder" },
  { id: "coach", position: "coach" },
];
const total = (id: string, events: MatchEvent[], rules: Ruleset = RULESET_V1) =>
  scoreAthletes(athletes, events, rules).find((s) => s.athleteId === id)!.total;

describe("regulamento versão 1", () => {
  it("é válido e tem os valores decididos", () => {
    expect(() => assertValidRuleset(RULESET_V1)).not.toThrow();
    expect(RULESET_V1.captainPercent).toBe(150);
    expect(RULESET_V1.coach).toEqual({ win: 600, draw: 200, loss: -100 });
    expect(RULESET_V1.cleanSheetMinMinutes).toBe(60);
    expect(RULESET_V1.points.goal.goalkeeper).toBe(1000);
    expect(RULESET_V1.points.shot_off_target.forward).toBe(0);
    expect(RULESET_V1.points.clean_sheet).toEqual({ goalkeeper: 300, defender: 300, midfielder: 0, forward: 0 });
  });

  it("recusa técnico com valor fracionário e minutos fora do intervalo", () => {
    expect(() => assertValidRuleset({ ...RULESET_V1, coach: { win: 605, draw: 200, loss: -100 } })).toThrow("técnico");
    expect(() => assertValidRuleset({ ...RULESET_V1, cleanSheetMinMinutes: 0 })).toThrow("minutos");
  });
});

describe("técnico", () => {
  it.each([
    ["win", 600],
    ["draw", 200],
    ["loss", -100],
  ] as const)("resultado %s vale %i centésimos", (outcome, points) => {
    expect(total("coach", [{ ...base, id: "r", athleteId: "coach", type: "match_result", outcome }])).toBe(points);
  });

  it("recusa lance de jogador atribuído ao técnico e resultado atribuído a jogador", () => {
    expect(() => total("coach", [{ ...base, id: "g", athleteId: "coach", type: "goal" }])).toThrow("técnico");
    expect(() =>
      total("mid", [{ ...base, id: "r", athleteId: "mid", type: "match_result", outcome: "win" }]),
    ).toThrow("só para o técnico");
  });

  it("exige pontos de técnico no regulamento", () => {
    const withoutCoach: Ruleset = { ...RULESET_V1, coach: undefined };
    expect(() =>
      total("coach", [{ ...base, id: "r", athleteId: "coach", type: "match_result", outcome: "win" }], withoutCoach),
    ).toThrow("sem pontos para o técnico");
  });

  it("recusa quantidade diferente de 1", () => {
    expect(() =>
      total("coach", [{ ...base, id: "r", athleteId: "coach", type: "match_result", outcome: "win", quantity: 2 }]),
    ).toThrow("quantidade");
  });
});

describe("jogo sem sofrer gol", () => {
  const cleanSheet = (minutes?: number): MatchEvent => ({ ...base, id: "c", athleteId: "def", type: "clean_sheet", minutes });

  it("vale +3 com 60 minutos ou mais", () => {
    expect(total("def", [cleanSheet(60)])).toBe(300);
    expect(total("def", [cleanSheet(90)])).toBe(300);
  });

  it("vale zero com menos de 60 minutos, com a justificativa registrada", () => {
    const [score] = scoreAthletes(athletes, [cleanSheet(59)], RULESET_V1).filter((s) => s.athleteId === "def");
    expect(score.total).toBe(0);
    expect(score.lines[0].note).toBe("too_few_minutes");
  });

  it("exige os minutos quando o regulamento tem mínimo", () => {
    expect(() => total("def", [cleanSheet()])).toThrow("sem os minutos");
    expect(() => total("def", [cleanSheet(0)])).toThrow("minutos inválidos");
  });

  it("meia não ganha pontos por jogo sem sofrer gol", () => {
    expect(total("mid", [{ ...base, id: "c", athleteId: "mid", type: "clean_sheet", minutes: 90 }])).toBe(0);
  });
});

describe("lances que poderiam contar duas vezes", () => {
  it("segundo amarelo vale só o vermelho", () => {
    expect(
      total("mid", [
        { ...base, id: "a", athleteId: "mid", type: "yellow_card" },
        { ...base, id: "v", athleteId: "mid", type: "red_card", cause: "second_yellow" },
      ]),
    ).toBe(-500);
  });

  it("pênalti defendido vale +7, e o pênalti perdido -4 sem contar como finalização", () => {
    expect(total("gk", [{ ...base, id: "p", athleteId: "gk", type: "penalty_saved" }])).toBe(700);
    expect(
      total("mid", [{ ...base, id: "p", athleteId: "mid", type: "penalty_missed", outcome: "saved" }]),
    ).toBe(-400);
  });
});

describe("pontuação da escalação", () => {
  const lineup: ScoredLineup = {
    starters: [
      { id: "g1", position: "goalkeeper" },
      { id: "d1", position: "defender" },
      { id: "d2", position: "defender" },
      { id: "f1", position: "forward" },
    ],
    coach: "c1",
    reserves: [
      { id: "g2", position: "goalkeeper" },
      { id: "d3", position: "defender" },
    ],
    captain: "f1",
  };
  const pts: Record<string, number> = { g1: 200, d1: 300, d2: 100, f1: 800, c1: 600, g2: 400, d3: 500 };
  const run = (status: Record<string, Participation> = {}, l: ScoredLineup = lineup) =>
    scoreLineup(l, (id) => pts[id], (id) => status[id] ?? "played", 150);

  it("soma titulares, técnico e bônus de 1,5x do capitão", () => {
    const result = run();
    expect(result.captainBonus).toBe(400);
    expect(result.total).toBe(200 + 300 + 100 + 800 + 600 + 400);
    expect(result.slots.every((s) => s.reason === "played")).toBe(true);
  });

  it("o bônus também multiplica pontos negativos", () => {
    const result = scoreLineup(lineup, (id) => (id === "f1" ? -200 : 0), () => "played", 150);
    expect(result.captainBonus).toBe(-100);
    expect(result.total).toBe(-300);
  });

  it("o reserva entra no lugar do titular da mesma posição que não jogou", () => {
    const result = run({ d1: "did_not_play" });
    const slot = result.slots.find((s) => s.athleteId === "d1")!;
    expect(slot).toMatchObject({ countedId: "d3", reason: "replaced_by_reserve", points: 500 });
    expect(result.total).toBe(200 + 500 + 100 + 800 + 600 + 400);
  });

  it("um reserva cobre só um titular", () => {
    const result = run({ d1: "did_not_play", d2: "did_not_play" });
    expect(result.slots.filter((s) => s.reason === "replaced_by_reserve")).toHaveLength(1);
    expect(result.slots.find((s) => s.athleteId === "d2")).toMatchObject({ reason: "did_not_play", points: 0 });
  });

  it("o reserva que também não jogou não entra", () => {
    const result = run({ d1: "did_not_play", d3: "did_not_play" });
    expect(result.slots.find((s) => s.athleteId === "d1")).toMatchObject({ countedId: null, points: 0 });
  });

  it("em jogo adiado o titular vale zero e o reserva não entra", () => {
    const result = run({ g1: "postponed" });
    expect(result.slots.find((s) => s.athleteId === "g1")).toMatchObject({ reason: "postponed", countedId: null, points: 0 });
  });

  it("o técnico de jogo adiado vale zero e não tem reserva", () => {
    expect(run({ c1: "postponed" }).slots.find((s) => s.role === "coach")).toMatchObject({ points: 0, reason: "postponed" });
  });

  it("capitão que não jogou perde o bônus, e o reserva entra sem 1,5x", () => {
    const withForward: ScoredLineup = { ...lineup, reserves: [...lineup.reserves, { id: "f2", position: "forward" }] };
    pts.f2 = 900;
    const result = run({ f1: "did_not_play" }, withForward);
    expect(result.captainPlayed).toBe(false);
    expect(result.captainBonus).toBe(0);
    expect(result.slots.find((s) => s.athleteId === "f1")).toMatchObject({ countedId: "f2", points: 900 });
  });

  it("time sem técnico pontua só os titulares", () => {
    expect(run({}, { ...lineup, coach: null }).slots.some((s) => s.role === "coach")).toBe(false);
  });

  it("recusa capitão que não é titular", () => {
    expect(() => run({}, { ...lineup, captain: "d3" })).toThrow("capitão");
  });

  it("o total é sempre a soma das vagas mais o bônus", () => {
    const statuses: Participation[] = ["played", "did_not_play", "postponed"];
    const ids = ["g1", "d1", "d2", "f1", "c1", "g2", "d3"];
    // Todas as combinações de situação dos 7 atletas: 3^7 = 2187 casos.
    for (let mask = 0; mask < 3 ** ids.length; mask++) {
      const status = Object.fromEntries(
        ids.map((id, i) => [id, statuses[Math.floor(mask / 3 ** i) % 3]]),
      );
      const result = run(status);
      const slots = result.slots.reduce((sum, s) => sum + s.points, 0);
      expect(result.total).toBe(slots + result.captainBonus);
      const counted = result.slots.map((s) => s.countedId).filter(Boolean);
      expect(new Set(counted).size).toBe(counted.length);
    }
  });
});

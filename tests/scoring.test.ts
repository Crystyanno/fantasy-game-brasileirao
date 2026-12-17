import { describe, expect, it } from "vitest";
import { scoreAthletes, scoreTeam } from "@/domain/scoring/score";
import {
  EVENT_TYPES,
  POSITIONS,
  type Athlete,
  type EventType,
  type MatchEvent,
  type Points,
  type Position,
  type Ruleset,
} from "@/domain/scoring/types";
import { TABLES, withCaptain, withOverlaps } from "@/simulation/rulesets";

const ruleset = TABLES.A.ruleset;
const athletes: Athlete[] = POSITIONS.map((position) => ({
  id: position,
  position,
}));

const event = (fields: Partial<MatchEvent> & { type: EventType }) =>
  ({
    id: "e1",
    revision: 1,
    status: "valid",
    matchId: "m1",
    athleteId: "midfielder",
    quantity: 1,
    ...(fields.type === "red_card" && { cause: "direct" }),
    ...(fields.type === "penalty_missed" && { outcome: "woodwork" }),
    ...fields,
  }) as MatchEvent;

const scoreOf = (id: string, events: MatchEvent[], rules: Ruleset = ruleset) =>
  scoreAthletes(athletes, events, rules).find((s) => s.athleteId === id)!;

describe("valores da proposta", () => {
  const [gk, def, mid, fwd] = POSITIONS;
  // Copiados do documento mestre, para detectar mudança acidental na tabela.
  const expected: [EventType, Position, Points][] = [
    ["goal", fwd, 800],
    ["goal", mid, 800],
    ["goal", def, 1000],
    ["assist", mid, 500],
    ["tackle", mid, 100],
    ["shot_saved", mid, 100],
    ["shot_off_target", mid, 50],
    ["save", gk, 100],
    ["penalty_saved", gk, 700],
    ["goal_conceded", gk, -100],
    ["yellow_card", mid, -200],
    ["red_card", mid, -500],
    ["own_goal", mid, -500],
    ["penalty_missed", mid, -400],
  ];

  it.each(expected)("%s de %s vale %i centésimos", (type, position, value) => {
    const score = scoreOf(position, [event({ type, athleteId: position })]);
    expect(score.total).toBe(value);
  });

  it("cobre todos os tipos, exceto o que não existe no documento", () => {
    const covered = new Set(expected.map(([type]) => type));
    expect(EVENT_TYPES.filter((type) => !covered.has(type))).toEqual([
      "clean_sheet",
    ]);
  });
});

describe("rastreabilidade", () => {
  it("liga cada parcela ao fato, à revisão e ao regulamento", () => {
    const score = scoreOf("midfielder", [
      event({ id: "a", type: "tackle", quantity: 3 }),
      event({ id: "b", type: "shot_off_target", revision: 2 }),
    ]);
    expect(score).toEqual({
      athleteId: "midfielder",
      position: "midfielder",
      rulesetId: "proposta",
      rulesetVersion: 1,
      total: 350,
      lines: [
        { matchId: "m1", eventId: "a", eventRevision: 1, rule: "tackle", quantity: 3, unitPoints: 100, points: 300 },
        { matchId: "m1", eventId: "b", eventRevision: 2, rule: "shot_off_target", quantity: 1, unitPoints: 50, points: 50 },
      ],
    });
  });

  it("devolve zero para quem não tem eventos", () => {
    expect(scoreOf("forward", [])).toMatchObject({ total: 0, lines: [] });
  });
});

describe("sobreposições", () => {
  const rules = (score: { lines: { rule: string; points: number }[] }) =>
    score.lines.map(({ rule, points }) => [rule, points]);

  it("pênalti defendido pode contar também como defesa", () => {
    const events = [event({ type: "penalty_saved", athleteId: "goalkeeper" })];
    expect(rules(scoreOf("goalkeeper", events))).toEqual([["penalty_saved", 700]]);
    expect(
      rules(scoreOf("goalkeeper", events, withOverlaps({ penaltySaved: "penalty_and_save" }))),
    ).toEqual([["penalty_saved", 700], ["save", 100]]);
  });

  it.each([
    ["off_target", "shot_off_target", -350],
    ["saved", "shot_saved", -300],
  ] as const)("pênalti perdido (%s) pode contar como finalização", (outcome, rule, total) => {
    const events = [event({ type: "penalty_missed", outcome } as Partial<MatchEvent> & { type: EventType })];
    expect(scoreOf("midfielder", events).total).toBe(-400);
    const both = scoreOf("midfielder", events, withOverlaps({ penaltyMissed: "penalty_and_shot" }));
    expect(both.total).toBe(total);
    expect(both.lines[1]).toMatchObject({ rule, note: "also_counts_as_shot" });
  });

  it("pênalti na trave não ganha ponto de finalização", () => {
    const rulesBoth = withOverlaps({ penaltyMissed: "penalty_and_shot" });
    expect(scoreOf("midfielder", [event({ type: "penalty_missed" })], rulesBoth).total).toBe(-400);
  });

  describe("segundo amarelo", () => {
    const yellow = event({ id: "a", type: "yellow_card" });
    const red = event({ id: "b", type: "red_card", cause: "second_yellow" } as Partial<MatchEvent> & { type: EventType });

    it("substitui ou soma o primeiro, conforme o regulamento", () => {
      const replaced = scoreOf("midfielder", [yellow, red]);
      expect(replaced.total).toBe(-500);
      expect(replaced.lines[0]).toMatchObject({ points: 0, note: "replaced_by_red_card" });
      expect(
        scoreOf("midfielder", [yellow, red], withOverlaps({ secondYellow: "yellow_and_red" })).total,
      ).toBe(-700);
    });

    it("não afeta o amarelo de outra partida", () => {
      const other = event({ id: "c", type: "yellow_card", matchId: "m2" });
      expect(scoreOf("midfielder", [yellow, red, other]).total).toBe(-700);
    });

    it("mantém o amarelo quando o vermelho é direto", () => {
      const direct = event({ id: "b", type: "red_card" });
      expect(scoreOf("midfielder", [yellow, direct]).total).toBe(-700);
    });

    it("volta a contar o amarelo se a expulsão for anulada", () => {
      const undone = { ...red, revision: 2, status: "cancelled" } as MatchEvent;
      expect(scoreOf("midfielder", [yellow, red, undone]).total).toBe(-200);
    });
  });
});

describe("correções e repetição", () => {
  const goal = event({ type: "goal" });

  it("ignora o mesmo evento recebido duas vezes", () => {
    expect(scoreOf("midfielder", [goal, { ...goal }]).total).toBe(800);
  });

  it("transfere os pontos quando o gol muda de autor", () => {
    const fixed = { ...goal, revision: 2, athleteId: "forward" };
    const history = [goal, fixed];
    expect(scoreOf("midfielder", history).total).toBe(0);
    expect(scoreOf("forward", history).total).toBe(800);
  });

  it("não pontua evento anulado", () => {
    const history: MatchEvent[] = [goal, { ...goal, revision: 2, status: "cancelled" }];
    expect(scoreOf("midfielder", history).total).toBe(0);
  });

  it("dá o mesmo resultado em qualquer ordem de chegada", () => {
    const history = [
      goal,
      { ...goal, revision: 2, quantity: 2 },
      event({ id: "e2", type: "assist" }),
      event({ id: "e3", type: "tackle", matchId: "m0" }),
    ];
    const original = structuredClone(history);
    const result = scoreAthletes(athletes, history, ruleset);
    expect(scoreAthletes(athletes, history.toReversed(), ruleset)).toEqual(result);
    expect(history).toEqual(original);
  });

  it("recusa a mesma revisão com conteúdos diferentes, mesmo se já superada", () => {
    const history = [{ ...goal, revision: 2 }, goal, { ...goal, quantity: 2 }];
    expect(() => scoreAthletes(athletes, history, ruleset)).toThrow("conteúdos diferentes");
  });
});

describe("entradas inválidas", () => {
  it.each([
    ["quantidade zero", { type: "tackle", quantity: 0 }, "quantidade"],
    ["quantidade fracionária", { type: "tackle", quantity: 1.5 }, "quantidade"],
    ["dois amarelos em um evento", { type: "yellow_card", quantity: 2 }, "quantidade"],
    ["revisão zero", { type: "tackle", revision: 0 }, "revisão"],
    ["atleta desconhecido", { type: "tackle", athleteId: "x" }, "ausente"],
  ] as const)("recusa %s", (_, fields, message) => {
    expect(() => scoreOf("midfielder", [event(fields)])).toThrow(message);
  });

  it("recusa atleta repetido", () => {
    expect(() => scoreAthletes([athletes[0], athletes[0]], [], ruleset)).toThrow("repetido");
  });

  it.each([
    ["valor com duas casas", { points: { ...ruleset.points, assist: { ...ruleset.points.assist, forward: 125 } } }],
    ["valor não numérico", { points: { ...ruleset.points, assist: { ...ruleset.points.assist, forward: NaN } } }],
    ["posição sem valor", { points: { ...ruleset.points, assist: {} } }],
    ["capitão abaixo de 1x", { captainPercent: 50 }],
    ["capitão em passo inexato", { captainPercent: 155 }],
    ["versão zero", { version: 0 }],
  ])("recusa regulamento com %s", (_, change) => {
    expect(() => scoreAthletes(athletes, [], { ...ruleset, ...change } as Ruleset)).toThrow("Regulamento");
  });
});

describe("time e capitão", () => {
  const team = ["goalkeeper", "midfielder", "forward"];
  const events = [
    event({ id: "a", type: "shot_off_target" }),
    event({ id: "b", type: "goal", athleteId: "forward" }),
    event({ id: "c", type: "goal_conceded", athleteId: "goalkeeper" }),
  ];
  const teamScore = (captain: string, percent: number, ids = team) => {
    const rules = withCaptain(percent);
    return scoreTeam(ids, captain, scoreAthletes(athletes, events, rules), rules);
  };

  it.each([
    ["sem bônus", "forward", 100, 0, 750],
    ["1,5x", "forward", 150, 400, 1150],
    ["2x", "forward", 200, 800, 1550],
    ["meio ponto com 1,5x, sem arredondar", "midfielder", 150, 25, 775],
    ["pontos negativos", "goalkeeper", 200, -100, 650],
  ])("calcula %s", (_, captain, percent, captainBonus, total) => {
    expect(teamScore(captain, percent)).toMatchObject({ captainBonus, total });
  });

  it("não devolve zero negativo", () => {
    expect(teamScore("goalkeeper", 100).captainBonus).toBe(0);
  });

  it("recusa capitão de fora, atleta repetido, sem pontuação ou de outro regulamento", () => {
    expect(() => teamScore("defender", 150)).toThrow("capitão");
    expect(() => teamScore("forward", 150, [...team, "forward"])).toThrow("repetidos");
    expect(() => teamScore("forward", 150, [...team, "x"])).toThrow("sem pontuação");
    expect(() =>
      scoreTeam(team, "forward", scoreAthletes(athletes, events, ruleset), withCaptain(150)),
    ).toThrow("outro regulamento");
  });
});

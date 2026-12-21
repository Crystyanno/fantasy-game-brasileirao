import { RULESET_V1 } from "../domain/scoring/regulamento.ts";
import { scoreAthletes, scoreTeam } from "../domain/scoring/score.ts";
import {
  POSITIONS,
  type Athlete,
  type EventType,
  type MatchEvent,
  type MatchOutcome,
  type Position,
  type Ruleset,
} from "../domain/scoring/types.ts";
import { createRandom, pickWeighted, sample } from "./random.ts";
import { TABLES, withCaptain, withOverlaps } from "./rulesets.ts";
import {
  FORMATIONS,
  type Formation,
  type SyntheticSeason,
} from "./synthetic.ts";

export type ByPosition = Record<Position, number>;
export type TableKey = keyof typeof TABLES;

const byPosition = <T>(value: (position: Position) => T) =>
  Object.fromEntries(POSITIONS.map((p) => [p, value(p)])) as Record<Position, T>;

const mean = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;

const deviation = (values: number[]) => {
  const center = mean(values);
  return Math.sqrt(mean(values.map((v) => (v - center) ** 2)));
};

const quantile = (sorted: number[], q: number) =>
  sorted[Math.floor(q * (sorted.length - 1))];

export interface PositionSummary {
  mean: number;
  median: number;
  p90: number;
  negativeShare: number;
  /** Pontos médios por partida vindos de cada regra. */
  byRule: Partial<Record<EventType, number>>;
}

export function summarizePositions(
  seasons: readonly SyntheticSeason[],
  ruleset: Ruleset,
): Record<Position, PositionSummary> {
  const totals = byPosition<number[]>(() => []);
  const rules = byPosition<Partial<Record<EventType, number>>>(() => ({}));
  for (const { athletes, rounds } of seasons) {
    for (const { events } of rounds) {
      for (const score of scoreAthletes(athletes, events, ruleset)) {
        if (score.position === "coach") continue;
        totals[score.position].push(score.total);
        const acc = rules[score.position];
        for (const { rule, points } of score.lines) {
          if (rule === "match_result") continue;
          acc[rule] = (acc[rule] ?? 0) + points;
        }
      }
    }
  }
  return byPosition((position) => {
    const sorted = totals[position].sort((a, b) => a - b);
    return {
      mean: mean(sorted),
      median: quantile(sorted, 0.5),
      p90: quantile(sorted, 0.9),
      negativeShare: sorted.filter((v) => v < 0).length / sorted.length,
      byRule: Object.fromEntries(
        Object.entries(rules[position]).map(([rule, points]) => [
          rule,
          points / sorted.length,
        ]),
      ),
    };
  });
}

/** Média de um time sorteado ao acaso, sem capitão. */
export function formationMeans(means: ByPosition): Record<Formation, number> {
  return Object.fromEntries(
    Object.entries(FORMATIONS).map(([name, size]) => [
      name,
      means.goalkeeper +
        means.defender * size.defender +
        means.midfielder * size.midfielder +
        means.forward * size.forward,
    ]),
  ) as Record<Formation, number>;
}

export interface CaptainResult {
  percent: number;
  teamMean: number;
  teamDeviation: number;
  /** Parte média da pontuação da rodada que vem do bônus. */
  bonusShare: number;
  /** Confrontos entre dois times cujo vencedor mudou por causa do bônus. */
  changedWinnerShare: number;
}

/**
 * Times sorteados no início da temporada. O capitão de cada rodada é o titular
 * com a maior média até ali, sem conhecer o resultado da rodada.
 */
export function compareCaptains(
  seasons: readonly SyntheticSeason[],
  percents: readonly number[],
  teamsPerSeason: number,
): CaptainResult[] {
  const rulesets = percents.map(withCaptain);
  const totals = percents.map((): number[] => []);
  const bonuses = percents.map(() => 0);
  const changed = percents.map(() => 0);
  let duels = 0;

  seasons.forEach(({ athletes, rounds }, seasonIndex) => {
    const random = createRandom(9000 + seasonIndex);
    const pool = byPosition((p) => athletes.filter((a) => a.position === p));
    const teams = Array.from({ length: teamsPerSeason }, () => {
      const formation = pickWeighted(random, Object.values(FORMATIONS), () => 1);
      const size = { goalkeeper: 1, ...formation };
      return POSITIONS.flatMap((p) => sample(random, pool[p], size[p])).map(
        ({ id }) => id,
      );
    });
    const history = new Map<string, number>();

    for (const { events } of rounds) {
      const captains = teams.map((team) =>
        // Empates ficam com o último da lista, que começa pelo goleiro.
        team.reduce((best, id) =>
          (history.get(id) ?? 0) >= (history.get(best) ?? 0) ? id : best,
        ),
      );
      // O bônus não altera a pontuação individual; só o regulamento muda.
      const scoresByRuleset = rulesets.map((ruleset) =>
        scoreAthletes(athletes, events, ruleset),
      );
      const results = rulesets.map((ruleset, i) => {
        const scores = scoresByRuleset[i];
        return teams.map((team, t) => {
          const result = scoreTeam(team, captains[t], scores, ruleset);
          totals[i].push(result.total);
          bonuses[i] += result.captainBonus;
          return result;
        });
      });
      for (let t = 0; t + 1 < teams.length; t += 2) {
        duels++;
        results.forEach((round, i) => {
          const base = (n: number) => round[n].total - round[n].captainBonus;
          const before = Math.sign(base(t) - base(t + 1));
          const after = Math.sign(round[t].total - round[t + 1].total);
          if (before !== after) changed[i]++;
        });
      }
      for (const { athleteId, total } of scoresByRuleset[0]) {
        history.set(athleteId, (history.get(athleteId) ?? 0) + total);
      }
    }
  });

  return percents.map((percent, i) => {
    const teamMean = mean(totals[i]);
    return {
      percent,
      teamMean,
      teamDeviation: deviation(totals[i]),
      bonusShare: bonuses[i] / totals[i].length / teamMean,
      changedWinnerShare: changed[i] / duels,
    };
  });
}

export interface OverlapResult {
  name: string;
  first: { label: string; points: number };
  second: { label: string; points: number };
  perSeason: number;
}

/** Calcula cada caso duvidoso das duas formas, usando o próprio motor. */
export function compareOverlaps(
  seasons: readonly SyntheticSeason[],
): OverlapResult[] {
  const athletes: Athlete[] = [
    { id: "goleiro", position: "goalkeeper" },
    { id: "linha", position: "midfielder" },
  ];
  const base = { revision: 1, status: "valid", matchId: "exemplo", quantity: 1 } as const;
  const points = (events: MatchEvent[], ruleset: Ruleset) =>
    scoreAthletes(athletes, events, ruleset).reduce((t, s) => t + s.total, 0);
  const perSeason = (matches: (event: MatchEvent) => boolean) =>
    seasons
      .flatMap(({ rounds }) => rounds)
      .reduce((t, { events }) => t + events.filter(matches).length, 0) /
    seasons.length;
  const compare = (
    name: string,
    events: MatchEvent[],
    overlaps: Partial<Ruleset["overlaps"]>,
    labels: [string, string],
    matches: (event: MatchEvent) => boolean,
  ): OverlapResult => ({
    name,
    first: { label: labels[0], points: points(events, TABLES.A.ruleset) },
    second: { label: labels[1], points: points(events, withOverlaps(overlaps)) },
    perSeason: perSeason(matches),
  });

  const missed = (name: string, outcome: "saved" | "off_target") =>
    compare(
      name,
      [{ ...base, id: "1", athleteId: "linha", type: "penalty_missed", outcome }],
      { penaltyMissed: "penalty_and_shot" },
      ["Só a perda", "Perda e finalização"],
      (e) => e.type === "penalty_missed" && e.outcome === outcome,
    );

  return [
    compare(
      "Goleiro defende pênalti",
      [{ ...base, id: "1", athleteId: "goleiro", type: "penalty_saved" }],
      { penaltySaved: "penalty_and_save" },
      ["Só o pênalti", "Pênalti e defesa"],
      (e) => e.type === "penalty_saved",
    ),
    compare(
      "Expulsão por segundo amarelo",
      [
        { ...base, id: "1", athleteId: "linha", type: "yellow_card" },
        { ...base, id: "2", athleteId: "linha", type: "red_card", cause: "second_yellow" },
      ],
      { secondYellow: "yellow_and_red" },
      ["Só o vermelho", "Amarelo e vermelho"],
      (e) => e.type === "red_card" && e.cause === "second_yellow",
    ),
    missed("Pênalti cobrado para fora", "off_target"),
    missed("Pênalti cobrado e defendido", "saved"),
  ];
}

export interface CoachSummary {
  mean: number;
  median: number;
  p90: number;
  negativeShare: number;
  outcomes: Record<MatchOutcome, number>;
}

/**
 * Pontos do técnico com o regulamento decidido. Cada clube tem um técnico, que
 * recebe o resultado do jogo pelo próprio motor de pontuação.
 */
export function summarizeCoach(seasons: readonly SyntheticSeason[]): CoachSummary {
  const totals: number[] = [];
  const outcomes: Record<MatchOutcome, number> = { win: 0, draw: 0, loss: 0 };
  const coachOf = (clubId: string) => `${clubId}-coach`;
  for (const { rounds } of seasons) {
    for (const { matches } of rounds) {
      const athletes: Athlete[] = [];
      const events: MatchEvent[] = [];
      for (const m of matches) {
        const sides = [
          [m.homeId, m.homeGoals - m.awayGoals],
          [m.awayId, m.awayGoals - m.homeGoals],
        ] as const;
        for (const [clubId, balance] of sides) {
          const outcome: MatchOutcome = balance > 0 ? "win" : balance < 0 ? "loss" : "draw";
          outcomes[outcome]++;
          athletes.push({ id: coachOf(clubId), position: "coach" });
          events.push({
            id: `${m.id}-${clubId}`,
            revision: 1,
            status: "valid",
            matchId: m.id,
            athleteId: coachOf(clubId),
            quantity: 1,
            type: "match_result",
            outcome,
          });
        }
      }
      for (const { total } of scoreAthletes(athletes, events, RULESET_V1)) {
        totals.push(total);
      }
    }
  }
  const sorted = totals.sort((a, b) => a - b);
  const count = sorted.length;
  return {
    mean: mean(sorted),
    median: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    negativeShare: sorted.filter((v) => v < 0).length / count,
    outcomes: {
      win: outcomes.win / count,
      draw: outcomes.draw / count,
      loss: outcomes.loss / count,
    },
  };
}

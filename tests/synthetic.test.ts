import { describe, expect, it } from "vitest";
import { scoreAthletes } from "@/domain/scoring/score";
import type { EventType, MatchEvent } from "@/domain/scoring/types";
import { TABLES } from "@/simulation/rulesets";
import { generateSeason, PROFILES } from "@/simulation/synthetic";

const season = generateSeason(1, PROFILES.reference);
const clubOf = new Map(season.athletes.map((a) => [a.id, a.clubId]));
const count = (events: MatchEvent[], type: EventType, clubId?: string) =>
  events.filter(
    (e) => e.type === type && (!clubId || clubOf.get(e.athleteId) === clubId),
  ).length;

describe("temporada sintética", () => {
  it("é marcada como sintética e usa só nomes fictícios", () => {
    expect(season.synthetic).toBe(true);
    expect(season.athletes.every((a) => /^clube-ficticio-\d\d-/.test(a.id))).toBe(true);
  });

  it("repete o resultado com a mesma semente e muda com outra", () => {
    expect(generateSeason(1, PROFILES.reference)).toEqual(season);
    expect(generateSeason(2, PROFILES.reference)).not.toEqual(season);
  });

  it("tem 38 rodadas em que todos jogam, com turno e returno", () => {
    expect(season.rounds).toHaveLength(38);
    for (const { matches } of season.rounds) {
      expect(new Set(matches.flatMap((m) => [m.homeId, m.awayId])).size).toBe(20);
    }
    const pairs = season.rounds.flatMap(({ matches }) =>
      matches.map((m) => `${m.homeId} x ${m.awayId}`),
    );
    expect(new Set(pairs).size).toBe(380);
  });

  it("mantém ataque e defesa coerentes em cada partida", () => {
    for (const { matches, events } of season.rounds) {
      for (const { id, homeId, awayId } of matches) {
        const match = events.filter((e) => e.matchId === id);
        for (const [club, rival] of [[homeId, awayId], [awayId, homeId]]) {
          const scored = count(match, "goal", club) + count(match, "own_goal", rival);
          expect(count(match, "goal_conceded", rival)).toBe(scored);
          expect(count(match, "save", rival)).toBe(count(match, "shot_saved", club));
          expect(count(match, "assist", club)).toBeLessThanOrEqual(count(match, "goal", club));
          expect(count(match, "clean_sheet", rival) > 0).toBe(scored === 0);
        }
      }
    }
  });

  it("não altera a pontuação ao reprocessar uma rodada duplicada e fora de ordem", () => {
    const { events } = season.rounds[0];
    const score = (history: MatchEvent[]) =>
      scoreAthletes(season.athletes, history, TABLES.A.ruleset);
    expect(score([...events, ...events].reverse())).toEqual(score(events));
  });
});

import { resolveEvents } from "./events.ts";
import { assertValidRuleset } from "./ruleset.ts";
import type {
  Athlete,
  AthleteScore,
  EventType,
  MatchEvent,
  Position,
  Role,
  Ruleset,
  ScoreLine,
  TeamScore,
} from "./types.ts";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function coachLines(event: MatchEvent, ruleset: Ruleset): ScoreLine[] {
  if (event.type !== "match_result") {
    throw new Error(`Evento ${event.id}: técnico só pontua pelo resultado`);
  }
  if (!ruleset.coach) {
    throw new Error(`Regulamento ${ruleset.id}: sem pontos para o técnico`);
  }
  const unitPoints = ruleset.coach[event.outcome];
  return [
    {
      matchId: event.matchId,
      eventId: event.id,
      eventRevision: event.revision,
      rule: "match_result",
      quantity: 1,
      unitPoints,
      points: unitPoints,
    },
  ];
}

function linesFor(
  event: MatchEvent,
  role: Role,
  ruleset: Ruleset,
  sentOffBySecondYellow: boolean,
): ScoreLine[] {
  if (role === "coach") return coachLines(event, ruleset);
  const position: Position = role;
  const line = (
    rule: EventType,
    note?: ScoreLine["note"],
    unitPoints = ruleset.points[rule][position],
  ): ScoreLine => ({
    matchId: event.matchId,
    eventId: event.id,
    eventRevision: event.revision,
    rule,
    quantity: event.quantity,
    unitPoints,
    points: unitPoints * event.quantity,
    ...(note && { note }),
  });

  const { overlaps } = ruleset;
  switch (event.type) {
    case "match_result":
      throw new Error(`Evento ${event.id}: resultado é só para o técnico`);
    case "clean_sheet": {
      const min = ruleset.cleanSheetMinMinutes;
      if (min === undefined) return [line("clean_sheet")];
      if (event.minutes === undefined) {
        throw new Error(`Evento ${event.id}: jogo sem sofrer gol sem os minutos`);
      }
      return event.minutes >= min
        ? [line("clean_sheet")]
        : [line("clean_sheet", "too_few_minutes", 0)];
    }
    case "yellow_card":
      return sentOffBySecondYellow && overlaps.secondYellow === "red_only"
        ? [line("yellow_card", "replaced_by_red_card", 0)]
        : [line("yellow_card")];
    case "penalty_saved":
      return overlaps.penaltySaved === "penalty_and_save"
        ? [line("penalty_saved"), line("save", "also_counts_as_save")]
        : [line("penalty_saved")];
    case "penalty_missed":
      // Bola na trave não tem regra de finalização na proposta atual.
      return overlaps.penaltyMissed === "penalty_and_shot" &&
        event.outcome !== "woodwork"
        ? [
            line("penalty_missed"),
            line(
              event.outcome === "saved" ? "shot_saved" : "shot_off_target",
              "also_counts_as_shot",
            ),
          ]
        : [line("penalty_missed")];
    default:
      return [line(event.type)];
  }
}

/**
 * Calcula os pontos de cada atleta com a justificativa de cada parcela.
 *
 * Recebe o histórico completo, e não só os eventos de um atleta, porque uma
 * correção pode transferir um lance de um atleta para outro.
 */
export function scoreAthletes(
  athletes: readonly Athlete[],
  history: readonly MatchEvent[],
  ruleset: Ruleset,
): AthleteScore[] {
  assertValidRuleset(ruleset);

  const eventsByAthlete = new Map<string, MatchEvent[]>();
  for (const { id } of athletes) {
    if (eventsByAthlete.has(id)) throw new Error(`Atleta ${id} repetido`);
    eventsByAthlete.set(id, []);
  }
  for (const event of resolveEvents(history)) {
    const list = eventsByAthlete.get(event.athleteId);
    if (!list) {
      throw new Error(`Evento ${event.id}: atleta ${event.athleteId} ausente`);
    }
    list.push(event);
  }

  return athletes.map(({ id, position }) => {
    const events = eventsByAthlete.get(id)!;
    const secondYellowMatches = new Set(
      events
        .filter((e) => e.type === "red_card" && e.cause === "second_yellow")
        .map((e) => e.matchId),
    );
    const lines = events.flatMap((event) =>
      linesFor(event, position, ruleset, secondYellowMatches.has(event.matchId)),
    );
    return {
      athleteId: id,
      position,
      rulesetId: ruleset.id,
      rulesetVersion: ruleset.version,
      total: sum(lines.map(({ points }) => points)),
      lines,
    };
  });
}

/**
 * Soma os atletas de um time e o bônus do capitão. Não valida formação,
 * quantidade de titulares nem reservas, pois essas regras estão pendentes.
 */
export function scoreTeam(
  athleteIds: readonly string[],
  captainId: string,
  scores: readonly AthleteScore[],
  ruleset: Ruleset,
): TeamScore {
  assertValidRuleset(ruleset);
  if (new Set(athleteIds).size !== athleteIds.length) {
    throw new Error("O time tem atletas repetidos");
  }
  if (!athleteIds.includes(captainId)) {
    throw new Error("O capitão precisa fazer parte do time");
  }

  const byAthlete = new Map(scores.map((score) => [score.athleteId, score]));
  const athletes = athleteIds.map((athleteId) => {
    const score = byAthlete.get(athleteId);
    if (!score) throw new Error(`Atleta ${athleteId} sem pontuação`);
    if (
      score.rulesetId !== ruleset.id ||
      score.rulesetVersion !== ruleset.version
    ) {
      throw new Error(`Atleta ${athleteId} pontuado com outro regulamento`);
    }
    return { athleteId, points: score.total };
  });

  const captainPoints = byAthlete.get(captainId)!.total;
  // `|| 0` evita o zero negativo quando não há bônus.
  const captainBonus =
    (captainPoints * (ruleset.captainPercent - 100)) / 100 || 0;
  return {
    rulesetId: ruleset.id,
    rulesetVersion: ruleset.version,
    athletes,
    captainId,
    captainBonus,
    total: sum(athletes.map(({ points }) => points)) + captainBonus,
  };
}

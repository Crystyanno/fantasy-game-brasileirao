/**
 * DADOS SINTÉTICOS. Clubes, atletas e partidas são fictícios.
 *
 * As frequências abaixo são estimativas próprias para exercitar as regras. Não
 * vêm de estatísticas reais nem de provedor, e devem ser recalibradas quando
 * houver uma fonte licenciada.
 */
import type {
  Athlete,
  MatchEvent,
  Position,
} from "../domain/scoring/types.ts";
import {
  createRandom,
  pickWeighted,
  randomCount,
  type Random,
} from "./random.ts";

export const FORMATIONS = {
  "4-3-3": { defender: 4, midfielder: 3, forward: 3 },
  "4-4-2": { defender: 4, midfielder: 4, forward: 2 },
  "3-5-2": { defender: 3, midfielder: 5, forward: 2 },
  "3-4-3": { defender: 3, midfielder: 4, forward: 3 },
  "4-5-1": { defender: 4, midfielder: 5, forward: 1 },
} as const;

export type Formation = keyof typeof FORMATIONS;

export interface Profile {
  name: string;
  /** Média de finalizações por time e partida, sem pênaltis. */
  shots: number;
  /** Destino das finalizações; o restante é bloqueado e não gera evento. */
  shotOutcome: { goal: number; saved: number; offTarget: number };
  /** Multiplica a média de desarmes de todas as posições. */
  tackleFactor: number;
}

export const PROFILES = {
  reference: {
    name: "Referência",
    shots: 12,
    shotOutcome: { goal: 0.1, saved: 0.23, offTarget: 0.37 },
    tackleFactor: 1,
  },
  attacking: {
    name: "Mais ofensivo",
    shots: 15,
    shotOutcome: { goal: 0.12, saved: 0.25, offTarget: 0.35 },
    tackleFactor: 0.8,
  },
  defensive: {
    name: "Mais defensivo",
    shots: 9,
    shotOutcome: { goal: 0.08, saved: 0.22, offTarget: 0.38 },
    tackleFactor: 1.25,
  },
} as const satisfies Record<string, Profile>;

const SHOT_WEIGHT: Record<Position, number> = {
  goalkeeper: 0,
  defender: 0.45,
  midfielder: 1.1,
  forward: 2,
};
const ASSIST_WEIGHT: Record<Position, number> = {
  goalkeeper: 0.05,
  defender: 0.6,
  midfielder: 1.4,
  forward: 1.1,
};
const TACKLES: Record<Position, number> = {
  goalkeeper: 0.03,
  defender: 1.6,
  midfielder: 1.7,
  forward: 0.7,
};
const YELLOW_CHANCE: Record<Position, number> = {
  goalkeeper: 0.05,
  defender: 0.2,
  midfielder: 0.18,
  forward: 0.12,
};
const ASSIST_CHANCE = 0.7;
const SECOND_YELLOW_CHANCE = 0.04;
const DIRECT_RED_CHANCE = 0.004;
const PENALTIES_PER_TEAM = 0.13;
const PENALTY_OUTCOME = { goal: 0.77, saved: 0.16, offTarget: 0.05 };
const OWN_GOALS_PER_TEAM = 0.04;

export interface SyntheticAthlete extends Athlete {
  position: Position;
  clubId: string;
}

export interface SyntheticRound {
  number: number;
  matches: {
    id: string;
    homeId: string;
    awayId: string;
    homeGoals: number;
    awayGoals: number;
  }[];
  events: MatchEvent[];
}

export interface SyntheticSeason {
  synthetic: true;
  athletes: SyntheticAthlete[];
  rounds: SyntheticRound[];
}

function createClub(index: number): SyntheticAthlete[] {
  const clubId = `clube-ficticio-${String(index + 1).padStart(2, "0")}`;
  const formations = Object.values(FORMATIONS);
  const squad = { goalkeeper: 1, ...formations[index % formations.length] };
  return (Object.entries(squad) as [Position, number][]).flatMap(
    ([position, size]) =>
      Array.from({ length: size }, (_, i) => ({
        id: `${clubId}-${position}-${i + 1}`,
        position,
        clubId,
      })),
  );
}

/** Turno e returno, pelo método do círculo. */
function createSchedule(clubs: number): [home: number, away: number][][] {
  const half = Array.from({ length: clubs - 1 }, (_, round) => {
    const order = [
      0,
      ...Array.from(
        { length: clubs - 1 },
        (_, i) => 1 + ((i + round) % (clubs - 1)),
      ),
    ];
    return Array.from({ length: clubs / 2 }, (_, i): [number, number] => {
      const pair: [number, number] = [order[i], order[clubs - 1 - i]];
      return round % 2 ? [pair[1], pair[0]] : pair;
    });
  });
  return [
    ...half,
    ...half.map((round) =>
      round.map(([home, away]): [number, number] => [away, home]),
    ),
  ];
}

type Fact = MatchEvent extends infer E
  ? E extends MatchEvent
    ? Omit<E, "id" | "revision" | "status" | "matchId" | "quantity">
    : never
  : never;

function simulateMatch(
  matchId: string,
  teams: [SyntheticAthlete[], SyntheticAthlete[]],
  profile: Profile,
  random: Random,
): { events: MatchEvent[]; goals: [number, number] } {
  const events: MatchEvent[] = [];
  const score: [number, number] = [0, 0];
  const add = (fact: Fact) =>
    events.push({
      ...fact,
      id: `${matchId}-${String(events.length + 1).padStart(3, "0")}`,
      revision: 1,
      status: "valid",
      matchId,
      quantity: 1,
    });

  teams.forEach((team, side) => {
    const rivals = teams[1 - side];
    const keeper = (athletes: SyntheticAthlete[]) =>
      athletes.find(({ position }) => position === "goalkeeper")!.id;
    const shooter = () => pickWeighted(random, team, (a) => SHOT_WEIGHT[a.position]);
    let goals = 0;
    const concede = () => {
      goals++;
      add({ type: "goal_conceded", athleteId: keeper(rivals) });
    };

    for (let i = randomCount(random, profile.shots); i > 0; i--) {
      const { id } = shooter();
      const { goal, saved, offTarget } = profile.shotOutcome;
      const result = random();
      if (result < goal) {
        add({ type: "goal", athleteId: id });
        if (random() < ASSIST_CHANCE) {
          const others = team.filter((a) => a.id !== id);
          const helper = pickWeighted(random, others, (a) => ASSIST_WEIGHT[a.position]);
          add({ type: "assist", athleteId: helper.id });
        }
        concede();
      } else if (result < goal + saved) {
        add({ type: "shot_saved", athleteId: id });
        add({ type: "save", athleteId: keeper(rivals) });
      } else if (result < goal + saved + offTarget) {
        add({ type: "shot_off_target", athleteId: id });
      }
    }

    for (let i = randomCount(random, PENALTIES_PER_TEAM); i > 0; i--) {
      const { id } = shooter();
      const { goal, saved, offTarget } = PENALTY_OUTCOME;
      const result = random();
      if (result < goal) {
        add({ type: "goal", athleteId: id });
        concede();
      } else if (result < goal + saved) {
        add({ type: "penalty_missed", outcome: "saved", athleteId: id });
        add({ type: "penalty_saved", athleteId: keeper(rivals) });
      } else {
        const outcome =
          result < goal + saved + offTarget ? "off_target" : "woodwork";
        add({ type: "penalty_missed", outcome, athleteId: id });
      }
    }

    for (let i = randomCount(random, OWN_GOALS_PER_TEAM); i > 0; i--) {
      const unlucky = pickWeighted(random, rivals, (a) =>
        a.position === "defender" ? 4 : 1,
      );
      add({ type: "own_goal", athleteId: unlucky.id });
      concede();
    }

    score[side] = goals;
    if (goals === 0) {
      for (const { id, position } of rivals) {
        if (position === "goalkeeper" || position === "defender") {
          // Sem substituições na simulação: todos jogam 90 minutos.
          add({ type: "clean_sheet", athleteId: id, minutes: 90 });
        }
      }
    }

    for (const { id, position } of team) {
      const mean = TACKLES[position] * profile.tackleFactor;
      for (let i = randomCount(random, mean); i > 0; i--) {
        add({ type: "tackle", athleteId: id });
      }
      if (random() < YELLOW_CHANCE[position]) {
        add({ type: "yellow_card", athleteId: id });
        if (random() < SECOND_YELLOW_CHANCE) {
          add({ type: "red_card", cause: "second_yellow", athleteId: id });
        }
      } else if (random() < DIRECT_RED_CHANCE) {
        add({ type: "red_card", cause: "direct", athleteId: id });
      }
    }
  });
  return { events, goals: score };
}

/**
 * Temporada de 20 clubes e 38 rodadas. Simplificação: cada clube joga sempre
 * com os mesmos 11 atletas, sem substituições, e expulsões não mudam o jogo.
 */
export function generateSeason(seed: number, profile: Profile): SyntheticSeason {
  const random = createRandom(seed);
  const clubs = Array.from({ length: 20 }, (_, i) => createClub(i));
  const rounds = createSchedule(clubs.length).map((pairs, index) => {
    const number = index + 1;
    const played = pairs.map(([home, away], i) => {
      const id = `r${String(number).padStart(2, "0")}-j${String(i + 1).padStart(2, "0")}`;
      return { id, home, away, ...simulateMatch(id, [clubs[home], clubs[away]], profile, random) };
    });
    const matches = played.map(({ id, home, away, goals }) => ({
      id,
      homeId: clubs[home][0].clubId,
      awayId: clubs[away][0].clubId,
      homeGoals: goals[0],
      awayGoals: goals[1],
    }));
    return { number, matches, events: played.flatMap(({ events }) => events) };
  });
  return { synthetic: true, athletes: clubs.flat(), rounds };
}

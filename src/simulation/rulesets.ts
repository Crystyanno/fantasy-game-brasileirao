/**
 * PROPOSTAS PARA SIMULAÇÃO. Nenhum valor deste arquivo foi aprovado; o jogo
 * não deve importar regulamentos daqui.
 */
import type {
  EventType,
  Points,
  Position,
  Ruleset,
} from "../domain/scoring/types.ts";

const all = (points: Points): Record<Position, Points> => ({
  goalkeeper: points,
  defender: points,
  midfielder: points,
  forward: points,
});

const PROPOSED_POINTS: Record<EventType, Record<Position, Points>> = {
  // O documento mestre não define gol de goleiro; hipótese: igual ao defensor.
  goal: { goalkeeper: 1000, defender: 1000, midfielder: 800, forward: 800 },
  assist: all(500),
  tackle: all(100),
  shot_saved: all(100),
  shot_off_target: all(50),
  save: all(100),
  penalty_saved: all(700),
  goal_conceded: { ...all(0), goalkeeper: -100 },
  clean_sheet: all(0),
  yellow_card: all(-200),
  red_card: all(-500),
  own_goal: all(-500),
  penalty_missed: all(-400),
};

const proposed: Ruleset = {
  id: "proposta",
  version: 1,
  points: PROPOSED_POINTS,
  captainPercent: 100,
  overlaps: {
    penaltySaved: "penalty_only",
    secondYellow: "red_only",
    penaltyMissed: "penalty_only",
  },
};

const noOffTarget = { shot_off_target: all(0) };
const cleanSheet = {
  clean_sheet: { ...all(0), goalkeeper: 300, defender: 300 },
};

export const TABLES = {
  A: { label: "Proposta original", ruleset: proposed },
  B: {
    label: "Sem pontos por finalização para fora",
    ruleset: {
      ...proposed,
      id: "sem-finalizacao-fora",
      points: { ...PROPOSED_POINTS, ...noOffTarget },
    },
  },
  C: {
    label: "Com +3 por jogo sem sofrer gol (goleiro e defensor)",
    ruleset: {
      ...proposed,
      id: "com-jogo-sem-sofrer-gol",
      points: { ...PROPOSED_POINTS, ...cleanSheet },
    },
  },
  D: {
    label: "B e C juntas",
    ruleset: {
      ...proposed,
      id: "combinada",
      points: { ...PROPOSED_POINTS, ...noOffTarget, ...cleanSheet },
    },
  },
} satisfies Record<string, { label: string; ruleset: Ruleset }>;

export function withOverlaps(overlaps: Partial<Ruleset["overlaps"]>): Ruleset {
  return {
    ...proposed,
    id: `proposta+${Object.values(overlaps).join("+")}`,
    overlaps: { ...proposed.overlaps, ...overlaps },
  };
}

export function withCaptain(captainPercent: number): Ruleset {
  return { ...proposed, id: `proposta+capitao-${captainPercent}`, captainPercent };
}

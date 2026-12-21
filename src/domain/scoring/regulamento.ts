import type { Points, Position, Ruleset } from "./types.ts";

/**
 * Regulamento decidido em 20/12/2026 (docs/03-regulamento.md). Os valores
 * vêm da tabela D do simulador e serão recalibrados com dados licenciados.
 *
 * As mesmas regras estão na apuração do banco
 * (supabase/migrations/20261220000100_rodada.sql): mudar uma exige mudar a
 * outra e criar uma versão nova, nunca alterar esta.
 */
const all = (points: Points): Record<Position, Points> => ({
  goalkeeper: points,
  defender: points,
  midfielder: points,
  forward: points,
});

export const RULESET_V1: Ruleset = {
  id: "regulamento",
  version: 1,
  points: {
    goal: { goalkeeper: 1000, defender: 1000, midfielder: 800, forward: 800 },
    assist: all(500),
    tackle: all(100),
    shot_saved: all(100),
    shot_off_target: all(0),
    save: all(100),
    penalty_saved: all(700),
    goal_conceded: { ...all(0), goalkeeper: -100 },
    clean_sheet: { ...all(0), goalkeeper: 300, defender: 300 },
    yellow_card: all(-200),
    red_card: all(-500),
    own_goal: all(-500),
    penalty_missed: all(-400),
  },
  captainPercent: 150,
  coach: { win: 600, draw: 200, loss: -100 },
  cleanSheetMinMinutes: 60,
  overlaps: {
    penaltySaved: "penalty_only",
    secondYellow: "red_only",
    penaltyMissed: "penalty_only",
  },
};

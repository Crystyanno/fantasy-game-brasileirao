import type { EventType, MatchOutcome } from "./types";
import type { SlotReason } from "./lineup";

/** Nomes dos lances nas telas, em palavras do próprio jogo. */
export const RULE_LABELS: Record<EventType | "match_result", string> = {
  goal: "Gol",
  assist: "Assistência",
  tackle: "Desarme",
  shot_saved: "Finalização defendida",
  shot_off_target: "Finalização para fora",
  save: "Defesa",
  penalty_saved: "Pênalti defendido",
  goal_conceded: "Gol sofrido",
  clean_sheet: "Jogo sem sofrer gol",
  yellow_card: "Cartão amarelo",
  red_card: "Cartão vermelho",
  own_goal: "Gol contra",
  penalty_missed: "Pênalti perdido",
  match_result: "Resultado do clube",
};

export const OUTCOME_LABELS: Record<MatchOutcome, string> = {
  win: "vitória",
  draw: "empate",
  loss: "derrota",
};

export const NOTE_LABELS = {
  replaced_by_red_card: "vale só o vermelho",
  too_few_minutes: "menos de 60 minutos",
} as const;

export const REASON_LABELS: Record<SlotReason, string> = {
  played: "Jogou",
  replaced_by_reserve: "Não jogou; entrou o reserva",
  did_not_play: "Não jogou",
  postponed: "Jogo adiado: não vale pontos",
};

/** Pontos guardados em centésimos: 1250 → "12,50"; -50 → "-0,50". */
export function formatPoints(hundredths: number) {
  const sign = hundredths < 0 ? "-" : "";
  const value = Math.abs(hundredths);
  return `${sign}${Math.trunc(value / 100)},${String(value % 100).padStart(2, "0")}`;
}

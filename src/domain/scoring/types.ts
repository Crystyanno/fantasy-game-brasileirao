/**
 * Formato interno dos fatos de uma partida. Cada fonte de dados (sintética ou
 * licenciada) precisa de um adaptador que produza exatamente este formato.
 *
 * Os tipos não se sobrepõem. Por exemplo, um pênalti defendido é informado só
 * como `penalty_saved`, e nunca também como `save`. Quem decide se um fato
 * pontua por mais de uma regra é o regulamento, não a fonte de dados.
 */
export const POSITIONS = [
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
] as const;

export type Position = (typeof POSITIONS)[number];

/** O técnico não tem lances próprios: pontua pelo resultado do clube. */
export type Role = Position | "coach";

export const MATCH_OUTCOMES = ["win", "draw", "loss"] as const;
export type MatchOutcome = (typeof MATCH_OUTCOMES)[number];

export const EVENT_TYPES = [
  /** Inclui gols de pênalti; não inclui gols contra. */
  "goal",
  "assist",
  "tackle",
  /** Não inclui pênaltis. */
  "shot_saved",
  /** Não inclui pênaltis nem finalizações bloqueadas. */
  "shot_off_target",
  /** Não inclui pênaltis defendidos. */
  "save",
  "penalty_saved",
  /** Atribuído ao goleiro que estava em campo, inclusive em gol contra. */
  "goal_conceded",
  /** Jogo sem sofrer gol. Vale zero na proposta original. */
  "clean_sheet",
  /** Primeiro amarelo. O segundo é informado só como `red_card`. */
  "yellow_card",
  "red_card",
  "own_goal",
  "penalty_missed",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

interface EventBase {
  /** Identificador estável do fato, igual em todas as suas correções. */
  id: string;
  /** Começa em 1 e aumenta a cada correção da fonte. */
  revision: number;
  /** Um fato anulado pela fonte continua registrado, mas não pontua. */
  status: "valid" | "cancelled";
  matchId: string;
  athleteId: string;
  /** Permite fontes que informam totais ("3 desarmes") em vez de lances. */
  quantity: number;
}

export type MatchEvent = EventBase &
  (
    | { type: Exclude<EventType, "red_card" | "penalty_missed" | "clean_sheet"> }
    | { type: "red_card"; cause: "direct" | "second_yellow" }
    /** `minutes`: tempo em campo sem o clube sofrer gol. */
    | { type: "clean_sheet"; minutes?: number }
    /** Resultado do clube, atribuído ao técnico. Quantidade sempre 1. */
    | { type: "match_result"; outcome: MatchOutcome }
    | { type: "penalty_missed"; outcome: "saved" | "off_target" | "woodwork" }
  );

export interface Athlete {
  id: string;
  position: Role;
}

/** Todos os pontos são centésimos inteiros: 800 equivale a 8 pontos. */
export type Points = number;

export interface Ruleset {
  id: string;
  version: number;
  points: Record<EventType, Record<Position, Points>>;
  /** 100 = sem bônus; 150 = 1,5x; 200 = 2x. Também multiplica negativos. */
  captainPercent: number;
  /** Pontos do técnico pelo resultado do clube. Obrigatório se houver técnico. */
  coach?: Record<MatchOutcome, Points>;
  /**
   * Minutos mínimos em campo para o jogo sem sofrer gol valer. Quando
   * definido, todo `clean_sheet` precisa informar `minutes`.
   */
  cleanSheetMinMinutes?: number;
  overlaps: {
    penaltySaved: "penalty_only" | "penalty_and_save";
    secondYellow: "red_only" | "yellow_and_red";
    penaltyMissed: "penalty_only" | "penalty_and_shot";
  };
}

/** Justificativa de uma parcela da pontuação. */
export interface ScoreLine {
  matchId: string;
  eventId: string;
  eventRevision: number;
  /** Regra aplicada. Pode diferir do tipo do fato quando há sobreposição. */
  rule: EventType | "match_result";
  quantity: number;
  unitPoints: Points;
  points: Points;
  note?:
    | "also_counts_as_save"
    | "also_counts_as_shot"
    | "replaced_by_red_card"
    | "too_few_minutes";
}

export interface AthleteScore {
  athleteId: string;
  position: Role;
  rulesetId: string;
  rulesetVersion: number;
  total: Points;
  lines: ScoreLine[];
}

export interface TeamScore {
  rulesetId: string;
  rulesetVersion: number;
  athletes: { athleteId: string; points: Points }[];
  captainId: string;
  captainBonus: Points;
  total: Points;
}

import type { Points, Position } from "./types.ts";

/**
 * Situação de um atleta na rodada:
 * - `played`: entrou em campo (para o técnico, o jogo do clube aconteceu);
 * - `did_not_play`: o jogo aconteceu, mas ele não entrou;
 * - `postponed`: o jogo do clube foi adiado ou cancelado.
 */
export type Participation = "played" | "did_not_play" | "postponed";

export interface ScoredLineup {
  starters: readonly { id: string; position: Position }[];
  coach: string | null;
  reserves: readonly { id: string; position: Position }[];
  captain: string;
}

export type SlotReason = "played" | "replaced_by_reserve" | "did_not_play" | "postponed";

export interface LineupSlot {
  /** Titular ou técnico escalado. */
  athleteId: string;
  role: "starter" | "coach";
  /** Quem pontuou na vaga: o próprio, o reserva que entrou ou ninguém. */
  countedId: string | null;
  reason: SlotReason;
  points: Points;
}

export interface LineupScore {
  slots: LineupSlot[];
  captainBonus: Points;
  /** Falso quando o capitão não entrou em campo e o bônus foi perdido. */
  captainPlayed: boolean;
  total: Points;
}

/**
 * Pontua uma escalação já salva. Regras decididas em 17/12/2026 e 20/12/2026:
 * - o reserva entra no lugar do primeiro titular da mesma posição que não
 *   entrou em campo, se o próprio reserva jogou;
 * - em jogo adiado, o titular vale zero e o reserva não entra;
 * - o técnico não tem reserva;
 * - o capitão que não entra em campo perde o bônus, e o reserva não o herda.
 *
 * `captainPercent` segue o regulamento: 150 = 1,5x, também nos negativos.
 */
export function scoreLineup(
  lineup: ScoredLineup,
  points: (athleteId: string) => Points,
  participation: (athleteId: string) => Participation,
  captainPercent: number,
): LineupScore {
  if (!lineup.starters.some(({ id }) => id === lineup.captain)) {
    throw new Error("O capitão precisa ser um titular");
  }
  const used = new Set<string>();
  const reserveFor = (position: Position) => {
    const reserve = lineup.reserves.find(
      (r) => r.position === position && !used.has(r.id),
    );
    if (!reserve || participation(reserve.id) !== "played") return null;
    used.add(reserve.id);
    return reserve.id;
  };

  const slots: LineupSlot[] = lineup.starters.map(({ id, position }) => {
    const status = participation(id);
    if (status === "played") {
      return { athleteId: id, role: "starter", countedId: id, reason: "played", points: points(id) };
    }
    if (status === "postponed") {
      return { athleteId: id, role: "starter", countedId: null, reason: "postponed", points: 0 };
    }
    const reserve = reserveFor(position);
    return reserve
      ? { athleteId: id, role: "starter", countedId: reserve, reason: "replaced_by_reserve", points: points(reserve) }
      : { athleteId: id, role: "starter", countedId: null, reason: "did_not_play", points: 0 };
  });

  if (lineup.coach !== null) {
    const status = participation(lineup.coach);
    slots.push(
      status === "played"
        ? { athleteId: lineup.coach, role: "coach", countedId: lineup.coach, reason: "played", points: points(lineup.coach) }
        : { athleteId: lineup.coach, role: "coach", countedId: null, reason: status, points: 0 },
    );
  }

  const captainPlayed = participation(lineup.captain) === "played";
  // `|| 0` evita o zero negativo quando não há bônus.
  const captainBonus = captainPlayed
    ? (points(lineup.captain) * (captainPercent - 100)) / 100 || 0
    : 0;
  return {
    slots,
    captainBonus,
    captainPlayed,
    total: slots.reduce((sum, slot) => sum + slot.points, 0) + captainBonus,
  };
}

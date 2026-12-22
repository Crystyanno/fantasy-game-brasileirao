import type { Formation } from "./rules";

export interface CarriedLineup {
  formation: Formation;
  starters: number[];
  coach: number | null;
  reserves: number[];
  captain: number | null;
}

/**
 * Prepara a escalação de uma rodada anterior como ponto de partida da nova.
 * Quem não está mais no mercado sai; o participante completa e salva. Nada é
 * trocado por conta própria, nem quando o custo passa do orçamento.
 */
export function carryLineup(
  previous: CarriedLineup,
  market: ReadonlySet<number>,
): { lineup: CarriedLineup; removed: number } {
  const kept = (id: number | null): id is number => id !== null && market.has(id);
  const starters = previous.starters.filter(kept);
  const reserves = previous.reserves.filter(kept);
  const coach = kept(previous.coach) ? previous.coach : null;
  return {
    lineup: {
      formation: previous.formation,
      starters,
      coach,
      reserves,
      captain: previous.captain !== null && starters.includes(previous.captain) ? previous.captain : null,
    },
    removed:
      previous.starters.length - starters.length +
      (previous.reserves.length - reserves.length) +
      (previous.coach !== null && coach === null ? 1 : 0),
  };
}

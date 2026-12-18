import {
  BUDGET,
  FORMATIONS,
  MAX_RESERVES,
  PLAYER_POSITIONS,
  POSITION_LABELS,
  STARTERS,
  isFormation,
  type Position,
} from "./rules";

export interface MarketAthlete {
  id: number;
  position: Position;
  /** Centésimos de moeda. */
  price: number;
}

export interface LineupInput {
  formation: string;
  starters: readonly number[];
  coach: number | null;
  reserves: readonly number[];
  captain: number | null;
}

/**
 * Códigos iguais aos que a função `save_lineup` do banco devolve, para que as
 * mensagens sejam as mesmas venham de onde vierem.
 */
export const LINEUP_ERRORS = {
  formacao: "Escolha uma das formações da lista.",
  titulares: "A escalação precisa de 11 jogadores titulares nas posições da formação.",
  tecnico: "Escolha um técnico.",
  reservas: "Escolha no máximo 4 reservas, um por posição de jogador.",
  reserva_cara: "Cada reserva pode custar no máximo o mesmo que o titular mais barato da posição.",
  repetido: "Um atleta não pode aparecer duas vezes na escalação.",
  fora_do_mercado: "Há atletas que não estão no mercado desta rodada.",
  capitao: "Escolha o capitão entre os jogadores titulares.",
  orcamento: "O custo dos titulares e do técnico passa do orçamento de 100 moedas.",
  mercado_fechado: "O mercado desta rodada está fechado.",
  sem_time: "Crie o seu time antes de escalar.",
} as const;

export type LineupErrorCode = keyof typeof LINEUP_ERRORS;

export interface LineupCheck {
  errors: LineupErrorCode[];
  /** Custo de titulares e técnico, em centésimos. Reservas não contam. */
  cost: number;
  /** Orçamento menos o custo. Negativo indica escalação recusada. */
  balance: number;
  /** Titulares escolhidos por posição, para mostrar o que falta. */
  filled: Record<Position, number>;
}

/**
 * Confere uma escalação contra o mercado da rodada. Só informa problemas; não
 * corrige nada. Os erros vêm na ordem de `LINEUP_ERRORS`, sem repetição.
 */
export function checkLineup(
  input: LineupInput,
  market: ReadonlyMap<number, MarketAthlete>,
): LineupCheck {
  const found = new Set<LineupErrorCode>();
  const filled: Record<Position, number> = {
    goalkeeper: 0, defender: 0, midfielder: 0, forward: 0, coach: 0,
  };
  const athlete = (id: number) => {
    const entry = market.get(id);
    if (!entry) found.add("fora_do_mercado");
    return entry;
  };

  const all = [...input.starters, ...input.reserves, ...(input.coach === null ? [] : [input.coach])];
  if (new Set(all).size !== all.length) found.add("repetido");

  let cost = 0;
  const cheapestStarter = new Map<Position, number>();
  for (const id of input.starters) {
    const entry = athlete(id);
    if (!entry) continue;
    cost += entry.price;
    filled[entry.position] += 1;
    const cheapest = cheapestStarter.get(entry.position);
    if (cheapest === undefined || entry.price < cheapest) cheapestStarter.set(entry.position, entry.price);
  }

  if (!isFormation(input.formation)) {
    found.add("formacao");
  } else {
    const wanted = FORMATIONS[input.formation];
    const matches =
      input.starters.length === STARTERS &&
      filled.coach === 0 &&
      PLAYER_POSITIONS.every((position) => filled[position] === wanted[position]);
    if (!matches) found.add("titulares");
  }

  if (input.coach === null) {
    found.add("tecnico");
  } else {
    const coach = athlete(input.coach);
    if (coach) {
      if (coach.position === "coach") cost += coach.price;
      else found.add("tecnico");
    }
  }

  const reservePositions = new Set<Position>();
  if (input.reserves.length > MAX_RESERVES) found.add("reservas");
  for (const id of input.reserves) {
    const entry = athlete(id);
    if (!entry) continue;
    if (entry.position === "coach" || reservePositions.has(entry.position)) found.add("reservas");
    reservePositions.add(entry.position);
    const limit = cheapestStarter.get(entry.position);
    if (limit !== undefined && entry.price > limit) found.add("reserva_cara");
  }

  if (input.captain === null || !input.starters.includes(input.captain)) found.add("capitao");
  if (cost > BUDGET) found.add("orcamento");

  const order = Object.keys(LINEUP_ERRORS) as LineupErrorCode[];
  return {
    errors: order.filter((code) => found.has(code)),
    cost,
    balance: BUDGET - cost,
    filled,
  };
}

/** Texto curto para listas: "Meia, 12,50 moedas". */
export function describeAthlete(athlete: MarketAthlete) {
  return `${POSITION_LABELS[athlete.position]}, ${formatCoins(athlete.price)} moedas`;
}

/** 1250 → "12,50". */
export function formatCoins(hundredths: number) {
  const sign = hundredths < 0 ? "-" : "";
  const value = Math.abs(hundredths);
  return `${sign}${Math.trunc(value / 100)},${String(value % 100).padStart(2, "0")}`;
}

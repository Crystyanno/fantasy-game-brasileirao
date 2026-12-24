import type { CarriedLineup } from "./carry";
import { BUDGET, type PlayerPosition, type Position } from "./rules";
import type { MarketAthlete } from "./validate";

/**
 * Mudanças feitas na tela, antes de salvar. Nenhuma função altera a escalação
 * recebida, e nenhuma confere as regras: isso é de `checkLineup` e do banco.
 */
export type Draft = CarriedLineup;

/** Vaga aberta para escolha. `replaces` é quem já está nela. */
export type Slot = { replaces: number | null } & (
  | { role: "starter" | "reserve"; position: PlayerPosition }
  | { role: "coach"; position: "coach" }
);

export function removeAthlete(draft: Draft, id: number): Draft {
  return {
    ...draft,
    starters: draft.starters.filter((item) => item !== id),
    reserves: draft.reserves.filter((item) => item !== id),
    coach: draft.coach === id ? null : draft.coach,
    captain: draft.captain === id ? null : draft.captain,
  };
}

/** Põe o atleta na vaga. Quem sai leva a faixa: o capitão novo é escolha do participante. */
export function placeAthlete(draft: Draft, slot: Slot, id: number): Draft {
  const { replaces } = slot;
  const put = (list: number[]) =>
    replaces !== null && list.includes(replaces)
      ? list.map((item) => (item === replaces ? id : item))
      : [...list, id];
  if (slot.role === "coach") return { ...draft, coach: id };
  if (slot.role === "reserve") return { ...draft, reserves: put(draft.reserves) };
  return {
    ...draft,
    starters: put(draft.starters),
    captain: draft.captain === replaces ? null : draft.captain,
  };
}

/**
 * Maior preço que cabe na vaga, em centésimos: o saldo mais o preço de quem
 * sai ou, para o reserva, o preço do titular mais barato da posição.
 * `null` indica que ainda não há limite.
 */
export function priceLimit(
  draft: Draft,
  slot: Slot,
  market: ReadonlyMap<number, MarketAthlete>,
): number | null {
  const price = (id: number | null) => (id === null ? 0 : (market.get(id)?.price ?? 0));
  if (slot.role === "reserve") {
    const prices = draft.starters
      .filter((id) => market.get(id)?.position === slot.position)
      .map(price);
    return prices.length > 0 ? Math.min(...prices) : null;
  }
  const cost = [...draft.starters, draft.coach].reduce<number>((sum, id) => sum + price(id), 0);
  return BUDGET - cost + price(slot.replaces);
}

/** Atletas da posição que ainda não estão no time, na ordem do mercado. */
export function listCandidates<T extends { id: number; position: Position; price: number; name: string; club: string }>(
  market: readonly T[],
  draft: Draft,
  slot: Slot,
  filter: { name?: string; club?: string; maxPrice?: number | null },
): T[] {
  const chosen = new Set([...draft.starters, ...draft.reserves, draft.coach]);
  const name = normalize(filter.name ?? "");
  const maxPrice = filter.maxPrice ?? Infinity;
  return market.filter(
    (entry) =>
      entry.position === slot.position &&
      !chosen.has(entry.id) &&
      entry.price <= maxPrice &&
      (!filter.club || entry.club === filter.club) &&
      (!name || normalize(entry.name).includes(name)),
  );
}

/** A ordem dos atletas não importa. */
export function sameLineup(a: Draft, b: Draft) {
  const key = ({ formation, starters, coach, reserves, captain }: Draft) =>
    JSON.stringify([formation, [...starters].sort(), coach, [...reserves].sort(), captain]);
  return key(a) === key(b);
}

/** Sem acentos nem maiúsculas: "Fictício" e "ficticio" são a mesma busca. */
function normalize(text: string) {
  return text.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

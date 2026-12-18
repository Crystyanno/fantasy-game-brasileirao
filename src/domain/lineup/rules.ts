/**
 * Regras de time e mercado decididas em 17/12/2026 (docs/03-regulamento.md).
 * O banco aplica as mesmas regras na função `save_lineup`; mudar uma exige
 * mudar a outra e os testes das duas.
 */

export const PLAYER_POSITIONS = [
  "goalkeeper",
  "defender",
  "midfielder",
  "forward",
] as const;

export type PlayerPosition = (typeof PLAYER_POSITIONS)[number];
export type Position = PlayerPosition | "coach";

export const POSITION_LABELS: Record<Position, string> = {
  goalkeeper: "Goleiro",
  defender: "Defensor",
  midfielder: "Meia",
  forward: "Atacante",
  coach: "Técnico",
};

/** Jogadores titulares por posição em cada formação, sempre com um goleiro. */
export const FORMATIONS = {
  "4-3-3": { goalkeeper: 1, defender: 4, midfielder: 3, forward: 3 },
  "4-4-2": { goalkeeper: 1, defender: 4, midfielder: 4, forward: 2 },
  "3-5-2": { goalkeeper: 1, defender: 3, midfielder: 5, forward: 2 },
  "3-4-3": { goalkeeper: 1, defender: 3, midfielder: 4, forward: 3 },
  "4-5-1": { goalkeeper: 1, defender: 4, midfielder: 5, forward: 1 },
} as const satisfies Record<string, Record<PlayerPosition, number>>;

export type Formation = keyof typeof FORMATIONS;

export const STARTERS = 11;
export const MAX_RESERVES = 4;

/**
 * Orçamento em centésimos de moeda: 100 moedas. Preços também são inteiros em
 * centésimos, para que somas nunca tenham erro de arredondamento.
 */
export const BUDGET = 10_000;

export function isFormation(value: string): value is Formation {
  return Object.hasOwn(FORMATIONS, value);
}

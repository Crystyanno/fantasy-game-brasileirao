import { describe, expect, it } from "vitest";
import { BUDGET, FORMATIONS, PLAYER_POSITIONS, type Position } from "@/domain/lineup/rules";
import {
  LINEUP_ERRORS,
  checkLineup,
  formatCoins,
  type LineupInput,
  type MarketAthlete,
} from "@/domain/lineup/validate";

/** Mercado de teste: 6 atletas por posição, ids e preços previsíveis. */
function buildMarket(price = 500) {
  const market = new Map<number, MarketAthlete>();
  const byPosition: Record<Position, number[]> = {
    goalkeeper: [], defender: [], midfielder: [], forward: [], coach: [],
  };
  let id = 1;
  for (const position of [...PLAYER_POSITIONS, "coach"] as const) {
    for (let i = 0; i < 6; i += 1) {
      market.set(id, { id, position, price });
      byPosition[position].push(id);
      id += 1;
    }
  }
  return { market, byPosition };
}

const { market, byPosition: ids } = buildMarket();

/** Escalação válida em 4-3-3, com um reserva por posição. */
function valid(overrides: Partial<LineupInput> = {}): LineupInput {
  const starters = [
    ids.goalkeeper[0],
    ...ids.defender.slice(0, 4),
    ...ids.midfielder.slice(0, 3),
    ...ids.forward.slice(0, 3),
  ];
  return {
    formation: "4-3-3",
    starters,
    coach: ids.coach[0],
    reserves: [ids.goalkeeper[1], ids.defender[4], ids.midfielder[3], ids.forward[3]],
    captain: starters[10],
    ...overrides,
  };
}

const withPrice = (id: number, price: number) => {
  const copy = new Map(market);
  copy.set(id, { ...market.get(id)!, price });
  return copy;
};

describe("escalação válida", () => {
  it("aceita e calcula custo e saldo sem contar reservas", () => {
    const result = checkLineup(valid(), market);
    expect(result.errors).toEqual([]);
    expect(result.cost).toBe(12 * 500);
    expect(result.balance).toBe(BUDGET - 12 * 500);
    expect(result.filled).toEqual({ goalkeeper: 1, defender: 4, midfielder: 3, forward: 3, coach: 0 });
  });

  it.each(Object.entries(FORMATIONS))("aceita a formação %s", (formation, counts) => {
    const starters = PLAYER_POSITIONS.flatMap((position) => ids[position].slice(0, counts[position]));
    const result = checkLineup(valid({ formation, starters, reserves: [], captain: starters[0] }), market);
    expect(result.errors).toEqual([]);
  });

  it("aceita escalação sem reservas", () => {
    expect(checkLineup(valid({ reserves: [] }), market).errors).toEqual([]);
  });

  it("aceita custo exatamente igual ao orçamento", () => {
    // 11 titulares a 500 = 5500; o técnico completa 10 000.
    const result = checkLineup(valid(), withPrice(ids.coach[0], BUDGET - 11 * 500));
    expect(result.errors).toEqual([]);
    expect(result.balance).toBe(0);
  });

  it("aceita reserva com o mesmo preço do titular mais barato da posição", () => {
    expect(checkLineup(valid(), market).errors).not.toContain("reserva_cara");
  });
});

describe("escalação recusada", () => {
  it.each<[string, Partial<LineupInput>, string]>([
    ["formação fora da lista", { formation: "5-4-1" }, "formacao"],
    ["formação vazia", { formation: "" }, "formacao"],
    ["titulares que não batem com a formação", { formation: "3-5-2" }, "titulares"],
    ["10 titulares", { starters: valid().starters.slice(0, 10), captain: valid().starters[0] }, "titulares"],
    ["técnico entre os titulares", { starters: [...valid().starters.slice(0, 10), ids.coach[1]], captain: valid().starters[0] }, "titulares"],
    ["sem técnico", { coach: null }, "tecnico"],
    ["jogador no lugar do técnico", { coach: ids.forward[5] }, "tecnico"],
    ["5 reservas", { reserves: [...valid().reserves, ids.forward[4]] }, "reservas"],
    ["dois reservas da mesma posição", { reserves: [ids.forward[3], ids.forward[4]] }, "reservas"],
    ["técnico como reserva", { reserves: [ids.coach[1]] }, "reservas"],
    ["atleta repetido", { reserves: [valid().starters[1]] }, "repetido"],
    ["técnico repetido como reserva", { reserves: [ids.coach[0]] }, "repetido"],
    ["atleta fora do mercado", { reserves: [999] }, "fora_do_mercado"],
    ["sem capitão", { captain: null }, "capitao"],
    ["técnico como capitão", { captain: ids.coach[0] }, "capitao"],
    ["reserva como capitão", { captain: ids.forward[3] }, "capitao"],
  ])("recusa %s", (_, overrides, code) => {
    expect(checkLineup(valid(overrides), market).errors).toContain(code);
  });

  it("recusa custo um centésimo acima do orçamento e mostra saldo negativo", () => {
    const result = checkLineup(valid(), withPrice(ids.coach[0], BUDGET - 11 * 500 + 1));
    expect(result.errors).toEqual(["orcamento"]);
    expect(result.balance).toBe(-1);
  });

  it("recusa reserva mais caro que o titular mais barato da posição", () => {
    const result = checkLineup(valid(), withPrice(ids.forward[3], 501));
    expect(result.errors).toEqual(["reserva_cara"]);
  });

  it("não deixa o reserva caro escapar do orçamento: ele não entra no custo", () => {
    const result = checkLineup(valid(), withPrice(ids.forward[3], 9_999));
    expect(result.cost).toBe(12 * 500);
    expect(result.errors).toEqual(["reserva_cara"]);
  });

  it("lista cada erro uma vez, na ordem das mensagens", () => {
    const result = checkLineup(
      { formation: "x", starters: [998, 999], coach: null, reserves: [999], captain: null },
      market,
    );
    const order = Object.keys(LINEUP_ERRORS);
    expect(result.errors).toEqual([...new Set(result.errors)]);
    expect([...result.errors].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(result.errors);
    expect(result.errors).toEqual(["formacao", "tecnico", "repetido", "fora_do_mercado", "capitao"]);
  });
});

describe("saldo nunca fica negativo numa escalação aceita", () => {
  it("vale para 2 000 escalações com preços sorteados", () => {
    let seed = 42;
    const next = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return seed;
    };
    let accepted = 0;
    for (let i = 0; i < 2_000; i += 1) {
      const prices = new Map<number, MarketAthlete>();
      for (const [id, entry] of market) prices.set(id, { ...entry, price: 100 + (next() % 1_400) });
      const result = checkLineup(valid({ reserves: [] }), prices);
      if (result.errors.length === 0) {
        accepted += 1;
        expect(result.balance).toBeGreaterThanOrEqual(0);
      } else {
        expect(result.errors).toEqual(["orcamento"]);
        expect(result.balance).toBeLessThan(0);
      }
    }
    // O sorteio precisa produzir os dois casos para o teste ter valor.
    expect(accepted).toBeGreaterThan(100);
    expect(accepted).toBeLessThan(1_900);
  });
});

describe("formatação de moedas", () => {
  it.each([
    [0, "0,00"],
    [5, "0,05"],
    [1250, "12,50"],
    [10_000, "100,00"],
    [-1, "-0,01"],
  ])("%i centésimos viram %s", (value, text) => {
    expect(formatCoins(value)).toBe(text);
  });
});

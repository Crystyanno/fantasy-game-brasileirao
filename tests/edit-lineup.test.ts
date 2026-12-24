import { describe, expect, it } from "vitest";
import {
  listCandidates,
  placeAthlete,
  priceLimit,
  removeAthlete,
  sameLineup,
  type Draft,
  type Slot,
} from "@/domain/lineup/edit";
import type { Position } from "@/domain/lineup/rules";

const athlete = (id: number, position: Position, price: number, name = `Atleta ${id}`, club = "Clube A") => ({
  id, position, price, name, club,
});
const MARKET = [
  athlete(1, "goalkeeper", 1200),
  athlete(2, "defender", 900, "José Fictício"),
  athlete(3, "defender", 500, "Outro", "Clube B"),
  athlete(4, "defender", 400),
  athlete(5, "coach", 800),
  athlete(6, "coach", 700),
];
const byId = new Map(MARKET.map((entry) => [entry.id, entry]));
const DRAFT: Draft = { formation: "4-3-3", starters: [1, 2], coach: 5, reserves: [4], captain: 2 };
const defender = (replaces: number | null): Slot => ({ role: "starter", position: "defender", replaces });

describe("mudanças na escalação antes de salvar", () => {
  it("preenche uma vaga vazia sem mexer no resto", () => {
    expect(placeAthlete(DRAFT, defender(null), 3)).toEqual({ ...DRAFT, starters: [1, 2, 3] });
  });

  it("troca no mesmo lugar, e quem sai perde a faixa de capitão", () => {
    expect(placeAthlete(DRAFT, defender(2), 3)).toEqual({ ...DRAFT, starters: [1, 3], captain: null });
  });

  it("trocar outro titular mantém o capitão", () => {
    const slot: Slot = { role: "starter", position: "goalkeeper", replaces: 1 };
    expect(placeAthlete(DRAFT, slot, 9).captain).toBe(2);
  });

  it("troca o reserva e o técnico", () => {
    expect(placeAthlete(DRAFT, { role: "reserve", position: "defender", replaces: 4 }, 3).reserves).toEqual([3]);
    expect(placeAthlete(DRAFT, { role: "coach", position: "coach", replaces: 5 }, 6).coach).toBe(6);
  });

  it("remove de qualquer lugar e nunca altera a escalação recebida", () => {
    const before = structuredClone(DRAFT);
    expect(removeAthlete(DRAFT, 2)).toEqual({ ...DRAFT, starters: [1], captain: null });
    expect(removeAthlete(DRAFT, 4).reserves).toEqual([]);
    expect(removeAthlete(DRAFT, 5).coach).toBeNull();
    expect(DRAFT).toEqual(before);
  });
});

describe("preço que cabe na vaga", () => {
  it("vaga vazia: o saldo de titulares e técnico, sem contar reservas", () => {
    expect(priceLimit(DRAFT, defender(null), byId)).toBe(10_000 - 1200 - 900 - 800);
  });

  it("troca: soma o preço de quem sai", () => {
    expect(priceLimit(DRAFT, defender(2), byId)).toBe(10_000 - 1200 - 800);
    expect(priceLimit(DRAFT, { role: "coach", position: "coach", replaces: 5 }, byId)).toBe(10_000 - 1200 - 900);
  });

  it("reserva: o titular mais barato da posição, ou nenhum limite sem titulares", () => {
    const draft = { ...DRAFT, starters: [1, 2, 3] };
    expect(priceLimit(draft, { role: "reserve", position: "defender", replaces: null }, byId)).toBe(500);
    expect(priceLimit(draft, { role: "reserve", position: "forward", replaces: null }, byId)).toBeNull();
  });
});

describe("quem pode entrar na vaga", () => {
  const ids = (filter: Parameters<typeof listCandidates>[3], draft = DRAFT) =>
    listCandidates(MARKET, draft, defender(null), filter).map((entry) => entry.id);
  const empty = { ...DRAFT, starters: [], reserves: [] };

  it("só atletas da posição que não estão no time", () => {
    expect(ids({})).toEqual([3]);
    expect(ids({}, empty)).toEqual([2, 3, 4]);
  });

  it("filtra por nome sem acento, clube e preço", () => {
    expect(ids({ name: " jose FICT" }, empty)).toEqual([2]);
    expect(ids({ club: "Clube B" }, empty)).toEqual([3]);
    expect(ids({ maxPrice: 500 }, empty)).toEqual([3, 4]);
    expect(ids({ maxPrice: 0 }, empty)).toEqual([]);
    expect(ids({ maxPrice: null }, empty)).toEqual([2, 3, 4]);
  });
});

describe("há algo a salvar?", () => {
  it("ignora a ordem e percebe cada mudança", () => {
    expect(sameLineup(DRAFT, { ...DRAFT, starters: [2, 1] })).toBe(true);
    for (const change of [
      { formation: "4-4-2" }, { starters: [1] }, { coach: 6 }, { reserves: [] }, { captain: 1 },
    ] as Partial<Draft>[]) {
      expect(sameLineup(DRAFT, { ...DRAFT, ...change })).toBe(false);
    }
  });
});

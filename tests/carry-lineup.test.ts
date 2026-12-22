import { expect, it } from "vitest";
import { carryLineup } from "@/domain/lineup/carry";

const previous = { formation: "4-3-3" as const, starters: [1, 2, 3], coach: 9, reserves: [4, 5], captain: 2 };

it("repete a escalação quando todos continuam no mercado", () => {
  expect(carryLineup(previous, new Set([1, 2, 3, 4, 5, 9]))).toEqual({ lineup: previous, removed: 0 });
});

it("tira quem saiu do mercado, sem pôr ninguém no lugar", () => {
  expect(carryLineup(previous, new Set([1, 3, 5]))).toEqual({
    lineup: { formation: "4-3-3", starters: [1, 3], coach: null, reserves: [5], captain: null },
    removed: 3,
  });
});

it("não altera a escalação original", () => {
  carryLineup(previous, new Set());
  expect(previous.starters).toEqual([1, 2, 3]);
});

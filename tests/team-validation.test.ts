import { describe, expect, it } from "vitest";
import { lineupErrorFromDatabase, readLineup, readTeamName } from "@/lib/team-validation";

const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

const lineup = (value: unknown) => form({ lineup: JSON.stringify(value) });
const valid = {
  roundId: 1,
  formation: "4-3-3",
  starters: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  coach: 12,
  reserves: [13],
  captain: 11,
};

describe("nome do time", () => {
  it("aceita nome válido sem espaços nas pontas", () => {
    expect(readTeamName(form({ name: "  Time da Ana " }))).toEqual({ value: "Time da Ana" });
  });

  it.each([["curto", "A"], ["longo", "x".repeat(41)], ["com quebra de linha", "a\nb"], ["ausente", ""]])(
    "recusa nome %s",
    (_, name) => {
      expect(readTeamName(form({ name })).error).toBeDefined();
    },
  );
});

describe("escalação enviada", () => {
  it("lê uma escalação bem formada", () => {
    expect(readLineup(lineup(valid))).toEqual({
      roundId: 1,
      input: { formation: "4-3-3", starters: valid.starters, coach: 12, reserves: [13], captain: 11 },
    });
  });

  it("aceita técnico e capitão vazios: quem recusa é a regra do jogo", () => {
    expect(readLineup(lineup({ ...valid, coach: null, captain: null }))?.input).toMatchObject({
      coach: null,
      captain: null,
    });
  });

  it.each<[string, FormData]>([
    ["sem campo", form({})],
    ["JSON inválido", form({ lineup: "{" })],
    ["texto gigante", form({ lineup: "x".repeat(2_001) })],
    ["rodada ausente", lineup({ ...valid, roundId: undefined })],
    ["id negativo", lineup({ ...valid, starters: [-1] })],
    ["id fracionado", lineup({ ...valid, reserves: [1.5] })],
    ["id em texto", lineup({ ...valid, coach: "12" })],
    ["lista enorme", lineup({ ...valid, starters: Array.from({ length: 21 }, (_, i) => i + 1) })],
    ["formação não textual", lineup({ ...valid, formation: 433 })],
    ["capitão ausente", lineup({ ...valid, captain: undefined })],
    ["lista nula", lineup(null)],
  ])("recusa %s", (_, data) => {
    expect(readLineup(data)).toBeNull();
  });
});

describe("erros vindos do banco", () => {
  it("reconhece só os códigos conhecidos", () => {
    expect(lineupErrorFromDatabase("escalacao:orcamento")).toBe("orcamento");
    expect(lineupErrorFromDatabase("ERROR: escalacao:capitao")).toBe("capitao");
    expect(lineupErrorFromDatabase("escalacao:toString")).toBeNull();
    expect(lineupErrorFromDatabase("permission denied")).toBeNull();
    expect(lineupErrorFromDatabase(undefined)).toBeNull();
  });
});

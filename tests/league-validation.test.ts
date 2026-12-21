import { describe, expect, it } from "vitest";
import { NOTE_LABELS, RULE_LABELS, formatPoints } from "@/domain/scoring/labels";
import { EVENT_TYPES } from "@/domain/scoring/types";
import {
  LEAGUE_ERRORS,
  leagueErrorFromDatabase,
  readInviteCode,
  readLeagueId,
  readLeagueName,
} from "@/lib/league-validation";
import { readNumberParam } from "@/lib/params";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

describe("nome da liga", () => {
  it.each([["Amigos"], ["  Liga do Trabalho  "], ["Ação ⚽"], ["a".repeat(40)]])("aceita %j", (name) => {
    expect(readLeagueName(form({ name }))).toEqual({ value: name.trim() });
  });

  it.each([[""], ["x"], ["a".repeat(41)], ["Liga\nnova"], ["Liga\tnova"]])("recusa %j", (name) => {
    expect(readLeagueName(form({ name })).error).toBe(LEAGUE_ERRORS.nome);
  });

  it("recusa quando o campo não vem", () => {
    expect(readLeagueName(new FormData()).error).toBe(LEAGUE_ERRORS.nome);
  });
});

describe("código de convite", () => {
  it("aceita maiúsculas e espaços, e devolve o código normalizado", () => {
    expect(readInviteCode(form({ code: " 3F9A 0C12 B4E5 D6A7 " }))).toEqual({ value: "3f9a0c12b4e5d6a7" });
  });

  it.each([["3f9a0c12b4e5d6a"], ["3f9a0c12b4e5d6a7f"], ["3f9a0c12b4e5d6ag"], [""], ["' or 1=1 --"]])(
    "recusa %j",
    (code) => {
      expect(readInviteCode(form({ code })).error).toBeDefined();
    },
  );

  it("não guarda textos enormes", () => {
    expect(readInviteCode(form({ code: "x".repeat(10_000) })).value.length).toBeLessThanOrEqual(100);
  });
});

describe("identificadores do endereço e do formulário", () => {
  it.each([
    ["3", 3],
    ["0", null],
    ["-1", null],
    ["1.5", null],
    ["abc", null],
    ["9999999999", null],
    [undefined, null],
    [["2", "3"], 2],
  ])("parâmetro %j vira %j", (value, expected) => {
    expect(readNumberParam(value as string | string[] | undefined)).toBe(expected);
  });

  it.each([
    ["12", 12],
    ["0", null],
    ["x", null],
    ["", null],
  ])("liga %j vira %j", (league, expected) => {
    expect(readLeagueId(form({ league }))).toBe(expected);
  });
});

describe("erros do banco", () => {
  it.each([
    ["liga:convite_invalido", "convite_invalido"],
    ["liga:dono_nao_sai", "dono_nao_sai"],
    ["liga:sem_time", "sem_time"],
    ['new row for relation "leagues" violates check constraint "leagues_name_valid"', "nome"],
    ["liga:inventado", null],
    ["outro erro", null],
    [undefined, null],
  ])("%j vira %j", (message, expected) => {
    expect(leagueErrorFromDatabase(message)).toBe(expected);
  });
});

describe("rótulos dos pontos", () => {
  it("todo tipo de lance e toda observação têm nome", () => {
    for (const type of [...EVENT_TYPES, "match_result" as const]) {
      expect(RULE_LABELS[type]).toMatch(/\S/);
    }
    expect(Object.keys(NOTE_LABELS).sort()).toEqual(["replaced_by_red_card", "too_few_minutes"]);
  });

  it.each([
    [0, "0,00"],
    [1250, "12,50"],
    [-50, "-0,50"],
    [-1505, "-15,05"],
    [600, "6,00"],
  ])("%i vira %s", (value, text) => {
    expect(formatPoints(value)).toBe(text);
  });
});

import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { authErrorMessage, readTotpCode } from "@/lib/account-validation";
import {
  ADMIN_ERRORS,
  adminErrorMessage,
  describeChange,
  describeLance,
  kickoffInput,
  lanceTypes,
  readEvent,
  readInteger,
  readKickoff,
  readMarketStatus,
  readMatchStatus,
  readReason,
} from "@/lib/admin-validation";

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

describe("motivo e confirmação", () => {
  it("exige os dois", () => {
    expect(readReason(form({ reason: " Correção da súmula ", confirm: "sim" }))).toEqual({ reason: "Correção da súmula" });
    expect(readReason(form({ reason: "Correção da súmula" })).error).toMatch("confirmação");
    expect(readReason(form({ reason: "Correção da súmula", confirm: "on" })).error).toBeDefined();
  });

  it.each(["", "ab", "  ab  ", "x".repeat(201), "duas\nlinhas"])("recusa o motivo %j", (reason) => {
    expect(readReason(form({ reason, confirm: "sim" })).error).toBe(ADMIN_ERRORS["admin:motivo"]);
  });
});

describe("campos", () => {
  it("lê inteiros só dentro dos limites", () => {
    const read = (value: string) => readInteger(form({ n: value }), "n", 0, 130);
    expect([read("0"), read("130"), read(" 90 ")]).toEqual([0, 130, 90]);
    expect(["131", "-1", "1.5", "1e2", "", "abc"].map(read)).toEqual(Array(6).fill(null));
    expect(readInteger(new FormData(), "n", 0, 130)).toBeNull();
  });

  it("só aceita situações conhecidas", () => {
    expect(readMarketStatus(form({ status: "open" }))).toBe("open");
    expect(readMarketStatus(form({ status: "aberto" }))).toBeNull();
    expect(readMatchStatus(form({ status: "postponed" }))).toBe("postponed");
    expect(readMatchStatus(form({ status: "toString" }))).toBeNull();
  });

  it("lê o horário como de Brasília, e o mostra igual", () => {
    const iso = readKickoff(form({ kickoff: "2027-01-31T22:30" }));
    expect(iso).toBe("2027-02-01T01:30:00.000Z");
    expect(kickoffInput(iso!)).toBe("2027-01-31T22:30");
  });

  it.each(["", "2027-02-31T10:00", "2027-01-31", "31/01/2027 10:00", "2027-01-31T25:00"])("recusa o horário %j", (kickoff) => {
    expect(readKickoff(form({ kickoff }))).toBeNull();
  });

  it("lê o código do autenticador com ou sem espaço", () => {
    expect(readTotpCode(form({ code: "123 456" }))).toEqual({ value: "123456" });
    for (const code of ["", "12345", "1234567", "12345a"]) {
      expect(readTotpCode(form({ code })).error).toBeDefined();
    }
  });
});

describe("lances", () => {
  const base = { event_key: "manual-1", revision: "1", match: "3", athlete: "7", type: "goal", status: "valid", quantity: "2" };

  it("ignora detalhes que não são do tipo escolhido", () => {
    expect(readEvent(form({ ...base, cause: "direct", outcome: "win", minutes: "90" }))).toEqual({
      key: "manual-1", revision: 1, match: 3, athlete: 7, type: "goal", status: "valid",
      quantity: 2, cause: null, outcome: null, minutes: null,
    });
  });

  it("lê os detalhes de cada tipo", () => {
    expect(readEvent(form({ ...base, type: "red_card", cause: "second_yellow" }))).toMatchObject({ cause: "second_yellow", quantity: 1 });
    expect(readEvent(form({ ...base, type: "match_result", outcome: "draw" }))).toMatchObject({ outcome: "draw", quantity: 1 });
    expect(readEvent(form({ ...base, type: "penalty_missed", outcome: "woodwork" }))).toMatchObject({ outcome: "woodwork" });
    expect(readEvent(form({ ...base, type: "clean_sheet", minutes: "75" }))).toMatchObject({ minutes: 75 });
  });

  it.each([
    [{ type: "red_card" }],
    [{ type: "match_result", outcome: "saved" }],
    [{ type: "penalty_missed", outcome: "win" }],
    [{ type: "clean_sheet" }],
    [{ type: "bicicleta" }],
    [{ quantity: "0" }],
    [{ revision: "0" }],
    [{ athlete: "" }],
    [{ status: "talvez" }],
    [{ event_key: "" }],
  ])("recusa %j", (change) => {
    expect(readEvent(form({ ...base, ...change }))).toBeNull();
  });

  it("o técnico só tem o resultado do clube", () => {
    expect(lanceTypes("coach")).toEqual(["match_result"]);
    expect(lanceTypes("forward")).not.toContain("match_result");
  });

  it("descreve o lance", () => {
    expect(describeLance({ type: "tackle", quantity: 3 })).toBe("Desarme (3x)");
    expect(describeLance({ type: "red_card", quantity: 1, cause: "direct" })).toBe("Cartão vermelho (direto)");
    expect(describeLance({ type: "match_result", quantity: 1, outcome: "win" })).toBe("Resultado do clube (vitória)");
    expect(describeLance({ type: "clean_sheet", quantity: 1, minutes: 90 })).toBe("Jogo sem sofrer gol (90 min)");
  });
});

describe("registro de ações", () => {
  const options = { formatDate: (iso: string) => `[${iso}]`, athleteName: (id: number) => `Atleta ${id}` };
  it.each([
    ["market", { market_status: "closed" }, { market_status: "open" }, "fechado → aberto"],
    ["prices_copied", null, { athletes: 500 }, "500 atletas, da rodada anterior"],
    ["kickoff", { kickoff_at: null }, { kickoff_at: "x" }, "sem horário → [x]"],
    ["match_status", { status: "live" }, { status: "finished" }, "em andamento → encerrado"],
    ["minutes", null, { minutes: 0 }, "0 min"],
    ["scoring", { run_id: 1 }, { run_id: 2 }, "nº 1 → nº 2"],
    ["admin_granted", null, null, ""],
    [
      "event",
      { type: "goal", quantity: 1, status: "valid", athlete_id: 1 },
      { type: "goal", quantity: 1, status: "cancelled", athlete_id: 1 },
      "Gol → Gol, anulado",
    ],
    [
      "event",
      { type: "goal", quantity: 1, status: "valid", athlete_id: 1 },
      { type: "goal", quantity: 1, status: "valid", athlete_id: 2 },
      "Gol, de Atleta 1 → Gol, de Atleta 2",
    ],
  ] as const)("%s: %j e %j", (action, before, after, text) => {
    expect(describeChange(action, before, after, options)).toBe(text);
  });
});

describe("mensagens", () => {
  it("todo erro que as funções de administração podem devolver tem mensagem", () => {
    const sql = readdirSync("supabase/migrations")
      .filter((name) => name >= "20261220")
      .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
      .join("\n");
    const codes = new Set([...sql.matchAll(/raise exception '((?:admin|rodada|jogo|apuracao):\w+)'/g)].map((m) => m[1]));
    // Só aparecem no SQL Editor.
    codes.delete("admin:conta_inexistente");
    codes.delete("admin:sem_autenticador");
    expect(codes.size).toBeGreaterThan(20);
    expect([...codes].sort()).toEqual(Object.keys(ADMIN_ERRORS).sort());
  });

  it("não mostra ao usuário um erro desconhecido", () => {
    expect(adminErrorMessage("admin:motivo")).toBe(ADMIN_ERRORS["admin:motivo"]);
    for (const message of ["relation x does not exist", "admin:inventado", undefined]) {
      expect(adminErrorMessage(message)).toMatch("Não foi possível");
    }
    expect(authErrorMessage("mfa_verification_failed")).toMatch("Código incorreto");
  });
});

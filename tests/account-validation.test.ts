import { describe, expect, it } from "vitest";
import {
  authErrorMessage,
  collectErrors,
  confirmDestination,
  readDisplayName,
  readDocumentIds,
  readEmail,
  readNewPassword,
} from "@/lib/account-validation";

const form = (entries: [string, string][]) => {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
};

describe("validação das contas", () => {
  it.each([
    ["  Ana  ", "Ana", true],
    ["Zé", "Zé", true],
    ["x".repeat(40), "x".repeat(40), true],
    ["x".repeat(41), "x".repeat(41), false],
    ["a", "a", false],
    ["a\nb", "a\nb", false],
    ["", "", false],
  ])("nome %j", (input, value, valid) => {
    const result = readDisplayName(form([["display_name", input]]));
    expect(result.value).toBe(value);
    expect(result.error === undefined).toBe(valid);
  });

  it.each([
    [" ana@exemplo.test ", true],
    ["ana@exemplo", false],
    ["ana exemplo@a.test", false],
    ["", false],
  ])("e-mail %j", (input, valid) => {
    expect(readEmail(form([["email", input]])).error === undefined).toBe(valid);
  });

  it.each([
    ["12345678", "12345678", true, true],
    ["1234567", "1234567", false, true],
    ["12345678", "12345679", true, false],
    ["á".repeat(36), "á".repeat(36), true, true],
    ["á".repeat(37), "á".repeat(37), false, true],
  ])("senha %j repetida como %j", (password, confirmation, valid, same) => {
    const result = readNewPassword(form([["password", password], ["confirmation", confirmation]]));
    expect(result.error === undefined).toBe(valid);
    expect(result.confirmationError === undefined).toBe(same);
  });

  it("descarta identificadores de documento inválidos", () => {
    const data = form(["1", "2", "0", "-1", "1.5", "abc", ""].map((id) => ["document_id", id]));
    expect(readDocumentIds(data)).toEqual([1, 2]);
  });

  it("mantém só os erros que existem", () => {
    expect(collectErrors({ email: undefined })).toBeNull();
    expect(collectErrors({ email: "x", password: undefined })).toEqual({ email: "x" });
  });

  it("só aceita destinos conhecidos depois de um link", () => {
    expect(confirmDestination("nova-senha")).toBe("/nova-senha");
    for (const value of ["perfil", "https://mal.example", "//mal.example", null]) {
      expect(confirmDestination(value)).toBe("/perfil");
    }
  });

  it("não expõe códigos desconhecidos", () => {
    expect(authErrorMessage("qualquer_codigo")).not.toContain("qualquer_codigo");
  });
});

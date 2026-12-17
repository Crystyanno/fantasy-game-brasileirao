import { describe, expect, it } from "vitest";
import { findSecrets, isForbiddenEnvFile } from "../scripts/secrets.mjs";

// Os valores são montados em partes para não acionar a própria verificação.
describe("verificação de segredos", () => {
  it.each([
    ["chave privada", ["-----BEGIN ", "PRIVATE KEY-----"]],
    ["chave secreta do Supabase", ["sb_", "secret_abcdefghijklmnop"]],
    ["token JWT", ["eyJhbGciOiJIUzI1", ".eyJyb2xlIjoiYWRt", ".c2lnbmF0dXJl"]],
    ["token do GitHub", ["gh", "p_", "a".repeat(36)]],
    ["chave da AWS", ["AK", "IA", "A".repeat(16)]],
    ["senha em URL de banco", ["postgresql:", "//user:senha@host/db"]],
  ])("detecta %s e informa a linha", (kind, parts) => {
    expect(findSecrets(`ok\n${parts.join("")}`)).toEqual([{ kind, line: 2 }]);
  });

  it("aceita variáveis vazias", () => {
    expect(findSecrets("SUPABASE_SECRET_KEY=\n")).toEqual([]);
  });

  it.each([
    [".env", true],
    [".env.local", true],
    ["pasta/.env.production", true],
    [".env.example", false],
    ["docs/env.md", false],
  ])("classifica %s", (path, forbidden) => {
    expect(isForbiddenEnvFile(path)).toBe(forbidden);
  });
});

import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { buildReport } from "@/simulation/report";

it("o relatório publicado corresponde ao código atual", { timeout: 60_000 }, () => {
  const saved = readFileSync("docs/simulacao/relatorio.md", "utf8");
  // Se falhar após uma mudança intencional, rode `npm run simulate`.
  expect(saved.replaceAll("\r\n", "\n")).toBe(buildReport());
});

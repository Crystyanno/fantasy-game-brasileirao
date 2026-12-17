import { writeFileSync } from "node:fs";
import { buildReport } from "../src/simulation/report.ts";

const output = new URL("../docs/simulacao/relatorio.md", import.meta.url);
writeFileSync(output, buildReport());
console.log("Relatório gravado em docs/simulacao/relatorio.md");

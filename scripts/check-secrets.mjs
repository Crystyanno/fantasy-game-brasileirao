import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { findSecrets, isForbiddenEnvFile } from "./secrets.mjs";

// Arquivos versionados e novos, respeitando o .gitignore.
const files = execFileSync(
  "git",
  ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter((file) => file && existsSync(file));

const problems = files.flatMap((file) => [
  ...(isForbiddenEnvFile(file)
    ? [`${file}: arquivo de ambiente não pode ser versionado`]
    : []),
  ...findSecrets(readFileSync(file, "utf8")).map(
    ({ kind, line }) => `${file}:${line}: possível ${kind}`,
  ),
]);

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Nenhum segredo conhecido em ${files.length} arquivos.`);

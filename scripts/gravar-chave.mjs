// Grava a chave publishable do Supabase em .env.local a partir da área de
// transferência, sem exibi-la. Recusa qualquer outro tipo de chave.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const name = "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY";
const file = ".env.local";

const key = execFileSync("powershell.exe", ["-NoProfile", "-Command", "Get-Clipboard"], { encoding: "utf8" }).trim();
if (!/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) {
  console.log("A área de transferência não tem uma chave publishable completa. Nada foi alterado.");
  console.log("Copie a chave pelo ícone de copiar no painel do Supabase e tente de novo.");
  process.exit(1);
}
if (!fs.existsSync(file)) fs.copyFileSync(".env.example", file);
const text = fs.readFileSync(file, "utf8");
const line = new RegExp(`^${name}=.*$`, "m");
if (!line.test(text)) {
  console.log(`Não encontrei a linha ${name}= em ${file}. Nada foi alterado.`);
  process.exit(1);
}
fs.writeFileSync(file, text.replace(line, `${name}=${key}`));
console.log(`Chave gravada (${key.length} caracteres).`);

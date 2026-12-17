/**
 * Regras usadas por check-secrets.mjs. É uma rede de proteção simples e não
 * substitui a verificação de segredos do serviço de hospedagem do Git.
 */
const PATTERNS = [
  ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["chave secreta do Supabase", /\bsb_secret_[A-Za-z0-9_-]{10,}/],
  ["token JWT", /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/],
  ["token do GitHub", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/],
  ["chave da AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["senha em URL de banco", /\bpostgres(?:ql)?:\/\/[^\s:/@]+:[^\s@]+@/],
];

/** Só o arquivo de exemplo pode ser versionado. */
export function isForbiddenEnvFile(path) {
  const name = path.split("/").at(-1) ?? "";
  return /^\.env(\..+)?$/.test(name) && name !== ".env.example";
}

/** Retorna o tipo e a linha de cada suspeita, sem expor o valor encontrado. */
export function findSecrets(content) {
  return content
    .split(/\r?\n/)
    .flatMap((text, index) =>
      PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([kind]) => ({
        kind,
        line: index + 1,
      })),
    );
}

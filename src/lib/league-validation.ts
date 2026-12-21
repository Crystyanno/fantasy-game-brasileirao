export interface LeagueFormState {
  message?: string;
  success?: boolean;
  values?: { name?: string; code?: string };
}

export const LEAGUE_ERRORS = {
  sem_time: "Crie o seu time antes de entrar em ligas.",
  sem_temporada: "Ainda não há temporada para criar ligas.",
  convite_invalido: "Não encontramos uma liga com esse código.",
  dono_nao_sai: "Quem criou a liga não pode sair dela, mas pode apagá-la.",
  sem_acesso: "Você não participa dessa liga.",
  nome: "Use de 2 a 40 caracteres, sem quebras de linha.",
} as const;

export type LeagueErrorCode = keyof typeof LEAGUE_ERRORS;

/** Nome da liga: 2 a 40 caracteres, sem quebras de linha. Igual ao banco. */
export function readLeagueName(form: FormData): { value: string; error?: string } {
  const raw = form.get("name");
  const value = typeof raw === "string" ? raw.trim() : "";
  const length = [...value].length;
  if (length < 2 || length > 40 || /\p{Cc}/u.test(value)) {
    return { value, error: LEAGUE_ERRORS.nome };
  }
  return { value };
}

/** Código de convite: 16 letras de a a f e algarismos; aceita maiúsculas e espaços. */
export function readInviteCode(form: FormData): { value: string; error?: string } {
  const raw = form.get("code");
  const typed = typeof raw === "string" ? raw.slice(0, 100) : "";
  const value = typed.replace(/\s+/g, "").toLowerCase();
  if (!/^[a-f0-9]{16}$/.test(value)) {
    return { value: typed.trim(), error: "O código tem 16 letras e números, como 3f9a0c12b4e5d6a7." };
  }
  return { value };
}

export function readLeagueId(form: FormData): number | null {
  const raw = form.get("league");
  const value = typeof raw === "string" && /^\d{1,15}$/.test(raw) ? Number(raw) : 0;
  return value > 0 ? value : null;
}

export function leagueErrorFromDatabase(message: string | undefined): LeagueErrorCode | null {
  if (message?.includes("leagues_name_valid")) return "nome";
  const code = message?.match(/liga:(\w+)/)?.[1];
  return code && Object.hasOwn(LEAGUE_ERRORS, code) ? (code as LeagueErrorCode) : null;
}

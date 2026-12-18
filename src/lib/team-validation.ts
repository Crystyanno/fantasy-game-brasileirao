import { LINEUP_ERRORS, type LineupErrorCode, type LineupInput } from "@/domain/lineup/validate";

export interface TeamFormState {
  message?: string;
  success?: boolean;
  /** Códigos de LINEUP_ERRORS, para destacar o que precisa mudar. */
  codes?: LineupErrorCode[];
  values?: { name?: string };
}

/** Nome do time: 2 a 40 caracteres, sem quebras de linha. Igual ao banco. */
export function readTeamName(form: FormData): { value: string; error?: string } {
  const raw = form.get("name");
  const value = typeof raw === "string" ? raw.trim() : "";
  const length = [...value].length;
  if (length < 2 || length > 40 || /\p{Cc}/u.test(value)) {
    return { value, error: "Use de 2 a 40 caracteres, sem quebras de linha." };
  }
  return { value };
}

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const ids = (value: unknown) =>
  Array.isArray(value) && value.length <= 20 && value.every(isId) ? value : null;

/**
 * Lê a escalação enviada pelo navegador. Só confere o formato; as regras do
 * jogo ficam com o banco, que confere de novo antes de gravar.
 */
export function readLineup(form: FormData): { roundId: number; input: LineupInput } | null {
  const raw = form.get("lineup");
  if (typeof raw !== "string" || raw.length > 2_000) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;
  const starters = ids(record.starters);
  const reserves = ids(record.reserves);
  const coach = record.coach === null || isId(record.coach) ? record.coach : undefined;
  const captain = record.captain === null || isId(record.captain) ? record.captain : undefined;
  if (
    !isId(record.roundId) ||
    typeof record.formation !== "string" ||
    record.formation.length > 10 ||
    !starters ||
    !reserves ||
    coach === undefined ||
    captain === undefined
  ) {
    return null;
  }
  return {
    roundId: record.roundId,
    input: { formation: record.formation, starters, reserves, coach, captain },
  };
}

/** Converte o erro do banco ('escalacao:<código>') em mensagem. */
export function lineupErrorFromDatabase(message: string | undefined): LineupErrorCode | null {
  const code = message?.match(/escalacao:(\w+)/)?.[1];
  return code && Object.hasOwn(LINEUP_ERRORS, code) ? (code as LineupErrorCode) : null;
}

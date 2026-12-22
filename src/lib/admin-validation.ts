import type { Position } from "@/domain/lineup/rules";
import { OUTCOME_LABELS, RULE_LABELS } from "@/domain/scoring/labels";
import { EVENT_TYPES, MATCH_OUTCOMES, type EventType } from "@/domain/scoring/types";

export interface AdminFormState {
  message?: string;
  success?: boolean;
}

export type MatchStatus = "scheduled" | "live" | "finished" | "postponed" | "cancelled";
export type LogAction =
  | "admin_granted" | "admin_revoked" | "market" | "prices_copied" | "kickoff"
  | "match_status" | "event" | "minutes" | "scoring";
export type LanceType = EventType | "match_result";

export const MATCH_STATUS_LABELS: Record<MatchStatus, string> = {
  scheduled: "Marcado",
  live: "Em andamento",
  finished: "Encerrado",
  postponed: "Adiado",
  cancelled: "Cancelado",
};
export const EVENT_STATUS_LABELS = { valid: "Vale", cancelled: "Anulado" } as const;
export const CAUSE_LABELS = { direct: "Direto", second_yellow: "Segundo amarelo" } as const;
export const MISS_LABELS = {
  saved: "Defendido",
  off_target: "Para fora",
  woodwork: "Na trave",
} as const;

/** Erros das funções de administração do banco, no formato 'grupo:código'. */
export const ADMIN_ERRORS = {
  "admin:sem_acesso": "Sua conta não é administradora.",
  "admin:segundo_fator": "Confirme o código do autenticador e tente de novo.",
  "admin:motivo": "Escreva o motivo, com 3 a 200 caracteres.",
  "admin:sem_mudanca": "Nada mudou: os dados são iguais aos atuais.",
  "admin:valor_invalido": "Há um valor inválido. Confira os campos.",
  "rodada:inexistente": "Essa rodada não existe.",
  "rodada:fechada": "O primeiro jogo da rodada já começou, então isso não pode mais mudar.",
  "rodada:sem_jogos": "A rodada ainda não tem jogos com horário.",
  "rodada:sem_precos": "A rodada ainda não tem preços. Copie os da rodada anterior.",
  "rodada:outra_aberta": "Já há outro mercado aberto. Feche-o antes de abrir este.",
  "rodada:ja_tem_precos": "Esta rodada já tem preços.",
  "rodada:sem_precos_anteriores": "A rodada anterior não tem preços para copiar.",
  "jogo:inexistente": "Esse jogo não existe.",
  "jogo:nao_comecou": "Este jogo ainda não começou.",
  "jogo:horario_passado": "Escolha um horário no futuro.",
  "apuracao:rodada_inexistente": "Essa rodada não existe.",
  "apuracao:rodada_aberta": "A rodada só pode ser apurada depois do primeiro jogo.",
  "apuracao:jogos_pendentes": "Há jogos marcados ou em andamento. Encerre, adie ou cancele cada um.",
  "apuracao:prazo_encerrado": "O prazo de correções acabou. A rodada é definitiva.",
  "apuracao:revisao_fora_de_ordem": "Este dado já foi alterado. Recarregue a página e confira.",
  "apuracao:partida_diferente": "Este lance é de outro jogo.",
  "apuracao:atleta_fora_do_jogo": "Esse atleta não está nos clubes deste jogo.",
  "apuracao:atleta_sem_preco": "Há lance de um atleta que não estava no mercado da rodada.",
  "apuracao:clube_com_dois_jogos": "Um clube tem dois jogos nesta rodada. A apuração não pode continuar.",
  "apuracao:lance_invalido": "Os dados do lance não combinam. Confira o tipo e os detalhes.",
  "apuracao:regra_sem_valor": "O regulamento não tem valor para um dos lances.",
} as const;

export function adminErrorMessage(message: string | undefined): string {
  const code = message?.match(/\b(?:admin|rodada|jogo|apuracao):\w+/)?.[0];
  return code && Object.hasOwn(ADMIN_ERRORS, code)
    ? ADMIN_ERRORS[code as keyof typeof ADMIN_ERRORS]
    : "Não foi possível concluir agora. Tente de novo.";
}

const text = (form: FormData, name: string) => {
  const raw = form.get(name);
  return typeof raw === "string" ? raw.trim() : "";
};

/** Inteiro sem sinal, dentro dos limites; null quando não for. */
export function readInteger(form: FormData, name: string, min: number, max: number): number | null {
  const value = text(form, name);
  if (!/^\d{1,15}$/.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

export const readId = (form: FormData, name: string) =>
  readInteger(form, name, 1, Number.MAX_SAFE_INTEGER);

function readOption<T extends string>(form: FormData, name: string, options: readonly T[]): T | null {
  const value = text(form, name);
  return (options as readonly string[]).includes(value) ? (value as T) : null;
}

/** Toda ação pede motivo e confirmação. O motivo segue a mesma regra do banco. */
export function readReason(form: FormData): { reason: string; error?: string } {
  const reason = text(form, "reason");
  const length = [...reason].length;
  if (length < 3 || length > 200 || /\p{Cc}/u.test(reason)) {
    return { reason, error: ADMIN_ERRORS["admin:motivo"] };
  }
  if (form.get("confirm") !== "sim") return { reason, error: "Marque a confirmação para continuar." };
  return { reason };
}

export const readMarketStatus = (form: FormData) => readOption(form, "status", ["open", "closed"] as const);
export const readMatchStatus = (form: FormData) =>
  readOption(form, "status", Object.keys(MATCH_STATUS_LABELS) as MatchStatus[]);

// O Brasil não tem horário de verão desde 2019. Se voltar, isto precisa mudar.
const BRASILIA = "-03:00";

/** Lê "2027-01-31T16:00" como horário de Brasília. */
export function readKickoff(form: FormData): string | null {
  const value = text(form, "kickoff");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${BRASILIA}`);
  // Uma data inexistente, como 31 de fevereiro, viraria outro dia.
  if (Number.isNaN(date.getTime()) || kickoffInput(date.toISOString()) !== value) return null;
  return date.toISOString();
}

/** Horário de Brasília no formato do campo de data e hora. */
export function kickoffInput(iso: string): string {
  return new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 16);
}

export interface EventInput {
  key: string;
  revision: number;
  match: number;
  athlete: number;
  type: LanceType;
  status: "valid" | "cancelled";
  quantity: number;
  cause: string | null;
  outcome: string | null;
  minutes: number | null;
}

const SINGLE: readonly LanceType[] = ["yellow_card", "red_card", "match_result", "clean_sheet"];

/** Só alguns lances podem ter quantidade maior que 1. */
export const allowsQuantity = (type: LanceType) => !SINGLE.includes(type);

/** Tipos de lance de cada posição: o técnico só tem o resultado do clube. */
export const lanceTypes = (position: Position | undefined): readonly LanceType[] =>
  position === "coach" ? ["match_result"] : EVENT_TYPES;

/** Lê um lance. Os detalhes que não pertencem ao tipo são ignorados. */
export function readEvent(form: FormData): EventInput | null {
  const key = text(form, "event_key");
  const revision = readInteger(form, "revision", 1, 10_000);
  const match = readId(form, "match");
  const athlete = readId(form, "athlete");
  const type = readOption<LanceType>(form, "type", [...EVENT_TYPES, "match_result"]);
  const status = readOption(form, "status", ["valid", "cancelled"] as const);
  if (!key || key.length > 100 || !revision || !match || !athlete || !type || !status) return null;

  const quantity = allowsQuantity(type) ? readInteger(form, "quantity", 1, 99) : 1;
  const cause = type === "red_card" ? readOption(form, "cause", ["direct", "second_yellow"]) : null;
  const outcome =
    type === "match_result"
      ? readOption(form, "outcome", MATCH_OUTCOMES)
      : type === "penalty_missed"
        ? readOption(form, "outcome", ["saved", "off_target", "woodwork"])
        : null;
  const minutes = type === "clean_sheet" ? readInteger(form, "minutes", 1, 130) : null;
  if (
    !quantity ||
    (type === "red_card" && !cause) ||
    ((type === "match_result" || type === "penalty_missed") && !outcome) ||
    (type === "clean_sheet" && !minutes)
  ) {
    return null;
  }
  return { key, revision, match, athlete, type, status, quantity, cause, outcome, minutes };
}

const label = (labels: Record<string, string>, key: unknown) =>
  typeof key === "string" && Object.hasOwn(labels, key) ? labels[key] : String(key ?? "?");

type LanceDetails = {
  type?: unknown;
  quantity?: unknown;
  cause?: unknown;
  outcome?: unknown;
  minutes?: unknown;
};

/** "Cartão vermelho (direto)", "Desarme (3x)". */
export function describeLance(lance: LanceDetails): string {
  const details = [
    Number(lance.quantity) > 1 && `${lance.quantity}x`,
    lance.cause && label(CAUSE_LABELS, lance.cause).toLowerCase(),
    lance.outcome && label({ ...OUTCOME_LABELS, ...MISS_LABELS }, lance.outcome).toLowerCase(),
    lance.minutes && `${lance.minutes} min`,
  ].filter(Boolean);
  return label(RULE_LABELS, lance.type) + (details.length > 0 ? ` (${details.join(", ")})` : "");
}

export const ACTION_LABELS: Record<LogAction, string> = {
  admin_granted: "Papel de administrador concedido",
  admin_revoked: "Papel de administrador retirado",
  market: "Mercado",
  prices_copied: "Preços copiados",
  kickoff: "Horário do jogo",
  match_status: "Situação do jogo",
  event: "Lance",
  minutes: "Minutos em campo",
  scoring: "Apuração",
};

type Data = Record<string, unknown> | null;

/** Resume o antes e o depois de um registro numa frase curta. */
export function describeChange(
  action: LogAction,
  before: Data,
  after: Data,
  options: { formatDate: (iso: string) => string; athleteName: (id: number) => string },
): string {
  const arrow = (show: (data: Record<string, unknown>) => string) =>
    [before && show(before), after && show(after)].filter(Boolean).join(" → ");
  switch (action) {
    case "market":
      return arrow((d) => (d.market_status === "open" ? "aberto" : "fechado"));
    case "prices_copied":
      return `${after?.athletes ?? 0} atletas, da rodada anterior`;
    case "kickoff":
      return arrow((d) => (typeof d.kickoff_at === "string" ? options.formatDate(d.kickoff_at) : "sem horário"));
    case "match_status":
      return arrow((d) => label(MATCH_STATUS_LABELS, d.status).toLowerCase());
    case "minutes":
      return arrow((d) => `${d.minutes} min`);
    case "scoring":
      return arrow((d) => `nº ${d.run_id}`);
    case "event": {
      const moved = before && after && before.athlete_id !== after.athlete_id;
      return arrow(
        (d) =>
          describeLance(d) +
          (d.status === "cancelled" ? ", anulado" : "") +
          (moved ? `, de ${options.athleteName(Number(d.athlete_id))}` : ""),
      );
    }
    default:
      return "";
  }
}

"use server";

import { refresh } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import {
  ADMIN_ERRORS,
  adminErrorMessage,
  readEvent,
  readId,
  readInteger,
  readKickoff,
  readMarketStatus,
  readMatchStatus,
  readReason,
  type AdminFormState,
} from "@/lib/admin-validation";

type Client = Awaited<ReturnType<typeof requireAdmin>>["supabase"];

const INVALID: AdminFormState = { message: ADMIN_ERRORS["admin:valor_invalido"] };

/**
 * Passos comuns: motivo, confirmação, papel e chamada ao banco. O banco confere
 * de novo o papel, o segundo fator e o motivo, e grava o registro.
 */
async function run(
  form: FormData,
  success: string,
  call: (supabase: Client, reason: string) => PromiseLike<{ error: { message: string } | null }>,
): Promise<AdminFormState> {
  const { reason, error: invalid } = readReason(form);
  if (invalid) return { message: invalid };
  const { supabase } = await requireAdmin();
  const { error } = await call(supabase, reason);
  if (error) return { message: adminErrorMessage(error.message) };
  refresh();
  return { success: true, message: success };
}

export async function setMarket(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const round = readId(form, "round");
  const status = readMarketStatus(form);
  if (!round || !status) return INVALID;
  return run(form, status === "open" ? "Mercado aberto." : "Mercado fechado.", (db, reason) =>
    db.rpc("admin_set_market", { p_round_id: round, p_status: status, p_reason: reason }),
  );
}

export async function copyPrices(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const round = readId(form, "round");
  if (!round) return INVALID;
  return run(form, "Preços copiados.", (db, reason) =>
    db.rpc("admin_copy_prices", { p_round_id: round, p_reason: reason }),
  );
}

export async function scoreRound(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const round = readId(form, "round");
  if (!round) return INVALID;
  return run(form, "Rodada apurada. Os rankings já usam estes pontos.", (db, reason) =>
    db.rpc("admin_score_round", { p_round_id: round, p_reason: reason }),
  );
}

export async function setKickoff(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const match = readId(form, "match");
  const kickoff = readKickoff(form);
  if (!match) return INVALID;
  if (!kickoff) return { message: "Informe a data e a hora do jogo." };
  return run(form, "Horário alterado.", (db, reason) =>
    db.rpc("admin_set_kickoff", { p_match_id: match, p_kickoff_at: kickoff, p_reason: reason }),
  );
}

export async function setMatchStatus(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const match = readId(form, "match");
  const status = readMatchStatus(form);
  if (!match || !status) return INVALID;
  return run(form, "Situação do jogo alterada.", (db, reason) =>
    db.rpc("admin_set_match_status", { p_match_id: match, p_status: status, p_reason: reason }),
  );
}

export async function saveEvent(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const event = readEvent(form);
  if (!event) return INVALID;
  return run(form, "Lance salvo. Apure a rodada para atualizar os pontos.", (db, reason) =>
    db.rpc("admin_save_event", {
      p_event_key: event.key,
      p_revision: event.revision,
      p_match_id: event.match,
      p_athlete_id: event.athlete,
      p_type: event.type,
      p_status: event.status,
      p_quantity: event.quantity,
      p_cause: event.cause,
      p_outcome: event.outcome,
      p_minutes: event.minutes,
      p_reason: reason,
    }),
  );
}

export async function setMinutes(_: AdminFormState, form: FormData): Promise<AdminFormState> {
  const match = readId(form, "match");
  const athlete = readId(form, "athlete");
  const revision = readInteger(form, "revision", 1, 10_000);
  const minutes = readInteger(form, "minutes", 0, 130);
  if (!match || !athlete || !revision) return INVALID;
  if (minutes === null) return { message: "Informe os minutos, de 0 a 130." };
  return run(form, "Minutos salvos. Apure a rodada para atualizar os pontos.", (db, reason) =>
    db.rpc("admin_set_minutes", {
      p_match_id: match,
      p_athlete_id: athlete,
      p_revision: revision,
      p_minutes: minutes,
      p_reason: reason,
    }),
  );
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccount } from "@/lib/account";
import {
  LEAGUE_ERRORS,
  leagueErrorFromDatabase,
  readInviteCode,
  readLeagueId,
  readLeagueName,
  type LeagueFormState,
} from "@/lib/league-validation";

const FAILED = "Não foi possível concluir agora. Tente de novo.";

function failure(message: string | undefined, values?: LeagueFormState["values"]): LeagueFormState {
  const code = leagueErrorFromDatabase(message);
  return { message: code ? LEAGUE_ERRORS[code] : FAILED, values };
}

export async function createLeague(_: LeagueFormState, form: FormData): Promise<LeagueFormState> {
  const name = readLeagueName(form);
  if (name.error) return { message: name.error, values: { name: name.value } };
  const { supabase } = await requireAccount();
  const { data, error } = await supabase.rpc("create_league", { p_name: name.value });
  if (error) return failure(error.message, { name: name.value });
  redirect(`/ligas?liga=${data}`);
}

export async function joinLeague(_: LeagueFormState, form: FormData): Promise<LeagueFormState> {
  const code = readInviteCode(form);
  if (code.error) return { message: code.error, values: { code: code.value } };
  const { supabase } = await requireAccount();
  const { data, error } = await supabase.rpc("join_league", { p_code: code.value });
  if (error) return failure(error.message, { code: code.value });
  redirect(`/ligas?liga=${data}`);
}

export async function leaveLeague(_: LeagueFormState, form: FormData): Promise<LeagueFormState> {
  const league = readLeagueId(form);
  if (!league) return { message: FAILED };
  const { supabase } = await requireAccount();
  const { error } = await supabase.rpc("leave_league", { p_league_id: league });
  if (error) return failure(error.message);
  refresh();
  redirect("/ligas");
}

export async function deleteLeague(_: LeagueFormState, form: FormData): Promise<LeagueFormState> {
  const league = readLeagueId(form);
  if (!league) return { message: FAILED };
  if (form.get("confirm") !== "sim") {
    return { message: "Marque a confirmação para apagar a liga." };
  }
  const { supabase } = await requireAccount();
  const { error } = await supabase.rpc("delete_league", { p_league_id: league });
  if (error) return failure(error.message);
  refresh();
  redirect("/ligas");
}

"use server";

import { refresh } from "next/cache";
import { LINEUP_ERRORS } from "@/domain/lineup/validate";
import { requireAccount } from "@/lib/account";
import {
  lineupErrorFromDatabase,
  readLineup,
  readTeamName,
  type TeamFormState,
} from "@/lib/team-validation";

export async function saveTeamName(_: TeamFormState, form: FormData): Promise<TeamFormState> {
  const name = readTeamName(form);
  const values = { name: name.value };
  if (name.error) return { message: name.error, values };

  const { supabase, profile } = await requireAccount();
  const { data: team, error: readError } = await supabase.from("teams").select("name").maybeSingle();
  if (readError) return { message: "Não foi possível salvar agora. Tente de novo.", values };
  // O filtro deixa a intenção explícita; a permissão por linha garante o mesmo.
  const { error } = team
    ? await supabase.from("teams").update({ name: name.value }).eq("user_id", profile.id)
    : await supabase.from("teams").insert({ name: name.value });
  if (error) return { message: "Não foi possível salvar agora. Tente de novo.", values };
  refresh();
  return { success: true, message: team ? "Nome do time salvo." : "Time criado.", values };
}

export async function saveLineup(_: TeamFormState, form: FormData): Promise<TeamFormState> {
  const lineup = readLineup(form);
  if (!lineup) return { message: "A escalação enviada está incompleta. Recarregue a página." };

  const { supabase } = await requireAccount();
  const { input, roundId } = lineup;
  const { error } = await supabase.rpc("save_lineup", {
    p_round_id: roundId,
    p_formation: input.formation,
    p_starters: [...input.starters],
    p_coach: input.coach,
    p_reserves: [...input.reserves],
    p_captain: input.captain,
  });
  if (error) {
    const code = lineupErrorFromDatabase(error.message);
    return code
      ? { message: LINEUP_ERRORS[code], codes: [code] }
      : { message: "Não foi possível salvar agora. Tente de novo." };
  }
  refresh();
  return { success: true, message: "Escalação salva." };
}

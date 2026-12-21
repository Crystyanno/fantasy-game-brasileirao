import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Position } from "@/domain/lineup/rules";
import type { SlotReason } from "@/domain/scoring/lineup";
import type { Database } from "./supabase/database";

type Client = SupabaseClient<Database>;
type Tables = Database["public"]["Tables"];

export interface ScoredRound {
  roundId: number;
  number: number;
  seasonId: number;
  /** Apuração vigente: a mais recente da rodada. */
  runId: number;
  /** Houve recálculo depois da primeira apuração. */
  corrected: boolean;
}

/** Rodadas já apuradas, da mais recente para a mais antiga. */
export async function getScoredRounds(supabase: Client): Promise<ScoredRound[]> {
  const [runs, rounds] = await Promise.all([
    supabase.from("scoring_runs").select("id, round_id").order("id", { ascending: false }),
    supabase.from("rounds").select("id, number, season_id"),
  ]);
  if (runs.error) throw runs.error;
  if (rounds.error) throw rounds.error;
  const byRound = new Map<number, { runId: number; count: number }>();
  for (const run of runs.data) {
    const seen = byRound.get(run.round_id);
    if (seen) seen.count++;
    else byRound.set(run.round_id, { runId: run.id, count: 1 });
  }
  return rounds.data
    .filter((round) => byRound.has(round.id))
    .map((round) => ({
      roundId: round.id,
      number: round.number,
      seasonId: round.season_id,
      runId: byRound.get(round.id)!.runId,
      corrected: byRound.get(round.id)!.count > 1,
    }))
    .sort((a, b) => b.number - a.number);
}

/** Temporada mais recente, para rankings e ligas. */
export async function getCurrentSeason(supabase: Client) {
  const { data, error } = await supabase
    .from("seasons")
    .select("id, name, is_synthetic")
    .order("starts_on", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export interface PointLine {
  rule: Tables["score_lines"]["Row"]["rule"];
  quantity: number;
  points: number;
  note: Tables["score_lines"]["Row"]["note"];
}

export interface PointSlot {
  athleteId: number;
  name: string;
  position: Position;
  role: "starter" | "coach";
  reason: SlotReason;
  points: number;
  isCaptain: boolean;
  /** Reserva que entrou no lugar, quando houve. */
  reserve: { id: number; name: string } | null;
  lines: PointLine[];
}

export interface RoundPoints {
  total: number;
  captainBonus: number;
  captainPlayed: boolean;
  slots: PointSlot[];
}

const POSITION_ORDER: Record<Position, number> = {
  goalkeeper: 0,
  defender: 1,
  midfielder: 2,
  forward: 3,
  coach: 4,
};

/** Pontos do time do usuário numa apuração; null se ele não escalou. */
export async function getRoundPoints(supabase: Client, runId: number): Promise<RoundPoints | null> {
  const [team, slots] = await Promise.all([
    supabase
      .from("team_round_scores")
      .select("captain_id, captain_played, captain_bonus, total")
      .eq("run_id", runId)
      .maybeSingle(),
    supabase
      .from("team_round_slots")
      .select("athlete_id, role, counted_id, reason, points")
      .eq("run_id", runId),
  ]);
  if (team.error) throw team.error;
  if (slots.error) throw slots.error;
  if (!team.data) return null;

  const ids = [...new Set(slots.data.flatMap((s) => [s.athlete_id, s.counted_id ?? s.athlete_id]))];
  const counted = slots.data.flatMap((s) => (s.counted_id === null ? [] : [s.counted_id]));
  const [athletes, lines] = await Promise.all([
    supabase.from("athletes").select("id, name, position").in("id", ids),
    supabase
      .from("score_lines")
      .select("athlete_id, rule, quantity, points, note, event_key")
      .eq("run_id", runId)
      .in("athlete_id", counted)
      .order("event_key"),
  ]);
  if (athletes.error) throw athletes.error;
  if (lines.error) throw lines.error;
  const athlete = new Map(athletes.data.map((a) => [a.id, a]));
  const captain = team.data.captain_id;

  return {
    total: team.data.total,
    captainBonus: team.data.captain_bonus,
    captainPlayed: team.data.captain_played,
    slots: slots.data
      .map((slot) => {
        const own = athlete.get(slot.athlete_id)!;
        const reserve =
          slot.counted_id !== null && slot.counted_id !== slot.athlete_id
            ? { id: slot.counted_id, name: athlete.get(slot.counted_id)!.name }
            : null;
        return {
          athleteId: slot.athlete_id,
          name: own.name,
          position: own.position,
          role: slot.role,
          reason: slot.reason,
          points: slot.points,
          isCaptain: slot.athlete_id === captain,
          reserve,
          lines: lines.data
            .filter((line) => line.athlete_id === slot.counted_id)
            .map(({ rule, quantity, points, note }) => ({ rule, quantity, points, note })),
        };
      })
      .sort(
        (a, b) =>
          POSITION_ORDER[a.position] - POSITION_ORDER[b.position] || a.name.localeCompare(b.name, "pt-BR"),
      ),
  };
}

export async function getRoundRanking(supabase: Client, roundId: number) {
  const { data, error } = await supabase.rpc("round_ranking", { p_round_id: roundId });
  if (error) throw error;
  return data;
}

export async function getSeasonRanking(supabase: Client, seasonId: number) {
  const { data, error } = await supabase.rpc("season_ranking", { p_season_id: seasonId });
  if (error) throw error;
  return data;
}

/** Ligas de que o usuário participa; a permissão por linha esconde as outras. */
export async function getMyLeagues(supabase: Client) {
  const { data, error } = await supabase
    .from("leagues")
    .select("id, name, owner_id, invite_code")
    .order("name");
  if (error) throw error;
  return data;
}

/** Ranking de uma liga; null quando o usuário não participa dela. */
export async function getLeagueRanking(supabase: Client, leagueId: number) {
  const { data, error } = await supabase.rpc("league_ranking", { p_league_id: leagueId });
  if (error) {
    if (error.message.includes("liga:sem_acesso")) return null;
    throw error;
  }
  return data;
}

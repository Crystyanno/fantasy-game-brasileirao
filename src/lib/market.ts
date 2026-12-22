import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Formation, Position } from "@/domain/lineup/rules";
import type { Database } from "./supabase/database";

type Client = SupabaseClient<Database>;

export interface MarketEntry {
  id: number;
  name: string;
  position: Position;
  club: string;
  /** Centésimos de moeda. */
  price: number;
  isSynthetic: boolean;
}

export interface SavedLineup {
  formation: Formation;
  starters: number[];
  coach: number | null;
  reserves: number[];
  captain: number;
  savedAt: string;
}

/** Rodada com mercado aberto. Havendo mais de uma, a de menor número. */
export async function getOpenRound(supabase: Client) {
  const { data, error } = await supabase
    .from("rounds")
    .select("id, number, season_id")
    .eq("market_status", "open")
    .order("number")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Atletas à venda na rodada, do mais caro ao mais barato. */
export async function getMarket(supabase: Client, roundId: number): Promise<MarketEntry[]> {
  const { data, error } = await supabase
    .from("athlete_round_prices")
    .select("athlete_id, price, is_synthetic, athletes!inner(name, position), clubs!inner(name)")
    .eq("round_id", roundId)
    .order("price", { ascending: false })
    .order("athlete_id");
  if (error) throw error;
  return data.map((row) => ({
    id: row.athlete_id,
    name: row.athletes.name,
    position: row.athletes.position,
    club: row.clubs.name,
    price: row.price,
    isSynthetic: row.is_synthetic,
  }));
}

/** Time do usuário atual; a permissão por linha só devolve o próprio. */
export async function getTeam(supabase: Client) {
  const { data, error } = await supabase.from("teams").select("name").maybeSingle();
  if (error) throw error;
  return data;
}

export async function getSavedLineup(supabase: Client, roundId: number): Promise<SavedLineup | null> {
  const [lineup, players] = await Promise.all([
    supabase.from("lineups").select("formation, captain_id, saved_at").eq("round_id", roundId).maybeSingle(),
    supabase.from("lineup_players").select("athlete_id, role").eq("round_id", roundId),
  ]);
  if (lineup.error) throw lineup.error;
  if (players.error) throw players.error;
  if (!lineup.data) return null;
  const withRole = (role: string) =>
    players.data.filter((p) => p.role === role).map((p) => p.athlete_id);
  return {
    formation: lineup.data.formation,
    starters: withRole("starter"),
    coach: withRole("coach")[0] ?? null,
    reserves: withRole("reserve"),
    captain: lineup.data.captain_id,
    savedAt: lineup.data.saved_at,
  };
}

/** Última escalação do usuário antes desta rodada, na mesma temporada. */
export async function getPreviousLineup(
  supabase: Client,
  round: { season_id: number; number: number },
): Promise<{ roundNumber: number; lineup: SavedLineup } | null> {
  const [earlier, mine] = await Promise.all([
    supabase
      .from("rounds")
      .select("id, number")
      .eq("season_id", round.season_id)
      .lt("number", round.number)
      .order("number", { ascending: false }),
    // A permissão por linha só devolve as escalações do próprio usuário.
    supabase.from("lineups").select("round_id"),
  ]);
  if (earlier.error) throw earlier.error;
  if (mine.error) throw mine.error;
  const ids = new Set(mine.data.map((l) => l.round_id));
  const last = earlier.data.find((r) => ids.has(r.id));
  const lineup = last && (await getSavedLineup(supabase, last.id));
  return lineup ? { roundNumber: last.number, lineup } : null;
}

/** Horário em que o mercado da rodada fecha: o do primeiro jogo. Null sem jogos marcados. */
export async function getRoundDeadline(supabase: Client, roundId: number): Promise<string | null> {
  const { data, error } = await supabase.rpc("round_deadlines");
  if (error) throw error;
  return data.find((row) => row.round_id === roundId)?.closes_at ?? null;
}

/** "sáb., 23/01, 16:00", no horário de Brasília. */
export function formatDeadline(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));
}

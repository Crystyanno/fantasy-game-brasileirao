import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { notFound, redirect } from "next/navigation";
import type { Position } from "@/domain/lineup/rules";
import { requireAccount } from "./account";
import { getCurrentSeason } from "./scores";
import type { Database } from "./supabase/database";

type Client = SupabaseClient<Database>;

/**
 * Entrada das telas de administração. Quem não é administrador vê "página não
 * encontrada". Cada função do banco confere tudo de novo.
 */
export async function requireAdmin() {
  const account = await requireAccount();
  const { data, error } = await account.supabase.rpc("admin_status");
  if (error) throw error;
  if (data === "none") notFound();
  if (data !== "ok") redirect("/seguranca");
  return account;
}

/** Devolve os dados ou interrompe a página com o erro do banco. */
function unwrap<T>({ data, error }: { data: T; error: unknown }): NonNullable<T> {
  if (error) throw error;
  return data!;
}

export interface AdminRound {
  id: number;
  number: number;
  marketOpen: boolean;
  closesAt: string | null;
  /** O primeiro jogo já começou. */
  closed: boolean;
  correctionsUntil: string | null;
  /** O prazo de correções acabou. */
  final: boolean;
  matches: number;
  pendingMatches: number;
  runs: { id: number; reason: string; created_at: string }[];
}

/** Rodadas da temporada atual, com a situação de cada uma. */
export async function getAdminRounds(supabase: Client): Promise<AdminRound[]> {
  const season = await getCurrentSeason(supabase);
  if (!season) return [];
  const rounds = unwrap(
    await supabase.from("rounds").select("id, number, market_status").eq("season_id", season.id).order("number"),
  );
  const ids = rounds.map((r) => r.id);
  const [deadlines, matches, runs] = await Promise.all([
    supabase.rpc("round_deadlines"),
    supabase.from("matches").select("round_id, status").in("round_id", ids),
    supabase
      .from("scoring_runs")
      .select("id, round_id, reason, created_at")
      .in("round_id", ids)
      .order("id", { ascending: false }),
  ]);
  const deadline = new Map(unwrap(deadlines).map((d) => [d.round_id, d]));
  const now = Date.now();
  const passed = (iso: string | null | undefined) => !!iso && new Date(iso).getTime() <= now;
  return rounds.map((round) => {
    const dates = deadline.get(round.id);
    const own = unwrap(matches).filter((m) => m.round_id === round.id);
    return {
      id: round.id,
      number: round.number,
      marketOpen: round.market_status === "open",
      closesAt: dates?.closes_at ?? null,
      closed: passed(dates?.closes_at),
      correctionsUntil: dates?.corrections_until ?? null,
      final: passed(dates?.corrections_until),
      matches: own.length,
      pendingMatches: own.filter((m) => m.status === "scheduled" || m.status === "live").length,
      runs: unwrap(runs).filter((r) => r.round_id === round.id),
    };
  });
}

async function getClubNames(supabase: Client) {
  return new Map(unwrap(await supabase.from("clubs").select("id, name")).map((c) => [c.id, c.name]));
}

/** Jogos da rodada, preços e se há lances mais novos que a última apuração. */
export async function getRoundDetails(supabase: Client, round: AdminRound) {
  const [matches, clubs, prices] = await Promise.all([
    supabase.from("matches").select("*").eq("round_id", round.id).order("kickoff_at").order("id"),
    getClubNames(supabase),
    supabase.from("athlete_round_prices").select("athlete_id").eq("round_id", round.id).limit(1),
  ]);
  const list = unwrap(matches).map((m) => ({
    ...m,
    home: clubs.get(m.home_club_id) ?? "?",
    away: clubs.get(m.away_club_id) ?? "?",
  }));
  let outdated = false;
  if (round.runs.length > 0) {
    const ids = list.map((m) => m.id);
    const newer = await Promise.all(
      (["match_events", "match_appearances"] as const).map((table) =>
        supabase.from(table).select("match_id").in("match_id", ids).gt("recorded_at", round.runs[0].created_at).limit(1),
      ),
    );
    outdated = newer.some((result) => unwrap(result).length > 0);
  }
  return { matches: list, hasPrices: unwrap(prices).length > 0, outdated };
}

export async function getRunChanges(supabase: Client, roundId: number) {
  return unwrap(await supabase.rpc("admin_run_changes", { p_round_id: roundId }));
}

export interface MatchAthlete {
  id: number;
  name: string;
  position: Position;
  club: string;
  /** Revisão atual dos minutos; 0 quando ainda não foram lançados. */
  minutesRevision: number;
  minutes: number | null;
}

/** Um jogo com os atletas dos dois clubes, os minutos e a versão atual de cada lance. */
export async function getMatchDetails(supabase: Client, matchId: number) {
  const { data: match, error } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle();
  if (error) throw error;
  if (!match) return null;
  const [clubs, prices, appearances, revisions] = await Promise.all([
    getClubNames(supabase),
    supabase
      .from("athlete_round_prices")
      .select("athlete_id, club_id, athletes!inner(name, position)")
      .eq("round_id", match.round_id)
      .in("club_id", [match.home_club_id, match.away_club_id]),
    supabase.from("match_appearances").select("athlete_id, revision, minutes").eq("match_id", matchId).order("revision"),
    supabase.from("match_events").select("*").eq("match_id", matchId).order("revision"),
  ]);
  // Em ordem de revisão, a última gravada no mapa é a que vale.
  const minutes = new Map(unwrap(appearances).map((a) => [a.athlete_id, a]));
  const events = new Map(unwrap(revisions).map((e) => [e.event_key, e]));
  const order: Position[] = ["goalkeeper", "defender", "midfielder", "forward", "coach"];
  const athletes: MatchAthlete[] = unwrap(prices)
    .map((p) => ({
      id: p.athlete_id,
      name: p.athletes.name,
      position: p.athletes.position,
      club: clubs.get(p.club_id) ?? "?",
      minutesRevision: minutes.get(p.athlete_id)?.revision ?? 0,
      minutes: minutes.get(p.athlete_id)?.minutes ?? null,
    }))
    .sort(
      (a, b) =>
        a.club.localeCompare(b.club, "pt-BR") ||
        order.indexOf(a.position) - order.indexOf(b.position) ||
        a.name.localeCompare(b.name, "pt-BR", { numeric: true }),
    );
  return {
    ...match,
    home: clubs.get(match.home_club_id) ?? "?",
    away: clubs.get(match.away_club_id) ?? "?",
    athletes,
    events: [...events.values()],
  };
}

/** Uma página do registro de ações, com os nomes dos atletas citados. */
export async function getLogPage(supabase: Client, beforeId: number | null) {
  const entries = unwrap(await supabase.rpc("admin_log_entries", { p_before_id: beforeId }));
  const ids = new Set(
    entries.flatMap((e) => [e.before?.athlete_id, e.after?.athlete_id]).filter((id) => typeof id === "number"),
  );
  const names = ids.size
    ? unwrap(await supabase.from("athletes").select("id, name").in("id", [...ids]))
    : [];
  return { entries, names: new Map(names.map((a) => [a.id, a.name])) };
}

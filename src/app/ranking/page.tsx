import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { RankingTable } from "@/components/ranking-table";
import { RoundPicker } from "@/components/round-picker";
import { requireAccount } from "@/lib/account";
import { readNumberParam } from "@/lib/params";
import {
  getCurrentSeason,
  getRoundRanking,
  getScoredRounds,
  getSeasonRanking,
} from "@/lib/scores";

export const metadata: Metadata = { title: "Ranking" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Ranking" wide>
      <Ranking searchParams={searchParams} />
    </AccountPage>
  );
}

async function Ranking({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAccount();
  const [params, season, allRounds] = await Promise.all([
    searchParams,
    getCurrentSeason(supabase),
    getScoredRounds(supabase),
  ]);
  const rounds = allRounds.filter((r) => r.seasonId === season?.id);

  if (!season || rounds.length === 0) {
    return (
      <>
        <p>Nenhuma rodada foi apurada ainda. O ranking aparece depois dos primeiros jogos.</p>
        <Links />
      </>
    );
  }

  const wanted = readNumberParam(params.rodada);
  const round = rounds.find((r) => r.number === wanted) ?? rounds[0];
  const [seasonRows, roundRows] = await Promise.all([
    getSeasonRanking(supabase, season.id),
    getRoundRanking(supabase, round.roundId),
  ]);

  return (
    <>
      <h2>{season.name}</h2>
      <p className="dica">
        Soma de todas as rodadas apuradas. Quem não escalou numa rodada fica com zero nela. Em
        caso de empate, fica à frente quem fez a maior pontuação numa rodada.
      </p>
      <RankingTable caption={`Ranking da ${season.name}`} rows={seasonRows} />
      <h2>Rodada {round.number}</h2>
      <RoundPicker action="/ranking" rounds={rounds.map((r) => r.number)} current={round.number} />
      <RankingTable caption={`Ranking da rodada ${round.number}`} rows={roundRows} />
      {season.is_synthetic && (
        <p className="dica">Temporada fictícia, com dados gerados para testar o jogo.</p>
      )}
      <Links />
    </>
  );
}

function Links() {
  return (
    <p>
      <Link href="/pontos">Meus pontos</Link> · <Link href="/ligas">Ligas</Link> ·{" "}
      <Link href="/time">Meu time</Link>
    </p>
  );
}

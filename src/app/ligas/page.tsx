import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import {
  CreateLeagueForm,
  DeleteLeagueForm,
  JoinLeagueForm,
  LeaveLeagueForm,
} from "@/components/league-forms";
import { RankingTable } from "@/components/ranking-table";
import { requireAccount } from "@/lib/account";
import { readNumberParam } from "@/lib/params";
import { getLeagueRanking, getMyLeagues } from "@/lib/scores";

export const metadata: Metadata = { title: "Ligas" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Ligas" wide>
      <Leagues searchParams={searchParams} />
    </AccountPage>
  );
}

async function Leagues({ searchParams }: { searchParams: SearchParams }) {
  const { supabase, profile } = await requireAccount();
  const [params, leagues] = await Promise.all([searchParams, getMyLeagues(supabase)]);
  const wanted = readNumberParam(params.liga);
  const league = leagues.find((l) => l.id === wanted);

  if (league) {
    const ranking = await getLeagueRanking(supabase, league.id);
    return (
      <>
        <h2>{league.name}</h2>
        <p>
          Código de convite: <code className="codigo">{league.invite_code}</code>
        </p>
        <p className="dica">
          Quem tiver o código pode entrar. Compartilhe só com quem você quer na liga. As ligas
          não têm prêmios: valem só pela disputa.
        </p>
        <RankingTable caption={`Ranking da liga ${league.name}`} rows={ranking ?? []} />
        {league.owner_id === profile.id ? (
          <DeleteLeagueForm league={league.id} />
        ) : (
          <LeaveLeagueForm league={league.id} />
        )}
        <p>
          <Link href="/ligas">Todas as minhas ligas</Link>
        </p>
      </>
    );
  }

  return (
    <>
      {wanted !== null && (
        <p role="alert" className="erro">
          Você não participa dessa liga, ou ela foi apagada.
        </p>
      )}
      <p>
        Ligas reúnem amigos num ranking próprio, com os mesmos pontos do ranking geral. Só entra
        quem tem o código de convite.
      </p>
      <h2>Minhas ligas</h2>
      {leagues.length > 0 ? (
        <ul>
          {leagues.map((l) => (
            <li key={l.id}>
              <Link href={`/ligas?liga=${l.id}`}>{l.name}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>Você ainda não participa de nenhuma liga.</p>
      )}
      <h2>Entrar numa liga</h2>
      <JoinLeagueForm />
      <h2>Criar uma liga</h2>
      <CreateLeagueForm />
      <p>
        <Link href="/ranking">Ranking geral</Link> · <Link href="/time">Meu time</Link>
      </p>
    </>
  );
}

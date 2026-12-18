import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { LineupBuilder } from "@/components/lineup-builder";
import { TeamNameForm } from "@/components/team-name-form";
import { requireAccount } from "@/lib/account";
import { getMarket, getOpenRound, getSavedLineup, getTeam } from "@/lib/market";

export const metadata: Metadata = { title: "Meu time" };

export default function Page() {
  return (
    <AccountPage title="Meu time" wide>
      <Team />
    </AccountPage>
  );
}

async function Team() {
  const { supabase } = await requireAccount();
  const [team, round] = await Promise.all([getTeam(supabase), getOpenRound(supabase)]);

  if (!team) {
    return (
      <>
        <p>Dê um nome ao seu time para começar. Cada conta tem um time.</p>
        <TeamNameForm />
      </>
    );
  }

  const [market, saved] = round
    ? await Promise.all([getMarket(supabase, round.id), getSavedLineup(supabase, round.id)])
    : [[], null];

  return (
    <>
      <p className="nome-time">{team.name}</p>
      <details>
        <summary>Renomear o time</summary>
        <TeamNameForm current={team.name} />
      </details>
      {round ? (
        <LineupBuilder roundId={round.id} roundNumber={round.number} market={market} saved={saved} />
      ) : (
        <p>O mercado está fechado. Volte quando a próxima rodada abrir.</p>
      )}
      <p>
        <Link href="/perfil">Voltar ao perfil</Link>
      </p>
    </>
  );
}

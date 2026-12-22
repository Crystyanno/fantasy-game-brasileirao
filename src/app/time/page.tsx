import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { LineupBuilder } from "@/components/lineup-builder";
import { TeamNameForm } from "@/components/team-name-form";
import { carryLineup } from "@/domain/lineup/carry";
import { requireAccount } from "@/lib/account";
import {
  formatDeadline,
  getMarket,
  getOpenRound,
  getPreviousLineup,
  getRoundDeadline,
  getSavedLineup,
  getTeam,
} from "@/lib/market";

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

  const [market, saved, deadline] = round
    ? await Promise.all([
        getMarket(supabase, round.id),
        getSavedLineup(supabase, round.id),
        getRoundDeadline(supabase, round.id),
      ])
    : [[], null, null];
  const previous = round && !saved ? await getPreviousLineup(supabase, round) : null;
  const suggestion = previous && {
    roundNumber: previous.roundNumber,
    ...carryLineup(previous.lineup, new Set(market.map((entry) => entry.id))),
  };

  return (
    <>
      <p className="nome-time">{team.name}</p>
      <details>
        <summary>Renomear o time</summary>
        <TeamNameForm current={team.name} />
      </details>
      {deadline && (
        <p className="aviso">
          O mercado da rodada {round?.number} fecha em {formatDeadline(deadline)} (horário de
          Brasília), quando começa o primeiro jogo. Depois disso a escalação não muda mais.
        </p>
      )}
      {round ? (
        <LineupBuilder
          roundId={round.id}
          roundNumber={round.number}
          market={market}
          saved={saved}
          suggestion={suggestion}
        />
      ) : (
        <p>O mercado está fechado. Volte quando a próxima rodada abrir.</p>
      )}
      <p>
        <Link href="/pontos">Pontos</Link> · <Link href="/ranking">Ranking</Link> ·{" "}
        <Link href="/ligas">Ligas</Link> · <Link href="/perfil">Perfil</Link>
      </p>
    </>
  );
}

import type { Metadata } from "next";
import { AccountPage } from "@/components/account-page";
import { RoundPicker } from "@/components/round-picker";
import { TeamPoints } from "@/components/team-points";
import { requireAccount } from "@/lib/account";
import { readNumberParam } from "@/lib/params";
import { getRoundPoints, getScoredRounds } from "@/lib/scores";

export const metadata: Metadata = { title: "Pontos" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Pontos da rodada">
      <Points searchParams={searchParams} />
    </AccountPage>
  );
}

async function Points({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAccount();
  const [params, rounds] = await Promise.all([searchParams, getScoredRounds(supabase)]);

  if (rounds.length === 0) {
    return (
      <p>Nenhuma rodada foi apurada ainda. Os pontos aparecem aqui depois dos jogos.</p>
    );
  }

  const wanted = readNumberParam(params.rodada);
  const round = rounds.find((r) => r.number === wanted) ?? rounds[0];
  const points = await getRoundPoints(supabase, round.runId);

  return (
    <>
      <RoundPicker action="/pontos" rounds={rounds.map((r) => r.number)} current={round.number} />
      {round.corrected && (
        <p className="aviso">
          Esta rodada teve lances corrigidos depois da primeira apuração. Os pontos abaixo já
          estão corrigidos.
        </p>
      )}
      {points ? (
        <>
          <TeamPoints roundNumber={round.number} points={points} />
          <p className="dica">
            Dados fictícios, gerados para testar o jogo. Nenhum lance aconteceu de verdade.
          </p>
        </>
      ) : (
        <p>Você não escalou time na rodada {round.number}, então ficou com zero.</p>
      )}
    </>
  );
}

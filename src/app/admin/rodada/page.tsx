import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { CopyPricesForm, MarketForm, ScoreForm } from "@/components/admin-forms";
import { AdminNav } from "@/components/admin-nav";
import { formatPoints } from "@/domain/scoring/labels";
import { getAdminRounds, getRoundDetails, getRunChanges, requireAdmin } from "@/lib/admin";
import { MATCH_STATUS_LABELS } from "@/lib/admin-validation";
import { formatDeadline } from "@/lib/market";
import { readNumberParam } from "@/lib/params";

export const metadata: Metadata = { title: "Administrar rodada" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Administrar rodada" wide>
      <Round searchParams={searchParams} />
    </AccountPage>
  );
}

async function Round({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAdmin();
  const [params, rounds] = await Promise.all([searchParams, getAdminRounds(supabase)]);
  const round = rounds.find((r) => r.number === readNumberParam(params.rodada));
  if (!round) {
    return (
      <>
        <AdminNav />
        <p role="alert" className="erro">
          Rodada não encontrada.
        </p>
      </>
    );
  }
  const scored = round.runs.length > 0;
  const [{ matches, hasPrices, outdated }, changes] = await Promise.all([
    getRoundDetails(supabase, round),
    scored ? getRunChanges(supabase, round.id) : [],
  ]);

  return (
    <>
      <AdminNav />
      <h2>Rodada {round.number}</h2>
      <p>
        {round.closesAt
          ? `Primeiro jogo: ${formatDeadline(round.closesAt)}.`
          : "Os jogos ainda não têm horário."}{" "}
        {round.correctionsUntil && `Correções até ${formatDeadline(round.correctionsUntil)}.`}{" "}
        {round.final && scored && <strong>Rodada definitiva.</strong>}
      </p>

      <h2>Mercado</h2>
      <p>{round.marketOpen ? (round.closed ? "Aberto, mas o prazo de escalação já passou." : "Aberto.") : "Fechado."}</p>
      {!hasPrices && !round.closed && (
        <>
          <p>Esta rodada ainda não tem preços.</p>
          {round.number > 1 && (
            <details>
              <summary>Copiar preços da rodada {round.number - 1}</summary>
              <CopyPricesForm round={round.id} number={round.number} />
            </details>
          )}
        </>
      )}
      {(round.marketOpen || (hasPrices && !round.closed)) && (
        <details>
          <summary>{round.marketOpen ? "Fechar o mercado" : "Abrir o mercado"}</summary>
          <MarketForm key={String(round.marketOpen)} round={round.id} number={round.number} open={round.marketOpen} />
        </details>
      )}

      <h2>Jogos</h2>
      <div className="tabela">
        <table>
          <caption className="visualmente-oculto">Jogos da rodada {round.number}</caption>
          <thead>
            <tr>
              <th scope="col">Jogo</th>
              <th scope="col">Horário</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((match) => (
              <tr key={match.id}>
                <th scope="row">
                  <Link href={`/admin/jogo?jogo=${match.id}`}>
                    {match.home} x {match.away}
                  </Link>
                </th>
                <td>{match.kickoff_at ? formatDeadline(match.kickoff_at) : "Sem horário"}</td>
                <td>{MATCH_STATUS_LABELS[match.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Apuração</h2>
      {outdated && (
        <p className="aviso">
          Há lances ou minutos alterados depois da última apuração. Apure de novo para que valham nos
          rankings.
        </p>
      )}
      {!round.closed && <p>A rodada pode ser apurada depois do primeiro jogo.</p>}
      {round.closed && round.pendingMatches > 0 && (
        <p>
          Falta encerrar, adiar ou cancelar {round.pendingMatches}{" "}
          {round.pendingMatches === 1 ? "jogo" : "jogos"} antes de apurar.
        </p>
      )}
      {round.closed && round.pendingMatches === 0 && !(round.final && scored) && (
        <details>
          <summary>{scored ? "Apurar de novo" : "Apurar a rodada"}</summary>
          <ScoreForm round={round.id} again={scored} />
        </details>
      )}
      {scored && (
        <>
          <h3>Mudanças da última apuração</h3>
          {round.runs.length === 1 ? (
            <p>Esta foi a primeira apuração da rodada.</p>
          ) : changes.length === 0 ? (
            <p>Nenhum time mudou de pontos.</p>
          ) : (
            <div className="tabela">
              <table>
                <caption className="visualmente-oculto">Times que mudaram de pontos</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col" className="numero">
                      Antes
                    </th>
                    <th scope="col" className="numero">
                      Agora
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((change, index) => (
                    <tr key={index}>
                      <th scope="row">{change.team_name}</th>
                      <td className="numero">
                        {change.points_before === null ? "—" : formatPoints(change.points_before)}
                      </td>
                      <td className="numero">{formatPoints(change.points_after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Histórico de apurações</h3>
          <ul>
            {round.runs.map((run) => (
              <li key={run.id}>
                Nº {run.id}, {formatDeadline(run.created_at)}: {run.reason}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

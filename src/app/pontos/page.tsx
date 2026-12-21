import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { RoundPicker } from "@/components/round-picker";
import { POSITION_LABELS } from "@/domain/lineup/rules";
import { NOTE_LABELS, REASON_LABELS, RULE_LABELS, formatPoints } from "@/domain/scoring/labels";
import { requireAccount } from "@/lib/account";
import { readNumberParam } from "@/lib/params";
import { getRoundPoints, getScoredRounds } from "@/lib/scores";

export const metadata: Metadata = { title: "Pontos" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Pontos da rodada" wide>
      <Points searchParams={searchParams} />
    </AccountPage>
  );
}

async function Points({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAccount();
  const [params, rounds] = await Promise.all([searchParams, getScoredRounds(supabase)]);

  if (rounds.length === 0) {
    return (
      <>
        <p>Nenhuma rodada foi apurada ainda. Os pontos aparecem aqui depois dos jogos.</p>
        <Links />
      </>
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
          <p className="total">
            Total: <strong>{formatPoints(points.total)}</strong> pontos
          </p>
          <p>
            {points.captainPlayed
              ? `Bônus do capitão: ${formatPoints(points.captainBonus)} pontos.`
              : "O capitão não jogou, então não houve bônus."}
          </p>
          <div className="tabela">
            <table>
              <caption className="visualmente-oculto">Pontos de cada atleta da escalação</caption>
              <thead>
                <tr>
                  <th scope="col">Atleta</th>
                  <th scope="col">Posição</th>
                  <th scope="col">Situação</th>
                  <th scope="col" className="numero">
                    Pontos
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.slots.map((slot) => (
                  <tr key={slot.athleteId}>
                    <th scope="row">
                      {slot.name}
                      {slot.isCaptain && " (capitão)"}
                      {slot.lines.length > 0 && (
                        <details>
                          <summary>Como pontuou</summary>
                          <ul className="lances">
                            {slot.lines.map((line, index) => (
                              <li key={index}>
                                {RULE_LABELS[line.rule]}
                                {line.quantity > 1 && ` (${line.quantity}x)`}: {formatPoints(line.points)}
                                {line.note && ` — ${NOTE_LABELS[line.note]}`}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </th>
                    <td>{POSITION_LABELS[slot.position]}</td>
                    <td>
                      {REASON_LABELS[slot.reason]}
                      {slot.reserve && `: ${slot.reserve.name}`}
                    </td>
                    <td className="numero">{formatPoints(slot.points)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="dica">
            Dados fictícios, gerados para testar o jogo. Nenhum lance aconteceu de verdade.
          </p>
        </>
      ) : (
        <p>Você não escalou time na rodada {round.number}, então ficou com zero.</p>
      )}
      <Links />
    </>
  );
}

function Links() {
  return (
    <p>
      <Link href="/ranking">Ver ranking</Link> · <Link href="/time">Meu time</Link>
    </p>
  );
}

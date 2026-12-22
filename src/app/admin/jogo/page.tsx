import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { EventForm, KickoffForm, MatchStatusForm, MinutesForm } from "@/components/admin-forms";
import { AdminNav } from "@/components/admin-nav";
import { POSITION_LABELS } from "@/domain/lineup/rules";
import { getAdminRounds, getMatchDetails, requireAdmin } from "@/lib/admin";
import {
  EVENT_STATUS_LABELS,
  MATCH_STATUS_LABELS,
  describeLance,
  kickoffInput,
} from "@/lib/admin-validation";
import { formatDeadline } from "@/lib/market";
import { readNumberParam } from "@/lib/params";

export const metadata: Metadata = { title: "Administrar jogo" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Administrar jogo" wide>
      <Match searchParams={searchParams} />
    </AccountPage>
  );
}

async function Match({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const id = readNumberParam(params.jogo);
  const [match, rounds] = await Promise.all([
    id ? getMatchDetails(supabase, id) : null,
    getAdminRounds(supabase),
  ]);
  const round = rounds.find((r) => r.id === match?.round_id);
  if (!match || !round) {
    return (
      <>
        <AdminNav />
        <p role="alert" className="erro">
          Jogo não encontrado.
        </p>
      </>
    );
  }

  const started = match.kickoff_at !== null && new Date(match.kickoff_at) <= new Date();
  const locked = round.final && round.runs.length > 0;
  const canEdit = started && !round.final && match.athletes.length > 0;
  const editing = canEdit ? match.events.find((e) => e.event_key === params.lance) : undefined;
  const nameOf = new Map(match.athletes.map((a) => [a.id, a]));
  const address = `/admin/jogo?jogo=${match.id}`;

  return (
    <>
      <AdminNav />
      <h2>
        {match.home} x {match.away}
      </h2>
      <p>
        <Link href={`/admin/rodada?rodada=${round.number}`}>Rodada {round.number}</Link> ·{" "}
        {match.kickoff_at ? formatDeadline(match.kickoff_at) : "Sem horário"} ·{" "}
        {MATCH_STATUS_LABELS[match.status]}
      </p>
      {round.final && <p className="aviso">O prazo de correções desta rodada acabou.</p>}

      {!round.closed && (
        <details>
          <summary>Mudar o horário</summary>
          <KickoffForm match={match.id} current={match.kickoff_at ? kickoffInput(match.kickoff_at) : ""} />
        </details>
      )}
      {!locked && (
        <details>
          <summary>Mudar a situação</summary>
          <MatchStatusForm match={match.id} current={match.status} />
        </details>
      )}
      {!started && <p>Lances e minutos podem ser lançados depois do início do jogo.</p>}

      {editing && (
        <section className="aviso" aria-labelledby="correcao">
          <h2 id="correcao">Corrigir ou anular um lance</h2>
          <p>
            Hoje: {describeLance(editing)}, {nameOf.get(editing.athlete_id)?.name ?? "atleta"}.
          </p>
          <EventForm
            key={editing.event_key}
            athletes={match.athletes}
            event={{
              key: editing.event_key,
              revision: editing.revision + 1,
              match: match.id,
              athlete: editing.athlete_id,
              type: editing.type,
              status: editing.status,
              quantity: editing.quantity,
              cause: editing.cause,
              outcome: editing.outcome,
              minutes: editing.minutes,
            }}
          />
          <p>
            <Link href={address}>Voltar sem corrigir</Link>
          </p>
        </section>
      )}

      <h2>Lances</h2>
      {canEdit && !editing && (
        <details>
          <summary>Lançar um lance novo</summary>
          <EventForm
            athletes={match.athletes}
            event={{ key: `manual-${crypto.randomUUID()}`, revision: 1, match: match.id }}
          />
        </details>
      )}
      {match.events.length === 0 ? (
        <p>Nenhum lance registrado.</p>
      ) : (
        <div className="tabela">
          <table>
            <caption className="visualmente-oculto">Lances do jogo, na versão atual</caption>
            <thead>
              <tr>
                <th scope="col">Atleta</th>
                <th scope="col">Clube</th>
                <th scope="col">Lance</th>
                <th scope="col">Situação</th>
                {canEdit && <th scope="col">Ação</th>}
              </tr>
            </thead>
            <tbody>
              {match.events.map((event) => {
                const athlete = nameOf.get(event.athlete_id);
                return (
                  <tr key={event.event_key}>
                    <th scope="row">{athlete?.name ?? "Atleta"}</th>
                    <td>{athlete?.club}</td>
                    <td>{describeLance(event)}</td>
                    <td>
                      {EVENT_STATUS_LABELS[event.status]}
                      {event.revision > 1 && `, versão ${event.revision}`}
                    </td>
                    {canEdit && (
                      <td>
                        <Link href={`${address}&lance=${encodeURIComponent(event.event_key)}`}>
                          Corrigir
                          <span className="visualmente-oculto">
                            {" "}
                            {describeLance(event)} de {athlete?.name}
                          </span>
                        </Link>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2>Minutos em campo</h2>
      {canEdit && (
        <details>
          <summary>Lançar ou corrigir minutos</summary>
          <MinutesForm match={match.id} athletes={match.athletes.filter((a) => a.position !== "coach")} />
        </details>
      )}
      <div className="tabela">
        <table>
          <caption className="visualmente-oculto">Minutos de cada atleta</caption>
          <thead>
            <tr>
              <th scope="col">Atleta</th>
              <th scope="col">Clube</th>
              <th scope="col">Posição</th>
              <th scope="col" className="numero">
                Minutos
              </th>
            </tr>
          </thead>
          <tbody>
            {match.athletes
              .filter((a) => a.position !== "coach")
              .map((a) => (
                <tr key={a.id}>
                  <th scope="row">{a.name}</th>
                  <td>{a.club}</td>
                  <td>{POSITION_LABELS[a.position]}</td>
                  <td className="numero">{a.minutes ?? "—"}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

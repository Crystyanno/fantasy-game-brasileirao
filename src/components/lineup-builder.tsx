"use client";

import { useActionState, useMemo, useState } from "react";
import { saveLineup } from "@/app/time/actions";
import type { CarriedLineup } from "@/domain/lineup/carry";
import {
  FORMATIONS,
  PLAYER_POSITIONS,
  POSITION_LABELS,
  type Formation,
  type PlayerPosition,
  type Position,
} from "@/domain/lineup/rules";
import { LINEUP_ERRORS, checkLineup, formatCoins, type MarketAthlete } from "@/domain/lineup/validate";
import type { MarketEntry, SavedLineup } from "@/lib/market";

interface Props {
  roundId: number;
  roundNumber: number;
  market: MarketEntry[];
  saved: SavedLineup | null;
  /** Escalação de uma rodada anterior, usada enquanto esta não tem uma salva. */
  suggestion: { roundNumber: number; lineup: CarriedLineup; removed: number } | null;
}

const ALL_POSITIONS: readonly Position[] = [...PLAYER_POSITIONS, "coach"];
const PAGE = 60;
// Fuso fixo: servidor e navegador mostram o mesmo horário.
const SAVED_AT = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function LineupBuilder({ roundId, roundNumber, market, saved, suggestion }: Props) {
  const byId = useMemo(() => new Map(market.map((entry) => [entry.id, entry])), [market]);
  const priced = useMemo(
    () => new Map<number, MarketAthlete>(market.map(({ id, position, price }) => [id, { id, position, price }])),
    [market],
  );
  const clubs = useMemo(() => [...new Set(market.map((entry) => entry.club))].sort(), [market]);

  const initial: CarriedLineup | undefined = saved ?? suggestion?.lineup;
  const [formation, setFormation] = useState<Formation>(initial?.formation ?? "4-3-3");
  const [starters, setStarters] = useState<number[]>(initial?.starters ?? []);
  const [coach, setCoach] = useState<number | null>(initial?.coach ?? null);
  const [reserves, setReserves] = useState<number[]>(initial?.reserves ?? []);
  const [captain, setCaptain] = useState<number | null>(initial?.captain ?? null);
  const [filter, setFilter] = useState({ position: "", club: "", maxPrice: "", name: "" });
  const [state, action, pending] = useActionState(saveLineup, {});

  const lineup = { formation, starters, coach, reserves, captain };
  const check = checkLineup(lineup, priced);
  const wanted = FORMATIONS[formation];
  const chosen = new Set([...starters, ...reserves, ...(coach === null ? [] : [coach])]);

  const remove = (id: number) => {
    setStarters((list) => list.filter((item) => item !== id));
    setReserves((list) => list.filter((item) => item !== id));
    if (coach === id) setCoach(null);
    if (captain === id) setCaptain(null);
  };
  const addStarter = (id: number) => setStarters((list) => [...list, id]);
  const addReserve = (id: number) => setReserves((list) => [...list, id]);

  const startersAt = (position: PlayerPosition) =>
    starters.filter((id) => byId.get(id)?.position === position);
  const reserveAt = (position: PlayerPosition) =>
    reserves.find((id) => byId.get(id)?.position === position);

  const maxPrice = Number(filter.maxPrice.replace(",", "."));
  const name = filter.name.trim().toLocaleLowerCase("pt-BR");
  const visible = market.filter(
    (entry) =>
      (!filter.position || entry.position === filter.position) &&
      (!filter.club || entry.club === filter.club) &&
      (!filter.maxPrice || !Number.isFinite(maxPrice) || entry.price <= Math.round(maxPrice * 100)) &&
      (!name || entry.name.toLocaleLowerCase("pt-BR").includes(name)),
  );

  const athleteLabel = (id: number) => {
    const entry = byId.get(id);
    return entry ? `${entry.name} (${entry.club}), ${formatCoins(entry.price)}` : `Atleta ${id}`;
  };

  return (
    <div className="montador">
      {market.some((entry) => entry.isSynthetic) && (
        <p className="aviso">
          <strong>Dados fictícios.</strong> Clubes, atletas e preços são inventados, só para testar o
          mercado.
        </p>
      )}

      <section aria-labelledby="escalacao-titulo">
        <h2 id="escalacao-titulo">Escalação da rodada {roundNumber}</h2>
        {suggestion && !saved && !state.success && (
          <p className="aviso alerta">
            <strong>Ainda não vale.</strong> Este é o seu time da rodada {suggestion.roundNumber}.
            {suggestion.removed > 0 &&
              (suggestion.removed === 1
                ? " Um atleta saiu do mercado e ficou de fora."
                : ` ${suggestion.removed} atletas saíram do mercado e ficaram de fora.`)}{" "}
            Confira, mude o que quiser e salve. Sem salvar, você fica com zero na rodada {roundNumber}.
          </p>
        )}
        <dl className="placar">
          <div>
            <dt>Custo</dt>
            <dd>{formatCoins(check.cost)}</dd>
          </div>
          <div>
            <dt>Saldo</dt>
            <dd className={check.balance < 0 ? "erro" : undefined}>{formatCoins(check.balance)}</dd>
          </div>
        </dl>
        <p className="dica">Orçamento de 100 moedas para titulares e técnico. Reservas não contam.</p>

        <div className="campo">
          <label htmlFor="formacao">Formação</label>
          <select
            id="formacao"
            value={formation}
            onChange={(event) => setFormation(event.target.value as Formation)}
          >
            {Object.keys(FORMATIONS).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </div>

        {PLAYER_POSITIONS.map((position) => {
          const list = startersAt(position);
          const reserve = reserveAt(position);
          return (
            <fieldset key={position} className="posicao">
              <legend>
                {POSITION_LABELS[position]}: {list.length} de {wanted[position]}
              </legend>
              <ul>
                {list.map((id) => (
                  <li key={id}>
                    <label className="capitao">
                      <input
                        type="radio"
                        name="capitao"
                        aria-label={`Escolher ${byId.get(id)?.name ?? "atleta"} como capitão`}
                        checked={captain === id}
                        onChange={() => setCaptain(id)}
                      />
                    </label>
                    <span>{athleteLabel(id)}</span>
                    <button type="button" className="secundario pequeno" onClick={() => remove(id)}>
                      Remover <span className="visualmente-oculto">{byId.get(id)?.name}</span>
                    </button>
                  </li>
                ))}
                {reserve !== undefined && (
                  <li className="reserva">
                    <span>Reserva: {athleteLabel(reserve)}</span>
                    <button type="button" className="secundario pequeno" onClick={() => remove(reserve)}>
                      Remover <span className="visualmente-oculto">{byId.get(reserve)?.name}</span>
                    </button>
                  </li>
                )}
              </ul>
            </fieldset>
          );
        })}

        <fieldset className="posicao">
          <legend>Técnico: {coach === null ? 0 : 1} de 1</legend>
          {coach !== null && (
            <ul>
              <li>
                <span>{athleteLabel(coach)}</span>
                <button type="button" className="secundario pequeno" onClick={() => remove(coach)}>
                  Remover <span className="visualmente-oculto">{byId.get(coach)?.name}</span>
                </button>
              </li>
            </ul>
          )}
        </fieldset>
        <p className="dica">Marque o círculo ao lado de um titular para escolhê-lo como capitão.</p>

        {check.errors.length > 0 && (
          <div className="pendencias" aria-live="polite">
            <p>Para salvar, falta resolver:</p>
            <ul>
              {check.errors.map((code) => (
                <li key={code}>{LINEUP_ERRORS[code]}</li>
              ))}
            </ul>
          </div>
        )}

        <form action={action}>
          <input type="hidden" name="lineup" value={JSON.stringify({ roundId, ...lineup })} />
          {state.message && (
            <p role={state.success ? "status" : "alert"} className={state.success ? "sucesso" : "erro"}>
              {state.message}
            </p>
          )}
          <button type="submit" disabled={pending || check.errors.length > 0}>
            {pending ? "Salvando…" : "Salvar escalação"}
          </button>
          {saved && !state.success && (
            <p className="dica">Última escalação salva em {SAVED_AT.format(new Date(saved.savedAt))}.</p>
          )}
        </form>
      </section>

      <section aria-labelledby="mercado-titulo">
        <h2 id="mercado-titulo">Mercado</h2>
        <div className="filtros">
          <div className="campo">
            <label htmlFor="filtro-posicao">Posição</label>
            <select
              id="filtro-posicao"
              value={filter.position}
              onChange={(event) => setFilter({ ...filter, position: event.target.value })}
            >
              <option value="">Todas</option>
              {ALL_POSITIONS.map((position) => (
                <option key={position} value={position}>
                  {POSITION_LABELS[position]}
                </option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="filtro-clube">Clube</label>
            <select
              id="filtro-clube"
              value={filter.club}
              onChange={(event) => setFilter({ ...filter, club: event.target.value })}
            >
              <option value="">Todos</option>
              {clubs.map((club) => (
                <option key={club}>{club}</option>
              ))}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="filtro-preco">Preço máximo</label>
            <input
              id="filtro-preco"
              inputMode="decimal"
              value={filter.maxPrice}
              onChange={(event) => setFilter({ ...filter, maxPrice: event.target.value })}
            />
          </div>
          <div className="campo">
            <label htmlFor="filtro-nome">Nome</label>
            <input
              id="filtro-nome"
              type="search"
              value={filter.name}
              onChange={(event) => setFilter({ ...filter, name: event.target.value })}
            />
          </div>
        </div>

        <p className="dica" aria-live="polite">
          {visible.length} {visible.length === 1 ? "atleta" : "atletas"}{visible.length > PAGE ? `; mostrando os ${PAGE} primeiros. Use os filtros.` : "."}
        </p>
        <div className="tabela">
          <table>
            <thead>
              <tr>
                <th scope="col">Atleta</th>
                <th scope="col">Clube</th>
                <th scope="col">Posição</th>
                <th scope="col" className="numero">Preço</th>
                <th scope="col">
                  <span className="visualmente-oculto">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.slice(0, PAGE).map((entry) => {
                const taken = chosen.has(entry.id);
                const position = entry.position;
                return (
                  <tr key={entry.id}>
                    <th scope="row">{entry.name}</th>
                    <td>{entry.club}</td>
                    <td>{POSITION_LABELS[position]}</td>
                    <td className="numero">{formatCoins(entry.price)}</td>
                    <td className="acoes">
                      {taken ? (
                        <button type="button" className="secundario pequeno" onClick={() => remove(entry.id)}>
                          Remover
                        </button>
                      ) : position === "coach" ? (
                        <button type="button" className="pequeno" onClick={() => setCoach(entry.id)}>
                          {coach === null ? "Escolher" : "Trocar"}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="pequeno"
                            disabled={startersAt(position).length >= wanted[position]}
                            onClick={() => addStarter(entry.id)}
                          >
                            Titular
                          </button>
                          <button
                            type="button"
                            className="secundario pequeno"
                            disabled={reserveAt(position) !== undefined}
                            onClick={() => addReserve(entry.id)}
                          >
                            Reserva
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

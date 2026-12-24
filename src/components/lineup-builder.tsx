"use client";

import { useActionState, useMemo, useState } from "react";
import { saveLineup } from "@/app/time/actions";
import { AthletePicker } from "@/components/athlete-picker";
import {
  placeAthlete,
  priceLimit,
  removeAthlete,
  sameLineup,
  type Draft,
  type Slot,
} from "@/domain/lineup/edit";
import { FORMATIONS, PLAYER_POSITIONS, POSITION_LABELS, type Formation } from "@/domain/lineup/rules";
import { LINEUP_ERRORS, checkLineup, formatCoins, type MarketAthlete } from "@/domain/lineup/validate";
import type { MarketEntry, SavedLineup } from "@/lib/market";

interface Props {
  roundId: number;
  roundNumber: number;
  market: MarketEntry[];
  saved: SavedLineup | null;
  /** Escalação de uma rodada anterior, usada enquanto esta não tem uma salva. */
  suggestion: { roundNumber: number; lineup: Draft; removed: number } | null;
}

const EMPTY: Draft = { formation: "4-3-3", starters: [], coach: null, reserves: [], captain: null };
/** O ataque fica no alto do campo. */
const ROWS = [...PLAYER_POSITIONS].reverse();
// Fuso fixo: servidor e navegador mostram o mesmo horário.
const SAVED_AT = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function LineupBuilder({ roundId, roundNumber, market, saved, suggestion }: Props) {
  const byId = useMemo(() => new Map(market.map((entry) => [entry.id, entry])), [market]);
  const priced: ReadonlyMap<number, MarketAthlete> = byId;

  const [draft, setDraft] = useState<Draft>(() => {
    const { formation, starters, coach, reserves, captain } = saved ?? suggestion?.lineup ?? EMPTY;
    return { formation, starters, coach, reserves, captain };
  });
  const [slot, setSlot] = useState<Slot | null>(null);
  const [state, action, pending] = useActionState(saveLineup, {});

  const check = checkLineup(draft, priced);
  const unsaved = !saved || !sameLineup(draft, saved);

  const slotButton = (target: Slot, key: string | number) => {
    const entry = target.replaces === null ? undefined : byId.get(target.replaces);
    const label = POSITION_LABELS[target.position];
    const isCaptain = target.replaces !== null && draft.captain === target.replaces;
    return (
      <li key={key}>
        <button
          type="button"
          className={target.replaces === null ? "vaga vazia" : "vaga"}
          aria-haspopup="dialog"
          onClick={() => setSlot(target)}
        >
          {target.role !== "starter" && (
            <span className="papel">{target.role === "coach" ? label : `Reserva: ${label}`}</span>
          )}
          {target.replaces === null ? (
            <>
              <span className="mais" aria-hidden="true">
                +
              </span>
              <span className={target.role === "starter" ? undefined : "visualmente-oculto"}>
                <span className="visualmente-oculto">Escolher </span>
                {label}
              </span>
            </>
          ) : (
            <>
              {isCaptain && (
                <span className="faixa">
                  C<span className="visualmente-oculto">apitão: </span>
                </span>
              )}
              <span className="nome">{entry?.name ?? "Fora do mercado"}</span>
              {entry && <span className="preco">{formatCoins(entry.price)}</span>}
            </>
          )}
        </button>
      </li>
    );
  };

  return (
    <div className="montador">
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
        <div className="campo">
          <label htmlFor="formacao">Formação</label>
          <select
            id="formacao"
            value={draft.formation}
            onChange={(event) => setDraft({ ...draft, formation: event.target.value as Formation })}
          >
            {Object.keys(FORMATIONS).map((key) => (
              <option key={key}>{key}</option>
            ))}
          </select>
        </div>
        <p className="dica">Toque numa vaga para escolher, trocar, remover ou definir o capitão.</p>

        <div className="gramado">
          {ROWS.map((position) => {
            const chosen = draft.starters.filter((id) => byId.get(id)?.position === position);
            const wanted = FORMATIONS[draft.formation][position];
            const extra = chosen.length - wanted;
            return (
              <div key={position} className="linha">
                <h3 className={extra > 0 ? "sobra" : "visualmente-oculto"}>
                  {POSITION_LABELS[position]}: {chosen.length} de {wanted}
                  {extra > 0 && `. Remova ${extra}.`}
                </h3>
                <ul>
                  {Array.from({ length: Math.max(chosen.length, wanted) }, (_, index) =>
                    slotButton({ role: "starter", position, replaces: chosen[index] ?? null }, index),
                  )}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="banco-titulo">
        <h2 id="banco-titulo">Banco</h2>
        <ul className="banco">
          {slotButton({ role: "coach", position: "coach", replaces: draft.coach }, "coach")}
          {PLAYER_POSITIONS.map((position) =>
            slotButton(
              {
                role: "reserve",
                position,
                replaces: draft.reserves.find((id) => byId.get(id)?.position === position) ?? null,
              },
              position,
            ),
          )}
        </ul>
        <p className="dica">
          O orçamento de 100 moedas vale para titulares e técnico. Os reservas são opcionais, não
          contam no orçamento e só entram se um titular da mesma posição não jogar.
        </p>
        {check.errors.length > 0 && (
          <div className="pendencias" id="pendencias">
            <p>Para salvar, falta resolver:</p>
            <ul>
              {check.errors.map((code) => (
                <li key={code}>{LINEUP_ERRORS[code]}</li>
              ))}
            </ul>
          </div>
        )}
        {market.some((entry) => entry.isSynthetic) && (
          <p className="aviso">
            <strong>Dados fictícios.</strong> Clubes, atletas e preços são inventados, só para testar
            o mercado.
          </p>
        )}
      </section>

      <form action={action} className="barra">
        <input type="hidden" name="lineup" value={JSON.stringify({ roundId, ...draft })} />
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
        <button
          type="submit"
          disabled={pending || check.errors.length > 0}
          aria-describedby={check.errors.length > 0 ? "pendencias" : undefined}
        >
          {pending ? "Salvando…" : "Salvar"}
          <span className="visualmente-oculto"> escalação</span>
        </button>
        <p className="estado" aria-live="polite">
          {state.message && !state.success ? (
            <span className="erro">{state.message}</span>
          ) : check.errors.length > 0 ? (
            <span className="erro">
              {check.errors.length === 1 ? LINEUP_ERRORS[check.errors[0]] : `Faltam ${check.errors.length} ajustes para salvar.`}
            </span>
          ) : unsaved ? (
            "Alterações ainda não salvas."
          ) : (
            <span className="sucesso">Salva em {SAVED_AT.format(new Date(saved.savedAt))}.</span>
          )}
        </p>
      </form>

      {slot && (
        <AthletePicker
          slot={slot}
          draft={draft}
          market={market}
          limit={priceLimit(draft, slot, priced)}
          onPick={(id) => setDraft(placeAthlete(draft, slot, id))}
          onRemove={(id) => setDraft(removeAthlete(draft, id))}
          onCaptain={(id) => setDraft({ ...draft, captain: id })}
          onClose={() => setSlot(null)}
        />
      )}
    </div>
  );
}

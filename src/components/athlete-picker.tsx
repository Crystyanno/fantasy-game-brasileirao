"use client";

import { useEffect, useRef, useState } from "react";
import { listCandidates, type Draft, type Slot } from "@/domain/lineup/edit";
import { POSITION_LABELS } from "@/domain/lineup/rules";
import { formatCoins } from "@/domain/lineup/validate";
import type { MarketEntry } from "@/lib/market";

const PAGE = 60;

interface Props {
  slot: Slot;
  draft: Draft;
  market: MarketEntry[];
  /** Maior preço que cabe na vaga; `null` se não houver limite. */
  limit: number | null;
  onPick: (id: number) => void;
  onRemove: (id: number) => void;
  onCaptain: (id: number) => void;
  onClose: () => void;
}

/** Janela de uma vaga: quem está nela e quem pode entrar. */
export function AthletePicker({ slot, draft, market, limit, onPick, onRemove, onCaptain, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [club, setClub] = useState("");
  const [onlyFitting, setOnlyFitting] = useState(true);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // Fechar pela própria janela devolve o foco à vaga; só depois ela sai da tela.
  const finish = (change?: () => void) => {
    change?.();
    dialog.current?.close();
  };

  const position = POSITION_LABELS[slot.position];
  const title = slot.role === "reserve" ? `Reserva: ${position}` : position;
  const current = market.find((entry) => entry.id === slot.replaces);
  const samePosition = market.filter((entry) => entry.position === slot.position);
  const clubs = [...new Set(samePosition.map((entry) => entry.club))].sort();
  const maxPrice = onlyFitting ? limit : null;
  const candidates = listCandidates(market, draft, slot, { name, club, maxPrice });

  return (
    <dialog
      ref={dialog}
      className="janela"
      aria-labelledby="janela-titulo"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) finish();
      }}
    >
      <div className="janela-conteudo">
        <header>
          <h2 id="janela-titulo">{title}</h2>
          <button type="button" className="secundario pequeno" onClick={() => finish()}>
            Fechar
          </button>
        </header>

        {current && (
          <div className="atual">
            <p>
              <strong>{current.name}</strong>
              {draft.captain === current.id && " (capitão)"}
              <br />
              {current.club} · {formatCoins(current.price)}
            </p>
            <p className="botoes">
              {slot.role === "starter" && draft.captain !== current.id && (
                <button type="button" className="pequeno" onClick={() => finish(() => onCaptain(current.id))}>
                  Tornar capitão
                </button>
              )}
              <button
                type="button"
                className="secundario pequeno"
                onClick={() => finish(() => onRemove(current.id))}
              >
                Remover
              </button>
            </p>
          </div>
        )}

        <h3>{current ? "Trocar por" : "Escolher"}</h3>
        <div className="filtros">
          <div className="campo">
            <label htmlFor="filtro-nome">Nome</label>
            <input
              id="filtro-nome"
              type="search"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="campo">
            <label htmlFor="filtro-clube">Clube</label>
            <select id="filtro-clube" value={club} onChange={(event) => setClub(event.target.value)}>
              <option value="">Todos</option>
              {clubs.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </div>
        {limit !== null && (
          <label className="aceite">
            <input
              type="checkbox"
              checked={onlyFitting}
              onChange={(event) => setOnlyFitting(event.target.checked)}
            />
            <span>
              {slot.role === "reserve"
                ? `Só quem custa até ${formatCoins(limit)}, o preço do titular mais barato da posição`
                : limit > 0
                  ? `Só quem cabe no saldo: até ${formatCoins(limit)}`
                  : "Só quem cabe no saldo (não há saldo para esta vaga)"}
            </span>
          </label>
        )}

        <p className="dica" aria-live="polite">
          {candidates.length === 0
            ? "Nenhum atleta com esses filtros."
            : `${candidates.length} ${candidates.length === 1 ? "atleta" : "atletas"}${
                candidates.length > PAGE ? `; mostrando os ${PAGE} primeiros. Use os filtros.` : "."
              }`}
        </p>
        <ul className="opcoes">
          {candidates.slice(0, PAGE).map((entry) => (
            <li key={entry.id}>
              <button type="button" onClick={() => finish(() => onPick(entry.id))}>
                <span>
                  <strong>{entry.name}</strong>
                  <br />
                  {entry.club}
                </span>
                <span className="numero">
                  {formatCoins(entry.price)}
                  {limit !== null && entry.price > limit && (
                    <>
                      <br />
                      <span className="erro">
                        {slot.role === "reserve" ? "Acima do limite" : "Acima do saldo"}
                      </span>
                    </>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}

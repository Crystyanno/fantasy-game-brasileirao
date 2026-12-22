"use client";

import { startTransition, useActionState, useId, useState, type FormEvent, type ReactNode } from "react";
import {
  copyPrices,
  saveEvent,
  scoreRound,
  setKickoff,
  setMarket,
  setMatchStatus,
  setMinutes,
} from "@/app/admin/actions";
import { POSITION_LABELS } from "@/domain/lineup/rules";
import { OUTCOME_LABELS, RULE_LABELS } from "@/domain/scoring/labels";
import type { MatchAthlete } from "@/lib/admin";
import {
  CAUSE_LABELS,
  EVENT_STATUS_LABELS,
  MATCH_STATUS_LABELS,
  MISS_LABELS,
  allowsQuantity,
  lanceTypes,
  type AdminFormState,
  type EventInput,
  type LanceType,
  type MatchStatus,
} from "@/lib/admin-validation";

interface AdminFormProps {
  action: (state: AdminFormState, form: FormData) => Promise<AdminFormState>;
  submitLabel: string;
  /** O que a pessoa confirma ao marcar a caixa. */
  confirmLabel: string;
  hidden: Record<string, string | number>;
  children?: ReactNode;
}

/** Formulário de ação sensível: sempre com motivo e confirmação. */
function AdminForm({ action, submitLabel, confirmLabel, hidden, children }: AdminFormProps) {
  const id = useId();
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [state, dispatch, pending] = useActionState(async (previous: AdminFormState, form: FormData) => {
    const next = await action(previous, form);
    setConfirmed(false);
    if (next.success) setReason("");
    return next;
  }, {});

  // Enviado à mão para o React não apagar os campos quando há um erro.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => dispatch(form));
  };

  return (
    <form onSubmit={submit} noValidate>
      {state.message && (
        <p role={state.success ? "status" : "alert"} className={state.success ? "sucesso" : "erro"}>
          {state.message}
        </p>
      )}
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <div className="campo">
        <label htmlFor={`${id}-motivo`}>Motivo</label>
        <input
          id={`${id}-motivo`}
          name="reason"
          type="text"
          maxLength={200}
          required
          autoComplete="off"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="campo">
        <label className="aceite">
          <input
            type="checkbox"
            name="confirm"
            value="sim"
            required
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>{confirmLabel}</span>
        </label>
      </div>
      <button type="submit" disabled={pending}>
        {pending ? "Enviando…" : submitLabel}
      </button>
    </form>
  );
}

function Select<T extends string | number>({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: T;
  onChange: (value: string) => void;
  options: readonly (readonly [T, string])[];
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][];

export function MarketForm({ round, number, open }: { round: number; number: number; open: boolean }) {
  return (
    <AdminForm
      action={setMarket}
      hidden={{ round, status: open ? "closed" : "open" }}
      submitLabel={open ? "Fechar o mercado" : "Abrir o mercado"}
      confirmLabel={
        open
          ? `Confirmo: ninguém poderá mudar a escalação da rodada ${number} enquanto o mercado estiver fechado`
          : `Confirmo: os participantes poderão escalar para a rodada ${number}`
      }
    />
  );
}

export function CopyPricesForm({ round, number }: { round: number; number: number }) {
  return (
    <AdminForm
      action={copyPrices}
      hidden={{ round }}
      submitLabel="Copiar preços"
      confirmLabel={`Confirmo: a rodada ${number} terá os mesmos preços e clubes da rodada ${number - 1}`}
    />
  );
}

export function ScoreForm({ round, again }: { round: number; again: boolean }) {
  return (
    <AdminForm
      action={scoreRound}
      hidden={{ round }}
      submitLabel={again ? "Apurar de novo" : "Apurar a rodada"}
      confirmLabel={
        again
          ? "Confirmo: os rankings passam a usar a nova apuração; a anterior fica guardada"
          : "Confirmo: os pontos aparecem para todos os participantes"
      }
    >
      <p className="dica">O motivo da apuração fica visível para os participantes.</p>
    </AdminForm>
  );
}

export function KickoffForm({ match, current }: { match: number; current: string }) {
  const id = useId();
  return (
    <AdminForm
      action={setKickoff}
      hidden={{ match }}
      submitLabel="Mudar o horário"
      confirmLabel="Confirmo: o mercado da rodada fecha no horário do primeiro jogo"
    >
      <div className="campo">
        <label htmlFor={id}>Data e hora (Brasília)</label>
        <input key={current} id={id} name="kickoff" type="datetime-local" defaultValue={current} required />
      </div>
    </AdminForm>
  );
}

export function MatchStatusForm({ match, current }: { match: number; current: MatchStatus }) {
  const [status, setStatus] = useState<string>(current);
  return (
    <AdminForm
      action={setMatchStatus}
      hidden={{ match }}
      submitLabel="Mudar a situação"
      confirmLabel="Confirmo: jogo adiado ou cancelado vale zero para os atletas dele"
    >
      <Select
        label="Situação"
        name="status"
        value={status}
        onChange={setStatus}
        options={entries(MATCH_STATUS_LABELS)}
      />
    </AdminForm>
  );
}

const athleteOptions = (athletes: readonly MatchAthlete[]) =>
  athletes.map((a) => [a.id, `${a.club}: ${a.name} (${POSITION_LABELS[a.position]})`] as const);

export function MinutesForm({ match, athletes }: { match: number; athletes: readonly MatchAthlete[] }) {
  const id = useId();
  const [athlete, setAthlete] = useState(athletes[0].id);
  const current = athletes.find((a) => a.id === athlete) ?? athletes[0];
  return (
    <AdminForm
      action={setMinutes}
      hidden={{ match, revision: current.minutesRevision + 1 }}
      submitLabel="Salvar minutos"
      confirmLabel="Confirmo os minutos; o valor anterior continua no histórico"
    >
      <Select
        label="Atleta"
        name="athlete"
        value={athlete}
        onChange={(value) => setAthlete(Number(value))}
        options={athleteOptions(athletes)}
      />
      <div className="campo">
        <label htmlFor={id}>Minutos em campo</label>
        <input
          key={`${athlete}-${current.minutesRevision}`}
          id={id}
          name="minutes"
          type="number"
          min={0}
          max={130}
          defaultValue={current.minutes ?? ""}
          required
        />
        <p>Zero: não entrou em campo.</p>
      </div>
    </AdminForm>
  );
}

/** Cria um lance (revisão 1) ou corrige e anula um que já existe. */
export function EventForm({
  event,
  athletes,
}: {
  event: Partial<EventInput> & Pick<EventInput, "key" | "revision" | "match">;
  athletes: readonly MatchAthlete[];
}) {
  const id = useId();
  const [athlete, setAthlete] = useState(event.athlete ?? athletes[0].id);
  const types = lanceTypes(athletes.find((a) => a.id === athlete)?.position);
  const [wanted, setType] = useState<LanceType>(event.type ?? types[0]);
  // Ao trocar entre jogador e técnico, o tipo escolhido pode deixar de valer.
  const type = types.includes(wanted) ? wanted : types[0];
  const [status, setStatus] = useState<string>(event.status ?? "valid");
  const [cause, setCause] = useState<string>(event.cause ?? "direct");
  const [outcomes, setOutcomes] = useState<Record<string, string>>({
    match_result: "win",
    penalty_missed: "saved",
    ...(event.type && event.outcome ? { [event.type]: event.outcome } : {}),
  });
  const editing = event.revision > 1;

  return (
    <AdminForm
      action={saveEvent}
      hidden={{ event_key: event.key, revision: event.revision, match: event.match }}
      submitLabel={editing ? "Salvar correção" : "Lançar"}
      confirmLabel={
        editing
          ? "Confirmo a correção; a versão anterior continua no histórico"
          : "Confirmo: um lance lançado não pode ser apagado, só anulado"
      }
    >
      <Select
        label="Atleta"
        name="athlete"
        value={athlete}
        onChange={(value) => setAthlete(Number(value))}
        options={athleteOptions(athletes)}
      />
      <Select
        label="Lance"
        name="type"
        value={type}
        onChange={(value) => setType(value as LanceType)}
        options={types.map((t) => [t, RULE_LABELS[t]] as const)}
      />
      {type === "red_card" && (
        <Select label="Motivo do cartão" name="cause" value={cause} onChange={setCause} options={entries(CAUSE_LABELS)} />
      )}
      {(type === "match_result" || type === "penalty_missed") && (
        <Select
          label={type === "match_result" ? "Resultado" : "Como foi perdido"}
          name="outcome"
          value={outcomes[type]}
          onChange={(value) => setOutcomes({ ...outcomes, [type]: value })}
          options={type === "match_result" ? entries(OUTCOME_LABELS) : entries(MISS_LABELS)}
        />
      )}
      {type === "clean_sheet" && (
        <div className="campo">
          <label htmlFor={`${id}-minutos`}>Minutos em campo sem sofrer gol</label>
          <input
            id={`${id}-minutos`}
            name="minutes"
            type="number"
            min={1}
            max={130}
            defaultValue={event.minutes ?? 90}
            required
          />
        </div>
      )}
      {allowsQuantity(type) && (
        <div className="campo">
          <label htmlFor={`${id}-quantidade`}>Quantidade</label>
          <input
            id={`${id}-quantidade`}
            name="quantity"
            type="number"
            min={1}
            max={99}
            defaultValue={event.quantity ?? 1}
            required
          />
        </div>
      )}
      {editing ? (
        <Select
          label="Situação"
          name="status"
          value={status}
          onChange={setStatus}
          options={entries(EVENT_STATUS_LABELS)}
        />
      ) : (
        <input type="hidden" name="status" value="valid" />
      )}
    </AdminForm>
  );
}

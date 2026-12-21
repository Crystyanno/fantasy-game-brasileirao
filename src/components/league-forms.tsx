"use client";

import { useActionState } from "react";
import { createLeague, deleteLeague, joinLeague, leaveLeague } from "@/app/ligas/actions";
import type { LeagueFormState } from "@/lib/league-validation";

function Message({ state }: { state: LeagueFormState }) {
  if (!state.message) return null;
  return (
    <p role={state.success ? "status" : "alert"} className={state.success ? "sucesso" : "erro"}>
      {state.message}
    </p>
  );
}

export function CreateLeagueForm() {
  const [state, action, pending] = useActionState(createLeague, {});
  return (
    <form action={action} noValidate>
      <Message state={state} />
      <div className="campo">
        <label htmlFor="league-name">Nome da liga</label>
        <input
          id="league-name"
          name="name"
          type="text"
          required
          maxLength={40}
          autoComplete="off"
          defaultValue={state.values?.name}
          aria-invalid={state.message ? true : undefined}
        />
      </div>
      <button type="submit" disabled={pending}>
        {pending ? "Criando…" : "Criar liga"}
      </button>
    </form>
  );
}

export function JoinLeagueForm() {
  const [state, action, pending] = useActionState(joinLeague, {});
  return (
    <form action={action} noValidate>
      <Message state={state} />
      <div className="campo">
        <label htmlFor="invite-code">Código de convite</label>
        <input
          id="invite-code"
          name="code"
          type="text"
          required
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          defaultValue={state.values?.code}
          aria-invalid={state.message ? true : undefined}
          aria-describedby="invite-code-help"
        />
        <p id="invite-code-help">Peça o código a quem participa da liga.</p>
      </div>
      <button type="submit" disabled={pending}>
        {pending ? "Entrando…" : "Entrar na liga"}
      </button>
    </form>
  );
}

export function LeaveLeagueForm({ league }: { league: number }) {
  const [state, action, pending] = useActionState(leaveLeague, {});
  return (
    <form action={action}>
      <Message state={state} />
      <input type="hidden" name="league" value={league} />
      <button type="submit" className="secundario" disabled={pending}>
        {pending ? "Saindo…" : "Sair da liga"}
      </button>
    </form>
  );
}

export function DeleteLeagueForm({ league }: { league: number }) {
  const [state, action, pending] = useActionState(deleteLeague, {});
  return (
    <details>
      <summary>Apagar a liga</summary>
      <form action={action}>
        <Message state={state} />
        <input type="hidden" name="league" value={league} />
        <p>
          A liga some para todos os participantes. Os pontos de cada time continuam valendo no
          ranking geral. Não é possível desfazer.
        </p>
        <div className="campo">
          <label className="aceite">
            <input type="checkbox" name="confirm" value="sim" required />
            Entendi e quero apagar a liga
          </label>
        </div>
        <button type="submit" className="secundario" disabled={pending}>
          {pending ? "Apagando…" : "Apagar a liga"}
        </button>
      </form>
    </details>
  );
}

"use client";

import { useActionState } from "react";
import { saveTeamName } from "@/app/time/actions";

export function TeamNameForm({ current }: { current?: string }) {
  const [state, action, pending] = useActionState(saveTeamName, {});
  return (
    <form action={action} noValidate>
      {state.message && (
        <p role={state.success ? "status" : "alert"} className={state.success ? "sucesso" : "erro"}>
          {state.message}
        </p>
      )}
      <div className="campo">
        <label htmlFor="name">Nome do time</label>
        <input
          id="name"
          name="name"
          type="text"
          required
          maxLength={40}
          autoComplete="off"
          defaultValue={state.values?.name ?? current}
          aria-invalid={state.message && !state.success ? true : undefined}
        />
      </div>
      <button type="submit" disabled={pending}>
        {pending ? "Salvando…" : current ? "Renomear" : "Criar time"}
      </button>
    </form>
  );
}

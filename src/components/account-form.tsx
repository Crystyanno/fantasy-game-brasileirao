"use client";

import { useActionState, type ReactNode } from "react";
import type { FieldErrors, FormState } from "@/lib/account-validation";

interface Field {
  name: Exclude<keyof FieldErrors, "accept">;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete: string;
  hint?: string;
  defaultValue?: string;
}

interface Props {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  fields?: Field[];
  submitLabel: string;
  /** Documentos que o usuário precisa aceitar para enviar o formulário. */
  documentIds?: number[];
  acceptLabel?: ReactNode;
  /** Esconde os campos depois de um envio bem-sucedido. */
  hideOnSuccess?: boolean;
}

export function AccountForm({
  action,
  fields = [],
  submitLabel,
  documentIds,
  acceptLabel,
  hideOnSuccess,
}: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const message = (
    <p role={state.success ? "status" : "alert"} className={state.success ? "sucesso" : "erro"}>
      {state.message}
    </p>
  );
  if (state.success && hideOnSuccess) return message;

  const values: Record<string, string | undefined> = state.values ?? {};
  const errorProps = (name: keyof FieldErrors, hint?: string) => ({
    "aria-invalid": state.errors?.[name] ? true : undefined,
    "aria-describedby":
      [hint && `${name}-dica`, state.errors?.[name] && `${name}-erro`]
        .filter(Boolean)
        .join(" ") || undefined,
  });
  const error = (name: keyof FieldErrors) =>
    state.errors?.[name] && (
      <p id={`${name}-erro`} className="erro">
        {state.errors[name]}
      </p>
    );

  // noValidate: as mensagens vêm do servidor, em português e junto ao campo.
  return (
    <form action={formAction} noValidate>
      {state.message && message}
      {fields.map(({ name, label, type = "text", autoComplete, hint, defaultValue }) => (
        <div key={name} className="campo">
          <label htmlFor={name}>{label}</label>
          <input
            id={name}
            name={name}
            type={type}
            autoComplete={autoComplete}
            required
            defaultValue={values[name] ?? defaultValue}
            {...errorProps(name, hint)}
          />
          {hint && <p id={`${name}-dica`}>{hint}</p>}
          {error(name)}
        </div>
      ))}
      {documentIds && (
        <div className="campo">
          {documentIds.map((id) => (
            <input key={id} type="hidden" name="document_id" value={id} />
          ))}
          <label className="aceite">
            <input type="checkbox" name="accept" required {...errorProps("accept")} />
            <span>{acceptLabel}</span>
          </label>
          {error("accept")}
        </div>
      )}
      <button type="submit" disabled={pending}>
        {pending ? "Enviando…" : submitLabel}
      </button>
    </form>
  );
}

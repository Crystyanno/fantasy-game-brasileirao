"use client";

import Image from "next/image";
import { useActionState } from "react";
import { confirmCode, startEnrollment } from "@/app/seguranca/actions";

export function EnrollForm() {
  const [state, action, pending] = useActionState(startEnrollment, {});
  const { enrollment, message } = state;
  if (enrollment) {
    return (
      <ol className="passos">
        <li>
          Abra o aplicativo autenticador e leia este código:
          <Image
            className="qr"
            src={enrollment.qrCode}
            alt="Código QR para cadastrar no aplicativo autenticador"
            width={220}
            height={220}
            unoptimized
          />
          <details>
            <summary>Não consigo ler o código</summary>
            <p>No aplicativo, escolha digitar a chave e informe:</p>
            <code className="codigo chave">{enrollment.secret}</code>
          </details>
          <p className="dica">Não compartilhe nem fotografe este código: ele dá acesso à sua conta.</p>
        </li>
        <li>
          Digite o número que o aplicativo mostrar:
          <CodeForm factorId={enrollment.factorId} />
        </li>
      </ol>
    );
  }
  return (
    <form action={action}>
      {message && (
        <p role="alert" className="erro">
          {message}
        </p>
      )}
      <button type="submit" disabled={pending}>
        {pending ? "Preparando…" : "Cadastrar autenticador"}
      </button>
    </form>
  );
}

export function CodeForm({ factorId }: { factorId?: string }) {
  const [state, action, pending] = useActionState(confirmCode, {});
  return (
    <form action={action} noValidate>
      {factorId && <input type="hidden" name="factor" value={factorId} />}
      <div className="campo">
        <label htmlFor="totp-code">Código de 6 números</label>
        <input
          id="totp-code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          required
          aria-invalid={state.message ? true : undefined}
          aria-describedby={state.message ? "totp-erro" : undefined}
        />
        {state.message && (
          <p id="totp-erro" role="alert" className="erro">
            {state.message}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending}>
        {pending ? "Conferindo…" : "Confirmar código"}
      </button>
    </form>
  );
}

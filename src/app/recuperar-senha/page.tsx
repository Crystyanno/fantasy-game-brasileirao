import type { Metadata } from "next";
import Link from "next/link";
import { requestPasswordReset } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function Page() {
  return (
    <AccountPage title="Recuperar senha">
      <AccountForm
        action={requestPasswordReset}
        submitLabel="Enviar link"
        hideOnSuccess
        fields={[
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
        ]}
      />
      <p>
        <Link href="/entrar">Voltar</Link>
      </p>
    </AccountPage>
  );
}

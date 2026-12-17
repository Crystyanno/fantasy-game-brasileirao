import type { Metadata } from "next";
import Link from "next/link";
import { updatePassword } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";
import { requireUser } from "@/lib/account";

export const metadata: Metadata = { title: "Nova senha" };

export default function Page() {
  return (
    <AccountPage title="Nova senha">
      <NewPasswordForm />
    </AccountPage>
  );
}

async function NewPasswordForm() {
  await requireUser();
  return (
    <>
      <AccountForm
        action={updatePassword}
        submitLabel="Salvar senha"
        hideOnSuccess
        fields={[
          { name: "password", label: "Nova senha", type: "password", autoComplete: "new-password", hint: "Pelo menos 8 caracteres." },
          { name: "confirmation", label: "Repita a senha", type: "password", autoComplete: "new-password" },
        ]}
      />
      <p>
        <Link href="/perfil">Ir para o perfil</Link>
      </p>
    </>
  );
}

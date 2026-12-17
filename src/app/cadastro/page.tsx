import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage, LegalLinks } from "@/components/account-page";
import { getPublicDocuments } from "@/lib/account";

export const metadata: Metadata = { title: "Criar conta" };

export default function Page() {
  return (
    <AccountPage title="Criar conta">
      <SignUpForm />
      <p>
        Já tem conta? <Link href="/entrar">Entrar</Link>
      </p>
    </AccountPage>
  );
}

async function SignUpForm() {
  const documents = await getPublicDocuments();
  return (
    <AccountForm
      action={signUp}
      submitLabel="Criar conta"
      hideOnSuccess
      documentIds={documents.map(({ id }) => id)}
      acceptLabel={<LegalLinks />}
      fields={[
        { name: "display_name", label: "Nome ou apelido", autoComplete: "nickname" },
        { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
        { name: "password", label: "Senha", type: "password", autoComplete: "new-password", hint: "Pelo menos 8 caracteres." },
        { name: "confirmation", label: "Repita a senha", type: "password", autoComplete: "new-password" },
      ]}
    />
  );
}

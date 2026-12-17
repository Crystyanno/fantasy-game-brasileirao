import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { acceptDocuments, signOut } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage, LegalLinks } from "@/components/account-page";
import { getPendingDocuments } from "@/lib/account";

export const metadata: Metadata = { title: "Termos e privacidade" };

export default function Page() {
  return (
    <AccountPage title="Termos e privacidade">
      <Acceptance />
    </AccountPage>
  );
}

async function Acceptance() {
  const pending = await getPendingDocuments();
  if (pending.length === 0) redirect("/perfil");
  return (
    <>
      <p>Para continuar, leia e aceite os documentos em vigor.</p>
      <AccountForm
        action={acceptDocuments}
        submitLabel="Continuar"
        documentIds={pending.map(({ id }) => id)}
        acceptLabel={<LegalLinks />}
      />
      <form action={signOut}>
        <button type="submit" className="secundario">
          Sair
        </button>
      </form>
    </>
  );
}

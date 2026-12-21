import type { Metadata } from "next";
import Link from "next/link";
import { signOut, updateProfile } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";
import { requireAccount } from "@/lib/account";

export const metadata: Metadata = { title: "Perfil" };

export default function Page() {
  return (
    <AccountPage title="Perfil">
      <Profile />
    </AccountPage>
  );
}

async function Profile() {
  const { email, profile } = await requireAccount();
  return (
    <>
      <p>E-mail: {email}</p>
      <AccountForm
        action={updateProfile}
        submitLabel="Salvar"
        fields={[
          {
            name: "display_name",
            label: "Nome ou apelido",
            autoComplete: "nickname",
            defaultValue: profile.display_name,
          },
        ]}
      />
      <p>
        <Link href="/time">Meu time</Link> · <Link href="/pontos">Pontos</Link> ·{" "}
        <Link href="/ranking">Ranking</Link> · <Link href="/ligas">Ligas</Link>
      </p>
      <p>
        <Link href="/nova-senha">Trocar senha</Link>
      </p>
      <form action={signOut}>
        <button type="submit" className="secundario">
          Sair
        </button>
      </form>
    </>
  );
}

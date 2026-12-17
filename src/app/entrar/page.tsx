import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/app/actions";
import { AccountForm } from "@/components/account-form";
import { AccountPage } from "@/components/account-page";

export const metadata: Metadata = { title: "Entrar" };

export default function Page({ searchParams }: PageProps<"/entrar">) {
  return (
    <AccountPage title="Entrar">
      <Notice searchParams={searchParams} />
      <AccountForm
        action={signIn}
        submitLabel="Entrar"
        fields={[
          { name: "email", label: "E-mail", type: "email", autoComplete: "email" },
          { name: "password", label: "Senha", type: "password", autoComplete: "current-password" },
        ]}
      />
      <p>
        <Link href="/recuperar-senha">Esqueci minha senha</Link>
      </p>
      <p>
        Ainda não tem conta? <Link href="/cadastro">Criar conta</Link>
      </p>
    </AccountPage>
  );
}

async function Notice({
  searchParams,
}: Pick<PageProps<"/entrar">, "searchParams">) {
  if ((await searchParams).aviso !== "link") return null;
  return (
    <p role="alert" className="erro">
      Não foi possível usar o link. Se você estava confirmando o e-mail, tente
      entrar. Se estava trocando a senha, peça um novo link e abra-o no mesmo
      navegador.
    </p>
  );
}

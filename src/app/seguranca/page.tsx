import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { CodeForm, EnrollForm } from "@/components/factor-forms";
import { requireAccount } from "@/lib/account";

export const metadata: Metadata = { title: "Autenticador" };

export default function Page() {
  return (
    <AccountPage title="Autenticador">
      <Factor />
    </AccountPage>
  );
}

async function Factor() {
  const { supabase, hasSecondFactor } = await requireAccount();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  const enrolled = data.totp.length > 0;

  return (
    <>
      {enrolled && hasSecondFactor && (
        <p className="sucesso">Autenticador ativo e código confirmado neste acesso.</p>
      )}
      {enrolled && !hasSecondFactor && (
        <>
          <p>
            Sua conta tem um autenticador. Digite o código atual do aplicativo para liberar as
            áreas protegidas neste acesso.
          </p>
          <CodeForm />
        </>
      )}
      {!enrolled && (
        <>
          <p>
            Um aplicativo autenticador gera um código novo a cada 30 segundos no seu celular. Ele é
            obrigatório para administrar o jogo: assim, só a senha não basta.
          </p>
          <EnrollForm />
        </>
      )}
      {enrolled && (
        <p className="dica">
          Trocou de celular? Por segurança, a remoção do autenticador não é feita aqui: peça a quem
          administra o projeto no Supabase.
        </p>
      )}
      <p>
        <Link href="/perfil">Perfil</Link>
      </p>
    </>
  );
}

import type { Metadata } from "next";

export const metadata: Metadata = { title: "Política de privacidade" };

// Versão "rascunho-1" em supabase/migrations.
export default function Page() {
  return (
    <main>
      <h1>Política de privacidade</h1>
      <p>
        <strong>Rascunho sem valor jurídico.</strong> O texto definitivo será
        publicado depois da revisão de um advogado e antes da abertura a
        usuários.
      </p>
      <ul>
        <li>Guardamos nome ou apelido, e-mail, senha protegida e aceites.</li>
        <li>Usamos cookies somente para manter você conectado.</li>
        <li>Seu perfil não é visível para outros usuários.</li>
      </ul>
    </main>
  );
}

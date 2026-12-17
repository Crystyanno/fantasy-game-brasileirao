import type { Metadata } from "next";

export const metadata: Metadata = { title: "Termos de uso" };

// Versão "rascunho-1" em supabase/migrations.
export default function Page() {
  return (
    <main>
      <h1>Termos de uso</h1>
      <p>
        <strong>Rascunho sem valor jurídico.</strong> O texto definitivo será
        publicado depois da revisão de um advogado e antes da abertura a
        usuários.
      </p>
      <ul>
        <li>O jogo está em desenvolvimento e usa dados fictícios.</li>
        <li>Moedas virtuais não têm valor real e não podem ser trocadas.</li>
        <li>Não há apostas, prêmios nem pagamentos.</li>
      </ul>
    </main>
  );
}

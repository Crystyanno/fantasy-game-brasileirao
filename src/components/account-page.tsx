import { Suspense, type ReactNode } from "react";
import { getSupabaseEnv } from "@/lib/supabase/env";

/** Moldura das páginas de conta: título imediato e conteúdo sob demanda. */
export function AccountPage({
  title,
  children,
  wide,
}: {
  title: string;
  children: ReactNode;
  /** Para telas com tabelas, como a do time. */
  wide?: boolean;
}) {
  return (
    <main className={wide ? "largo" : undefined}>
      <h1>{title}</h1>
      {getSupabaseEnv() ? (
        <Suspense fallback={<p>Carregando…</p>}>{children}</Suspense>
      ) : (
        <p>As contas ainda não estão configuradas neste ambiente.</p>
      )}
    </main>
  );
}

export function LegalLinks() {
  return (
    <>
      Li e aceito os{" "}
      <a href="/termos" target="_blank">
        termos de uso
      </a>{" "}
      e a{" "}
      <a href="/privacidade" target="_blank">
        política de privacidade
      </a>
      .
    </>
  );
}

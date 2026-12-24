"use client";

/** Falha inesperada numa página ou num envio, inclusive por falta de internet. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main>
      <h1>Algo deu errado</h1>
      <p>Verifique a sua internet e tente de novo. Se você estava salvando, confira se foi salvo.</p>
      <button type="button" onClick={() => retry()}>
        Tentar de novo
      </button>
    </main>
  );
}

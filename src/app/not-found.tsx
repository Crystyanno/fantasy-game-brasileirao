import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <main>
      <h1>Página não encontrada</h1>
      <p>O endereço não existe ou você não tem acesso a ele.</p>
      <p>
        <Link href="/">Ir para o início</Link>
      </p>
    </main>
  );
}

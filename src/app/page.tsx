import Link from "next/link";
import { site } from "@/config/site";

export default function Home() {
  return (
    <main>
      <h1>{site.name}</h1>
      <p>{site.description}</p>
      <p>As funcionalidades do jogo ainda não estão disponíveis.</p>
      <p>
        <Link href="/entrar">Entrar</Link> ou{" "}
        <Link href="/cadastro">criar conta</Link>
      </p>
    </main>
  );
}

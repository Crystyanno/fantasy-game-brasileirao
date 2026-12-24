import Link from "next/link";
import { site } from "@/config/site";

export default function Home() {
  return (
    <main>
      <header className="capa">
        <h1>{site.name}</h1>
        <p className="chamada">
          Monte seu time de futebol, some pontos com os lances de cada jogo e dispute com seus amigos.
        </p>
        <p className="botoes">
          {/* Quem já entrou vai direto ao time; os demais são levados ao login. */}
          <Link className="botao" href="/time" prefetch={false}>
            Entrar
          </Link>
          <Link className="botao secundario" href="/cadastro">
            Criar conta
          </Link>
        </p>
      </header>
      <p className="aviso">
        <strong>Versão de teste, com dados fictícios.</strong> Clubes, atletas, jogos e lances são
        inventados.
      </p>

      <h2>Como funciona</h2>
      <ol className="passos">
        <li>
          <h3>Monte o time</h3>
          <p>
            Você tem 100 moedas virtuais para escolher 11 jogadores e um técnico. O capitão vale 1,5
            vez os pontos, para mais ou para menos.
          </p>
        </li>
        <li>
          <h3>Salve antes do primeiro jogo</h3>
          <p>O mercado fecha quando a rodada começa. Depois disso, a escalação não muda mais.</p>
        </li>
        <li>
          <h3>Acompanhe os pontos</h3>
          <p>
            Gols, assistências, desarmes e defesas somam; cartões e gols contra tiram. Você vê de
            onde veio cada ponto e a sua posição no ranking e nas ligas de amigos.
          </p>
        </li>
      </ol>

      <p className="dica">
        O jogo não tem apostas nem prêmios, e as moedas não valem dinheiro.{" "}
        <Link href="/termos">Termos de uso</Link> ·{" "}
        <Link href="/privacidade">Política de privacidade</Link>
      </p>
    </main>
  );
}

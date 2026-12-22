import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { AdminNav } from "@/components/admin-nav";
import { getAdminRounds, requireAdmin, type AdminRound } from "@/lib/admin";
import { formatDeadline } from "@/lib/market";

export const metadata: Metadata = { title: "Administração" };

export default function Page() {
  return (
    <AccountPage title="Administração" wide>
      <Rounds />
    </AccountPage>
  );
}

function situation(round: AdminRound) {
  if (round.runs.length > 0) return round.final ? "Definitiva" : "Apurada, aceita correções";
  if (round.closed) return round.pendingMatches > 0 ? "Jogos em aberto" : "Pronta para apurar";
  return round.marketOpen ? "Mercado aberto" : "Mercado fechado";
}

async function Rounds() {
  const { supabase } = await requireAdmin();
  const rounds = await getAdminRounds(supabase);
  return (
    <>
      <AdminNav />
      {rounds.length === 0 ? (
        <p>Ainda não há rodadas cadastradas.</p>
      ) : (
        <div className="tabela">
          <table>
            <caption className="visualmente-oculto">Rodadas da temporada</caption>
            <thead>
              <tr>
                <th scope="col">Rodada</th>
                <th scope="col">Situação</th>
                <th scope="col">Primeiro jogo</th>
                <th scope="col">Correções até</th>
                <th scope="col" className="numero">
                  Jogos
                </th>
              </tr>
            </thead>
            <tbody>
              {rounds.map((round) => (
                <tr key={round.id}>
                  <th scope="row">
                    <Link href={`/admin/rodada?rodada=${round.number}`}>Rodada {round.number}</Link>
                  </th>
                  <td>{situation(round)}</td>
                  <td>{round.closesAt ? formatDeadline(round.closesAt) : "Sem horário"}</td>
                  <td>{round.correctionsUntil ? formatDeadline(round.correctionsUntil) : "Sem prazo"}</td>
                  <td className="numero">{round.matches}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="dica">Horários de Brasília.</p>
    </>
  );
}

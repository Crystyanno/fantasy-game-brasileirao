import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { AdminNav } from "@/components/admin-nav";
import { getLogPage, requireAdmin } from "@/lib/admin";
import { ACTION_LABELS, describeChange } from "@/lib/admin-validation";
import { formatDeadline } from "@/lib/market";
import { readNumberParam } from "@/lib/params";

export const metadata: Metadata = { title: "Registro de ações" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const PAGE_SIZE = 50;

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AccountPage title="Registro de ações" wide>
      <Log searchParams={searchParams} />
    </AccountPage>
  );
}

async function Log({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAdmin();
  const params = await searchParams;
  const { entries, names } = await getLogPage(supabase, readNumberParam(params.antes));
  const options = {
    formatDate: formatDeadline,
    athleteName: (id: number) => names.get(id) ?? "outro atleta",
  };
  return (
    <>
      <AdminNav />
      <p>
        Tudo o que foi feito nestas telas, com quem fez e o motivo. Nada aqui pode ser alterado nem
        apagado. Mudanças feitas direto no banco de dados não aparecem.
      </p>
      {entries.length === 0 ? (
        <p>Nenhuma ação registrada.</p>
      ) : (
        <div className="tabela">
          <table>
            <caption className="visualmente-oculto">Ações, da mais nova à mais antiga</caption>
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Quem</th>
                <th scope="col">O quê</th>
                <th scope="col">Mudança</th>
                <th scope="col">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <th scope="row">{formatDeadline(entry.created_at)}</th>
                  <td>{entry.actor_name}</td>
                  <td>
                    {ACTION_LABELS[entry.action]}
                    {entry.round_number !== null && `, rodada ${entry.round_number}`}
                    {entry.home_club && `, ${entry.home_club} x ${entry.away_club}`}
                    {entry.athlete_name && `, ${entry.athlete_name}`}
                  </td>
                  <td>{describeChange(entry.action, entry.before, entry.after, options)}</td>
                  <td>{entry.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {entries.length === PAGE_SIZE && (
        <p>
          <Link href={`/admin/registro?antes=${entries.at(-1)!.id}`}>Ações mais antigas</Link>
        </p>
      )}
    </>
  );
}

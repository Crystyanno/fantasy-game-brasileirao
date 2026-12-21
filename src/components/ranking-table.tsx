import { formatPoints } from "@/domain/scoring/labels";

export interface RankingEntry {
  place: number;
  team_name: string;
  points: number;
  is_me: boolean;
  best_round?: number | null;
}

/** Tabela de classificação: posição, time e pontos. O próprio time fica destacado. */
export function RankingTable({ caption, rows }: { caption: string; rows: RankingEntry[] }) {
  if (rows.length === 0) return <p>Ninguém pontuou ainda.</p>;
  const showBest = rows.some((row) => row.best_round !== undefined);
  return (
    <div className="tabela">
      <table>
        <caption className="visualmente-oculto">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="numero">
              Posição
            </th>
            <th scope="col">Time</th>
            <th scope="col" className="numero">
              Pontos
            </th>
            {showBest && (
              <th scope="col" className="numero">
                Melhor rodada
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className={row.is_me ? "meu-time" : undefined}>
              <td className="numero">{row.place}º</td>
              <th scope="row">
                {row.team_name}
                {row.is_me && <span className="visualmente-oculto"> (seu time)</span>}
              </th>
              <td className="numero">{formatPoints(Number(row.points))}</td>
              {showBest && (
                <td className="numero">
                  {row.best_round == null ? "—" : formatPoints(row.best_round)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

import { formatPoints } from "@/domain/scoring/labels";
import type { RankingEntry } from "@/components/ranking-table";

/** Posição do próprio time em cada ranking. Some se ele não está em nenhum. */
export function MyPlace({ rankings }: { rankings: { label: string; rows: RankingEntry[] }[] }) {
  const mine = rankings.flatMap(({ label, rows }) => {
    const row = rows.find((entry) => entry.is_me);
    return row ? [{ label, row, teams: rows.length }] : [];
  });
  if (mine.length === 0) return null;
  return (
    <section className="destaque" aria-label="Sua posição">
      <p>
        <strong>{mine[0].row.team_name}</strong>
      </p>
      <dl>
        {mine.map(({ label, row, teams }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <span className="destaque-numero">{row.place}º</span> de {teams}{" "}
              {teams === 1 ? "time" : "times"}
              <br />
              {formatPoints(Number(row.points))} pontos
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

import { POSITION_LABELS } from "@/domain/lineup/rules";
import { NOTE_LABELS, REASON_LABELS, RULE_LABELS, formatPoints } from "@/domain/scoring/labels";
import type { PointSlot, RoundPoints } from "@/lib/scores";

/** Pontos do time numa rodada: total, quem pontuou e quem ficou de fora. */
export function TeamPoints({ roundNumber, points }: { roundNumber: number; points: RoundPoints }) {
  const { total, captainBonus, captainPlayed, slots } = points;
  // Do maior para o menor; empates seguem a ordem do campo.
  const played = slots.filter(({ reason }) => counts(reason)).sort((a, b) => b.points - a.points);
  const out = slots.filter(({ reason }) => !counts(reason));
  const captain = slots.find((slot) => slot.isCaptain);

  return (
    <>
      <section className="destaque" aria-label={`Total da rodada ${roundNumber}`}>
        <p className="destaque-numero">
          {formatPoints(total)} <span>pontos</span>
        </p>
        <p>
          {captainPlayed
            ? `Atletas: ${formatPoints(total - captainBonus)} · Bônus do capitão${
                captain ? `, ${captain.name}` : ""
              }: ${formatPoints(captainBonus)}`
            : "O capitão não jogou, então não houve bônus."}
        </p>
      </section>

      <h2>Quem jogou ({played.length})</h2>
      {played.length > 0 ? (
        <ul className="atletas">
          {played.map((slot) => (
            <li key={slot.athleteId}>
              {slot.lines.length > 0 ? (
                <details>
                  <summary>
                    <Athlete slot={slot} />
                  </summary>
                  <ul className="lances">
                    {slot.lines.map((line, index) => (
                      <li key={index}>
                        <span>
                          {RULE_LABELS[line.rule]}
                          {line.quantity > 1 && ` (${line.quantity}x)`}
                          {line.note && ` — ${NOTE_LABELS[line.note]}`}
                        </span>
                        <span className="numero">{formatPoints(line.points)}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : (
                <Athlete slot={slot} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Ninguém da sua escalação entrou em campo.</p>
      )}
      {played.some((slot) => slot.lines.length > 0) && (
        <p className="dica">Toque num atleta para ver de onde veio cada ponto.</p>
      )}

      {out.length > 0 && (
        <>
          <h2>Quem não jogou ({out.length})</h2>
          <ul className="atletas fora">
            {out.map((slot) => (
              <li key={slot.athleteId}>
                <Athlete slot={slot} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function counts(reason: PointSlot["reason"]) {
  return reason === "played" || reason === "replaced_by_reserve";
}

function Athlete({ slot }: { slot: PointSlot }) {
  return (
    <span className="atleta">
      <span>
        <strong>{slot.name}</strong>
        {slot.isCaptain && " (capitão)"}
        <br />
        <span className="dica">
          {POSITION_LABELS[slot.position]} · {REASON_LABELS[slot.reason]}
          {slot.reserve && `: ${slot.reserve.name}`}
        </span>
      </span>
      <span className="numero">{formatPoints(slot.points)}</span>
    </span>
  );
}

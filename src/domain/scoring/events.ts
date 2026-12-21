import type { MatchEvent } from "./types.ts";

function assertValidEvent(event: MatchEvent): void {
  const isSingle =
    event.type === "yellow_card" ||
    event.type === "red_card" ||
    event.type === "match_result";
  if (!Number.isInteger(event.revision) || event.revision < 1) {
    throw new Error(`Evento ${event.id}: revisão inválida`);
  }
  if (
    !Number.isInteger(event.quantity) ||
    event.quantity < 1 ||
    (isSingle && event.quantity !== 1)
  ) {
    throw new Error(`Evento ${event.id}: quantidade inválida`);
  }
  if (
    event.type === "clean_sheet" &&
    event.minutes !== undefined &&
    (!Number.isInteger(event.minutes) || event.minutes < 1 || event.minutes > 130)
  ) {
    throw new Error(`Evento ${event.id}: minutos inválidos`);
  }
}

/** Comparação simples, que não depende do idioma do computador. */
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function sameContent(a: MatchEvent, b: MatchEvent): boolean {
  const canonical = (event: MatchEvent) =>
    JSON.stringify(Object.entries(event).sort(([x], [y]) => (x < y ? -1 : 1)));
  return canonical(a) === canonical(b);
}

/**
 * Reduz o histórico à última revisão válida de cada fato. Repetições idênticas
 * são ignoradas, e a ordem de chegada não influencia o resultado. Duas versões
 * diferentes da mesma revisão indicam erro da fonte e interrompem o cálculo.
 */
export function resolveEvents(history: readonly MatchEvent[]): MatchEvent[] {
  const byId = new Map<string, Map<number, MatchEvent>>();
  for (const event of history) {
    assertValidEvent(event);
    const revisions = byId.get(event.id) ?? new Map<number, MatchEvent>();
    byId.set(event.id, revisions);

    const known = revisions.get(event.revision);
    if (known && !sameContent(known, event)) {
      throw new Error(
        `Evento ${event.id}: conteúdos diferentes na revisão ${event.revision}`,
      );
    }
    revisions.set(event.revision, event);
  }

  return [...byId.values()]
    .map((revisions) => revisions.get(Math.max(...revisions.keys()))!)
    .filter((event) => event.status === "valid")
    .sort(
      (a, b) => compare(a.matchId, b.matchId) || compare(a.id, b.id),
    );
}

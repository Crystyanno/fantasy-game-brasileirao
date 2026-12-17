import { EVENT_TYPES, POSITIONS, type Ruleset } from "./types.ts";

/**
 * Pontos com no máximo uma casa decimal e multiplicador em passos de 10%
 * garantem contas exatas em centésimos, sem arredondamento.
 */
const STEP = 10;

export function assertValidRuleset(ruleset: Ruleset): void {
  const fail = (message: string): never => {
    throw new Error(`Regulamento ${ruleset.id}: ${message}`);
  };

  if (!Number.isInteger(ruleset.version) || ruleset.version < 1) {
    fail("a versão deve ser um inteiro positivo");
  }
  if (ruleset.captainPercent < 100 || ruleset.captainPercent % STEP !== 0) {
    fail("o multiplicador do capitão deve ser 100% ou mais, em passos de 10%");
  }
  for (const type of EVENT_TYPES) {
    for (const position of POSITIONS) {
      const value = ruleset.points[type]?.[position];
      // Números fracionários, NaN e valores ausentes também caem aqui.
      if (value === undefined || value % STEP !== 0) {
        fail(`valor ausente ou inválido para ${type}/${position}`);
      }
    }
  }
}

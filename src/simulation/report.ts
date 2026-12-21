import type { EventType, Position } from "../domain/scoring/types.ts";
import { POSITIONS } from "../domain/scoring/types.ts";
import {
  compareCaptains,
  compareOverlaps,
  formationMeans,
  summarizeCoach,
  summarizePositions,
  type ByPosition,
  type TableKey,
} from "./experiments.ts";
import { TABLES } from "./rulesets.ts";
import { generateSeason, PROFILES } from "./synthetic.ts";

const POSITION_LABEL: Record<Position, string> = {
  goalkeeper: "Goleiro",
  defender: "Defensor",
  midfielder: "Meia",
  forward: "Atacante",
};

const RULE_LABEL: Record<EventType, string> = {
  goal: "Gol",
  assist: "Assistência",
  tackle: "Desarme",
  shot_saved: "Finalização defendida",
  shot_off_target: "Finalização para fora",
  save: "Defesa do goleiro",
  penalty_saved: "Pênalti defendido",
  goal_conceded: "Gol sofrido",
  clean_sheet: "Jogo sem sofrer gol",
  yellow_card: "Cartão amarelo",
  red_card: "Cartão vermelho",
  own_goal: "Gol contra",
  penalty_missed: "Pênalti perdido",
};

const decimal = (value: number, digits: number) => {
  const text = value.toFixed(digits);
  return (Number(text) === 0 ? text.replace("-", "") : text).replace(".", ",");
};
const points = (hundredths: number) => decimal(hundredths / 100, 2);
const percent = (share: number) => `${decimal(share * 100, 1)}%`;

function table(header: string[], rows: string[][]): string {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [
    line(header),
    line(header.map((_, i) => (i === 0 ? "---" : "---:"))),
    ...rows.map(line),
  ].join("\n");
}

const positionHeader = POSITIONS.map((p) => POSITION_LABEL[p]);
const gap = (means: ByPosition) =>
  Math.max(...Object.values(means)) - Math.min(...Object.values(means));

export function buildReport(
  seasonsPerProfile = 10,
  teamsPerSeason = 200,
): string {
  const seeds = Array.from({ length: seasonsPerProfile }, (_, i) => i + 1);
  const profiles = Object.values(PROFILES).map((profile) => ({
    profile,
    seasons: seeds.map((seed) => generateSeason(seed, profile)),
  }));
  const reference = profiles[0].seasons;

  const tableKeys = Object.keys(TABLES) as TableKey[];
  const means = profiles.map(({ profile, seasons }) => ({
    profile,
    tables: tableKeys.map((key) => {
      const summary = summarizePositions(seasons, TABLES[key].ruleset);
      const byPosition = Object.fromEntries(
        POSITIONS.map((p) => [p, summary[p].mean]),
      ) as ByPosition;
      return { key, summary, means: byPosition };
    }),
  }));
  const original = means[0].tables[0];
  const rules = (Object.keys(RULE_LABEL) as EventType[]).filter((rule) =>
    POSITIONS.some((p) => original.summary[p].byRule[rule]),
  );
  const formations = means[0].tables.map(({ means: m }) => formationMeans(m));
  const decided = means[0].tables.find(({ key }) => key === "D")!;
  const coach = summarizeCoach(reference);

  return `# Relatório do simulador de pontuação

> **Dados sintéticos.** Clubes, atletas e partidas são fictícios, e as frequências são estimativas próprias, não estatísticas reais. As seções 1 a 6 comparam as propostas analisadas antes da decisão de 20/12/2026. A seção 7 usa o regulamento decidido, que será recalibrado com dados licenciados.

Arquivo gerado por \`npm run simulate\`. Não edite à mão.

Cada cenário usa ${seasonsPerProfile} temporadas de 38 rodadas e 380 partidas. Todos os valores são em pontos por atleta e por partida, salvo indicação.

## 1. Proposta original por posição

${table(
  ["Posição", "Média", "Mediana", "Acima disto em 10% dos jogos", "Jogos negativos"],
  POSITIONS.map((p) => {
    const s = original.summary[p];
    return [POSITION_LABEL[p], points(s.mean), points(s.median), points(s.p90), percent(s.negativeShare)];
  }),
)}

## 2. De onde vêm os pontos

Média de pontos que cada regra gera por partida na proposta original.

${table(
  ["Regra", ...positionHeader],
  rules.map((rule) => [
    RULE_LABEL[rule],
    ...POSITIONS.map((p) => points(original.summary[p].byRule[rule] ?? 0)),
  ]),
)}

## 3. Comparação entre tabelas

${tableKeys.map((key) => `- **${key}:** ${TABLES[key].label}`).join("\n")}

A diferença é a distância entre a posição com maior média e a com menor média.

${table(
  ["Tabela", ...positionHeader, "Diferença"],
  means[0].tables.map(({ key, means: m }) => [
    key,
    ...POSITIONS.map((p) => points(m[p])),
    points(gap(m)),
  ]),
)}

### O resultado depende das frequências estimadas?

As mesmas tabelas em jogos com mais ou menos finalizações, gols e desarmes.

${table(
  ["Perfil e tabela", ...positionHeader, "Diferença"],
  means.slice(1).flatMap(({ profile, tables }) =>
    tables.map(({ key, means: m }) => [
      `${profile.name}, ${key}`,
      ...POSITIONS.map((p) => points(m[p])),
      points(gap(m)),
    ]),
  ),
)}

## 4. Formações

Pontuação média de um time inteiro sorteado ao acaso, sem bônus de capitão.

${table(
  ["Formação", ...tableKeys.map((key) => `Tabela ${key}`)],
  Object.keys(formations[0]).map((name) => [
    name,
    ...formations.map((f) => points(f[name as keyof typeof f])),
  ]),
)}

## 5. Capitão

${teamsPerSeason} times sorteados por temporada, com a proposta original. O capitão é o titular com a maior média até a rodada anterior. Pontos negativos do capitão também são multiplicados.

${table(
  ["Bônus", "Média do time", "Variação típica", "Parte vinda do bônus", "Confrontos com resultado alterado"],
  compareCaptains(reference, [100, 150, 200], teamsPerSeason).map((r) => [
    r.percent === 100 ? "Sem bônus" : `${decimal(r.percent / 100, 1)}x`,
    points(r.teamMean),
    points(r.teamDeviation),
    percent(r.bonusShare),
    percent(r.changedWinnerShare),
  ]),
)}

A variação típica é o desvio padrão. O último valor compara pares de times na mesma rodada, incluindo empates criados ou desfeitos.

## 6. Casos duvidosos

${table(
  ["Caso", "Opção 1", "Pontos", "Opção 2", "Pontos", "Casos por temporada"],
  compareOverlaps(reference).map((r) => [
    r.name,
    r.first.label,
    points(r.first.points),
    r.second.label,
    points(r.second.points),
    decimal(r.perSeason, 1),
  ]),
)}

As seções 1 a 5 usam sempre a opção 1.

## 7. Técnico no regulamento decidido

O técnico pontua pelo resultado do clube: vitória +6, empate +2, derrota -1. Os jogadores usam a tabela D, que foi a escolhida.

${table(
  ["Posição", "Média", "Mediana", "Acima disto em 10% dos jogos", "Jogos negativos"],
  [
    ...POSITIONS.map((p) => {
      const s = decided.summary[p];
      return [POSITION_LABEL[p], points(s.mean), points(s.median), points(s.p90), percent(s.negativeShare)];
    }),
    ["Técnico", points(coach.mean), points(coach.median), points(coach.p90), percent(coach.negativeShare)],
  ],
)}

Nos jogos simulados, os clubes venceram ${percent(coach.outcomes.win)}, empataram ${percent(coach.outcomes.draw)} e perderam ${percent(coach.outcomes.loss)} das partidas.

## Limites

- As frequências precisam ser recalibradas com dados licenciados antes de aprovar a pontuação.
- Cada clube usa sempre os mesmos 11 atletas, todos da mesma posição com a mesma habilidade.
- Como não há craques, o simulador tende a subestimar o peso de um bom capitão.
- Não há substituições, vantagem de mandante nem preços. O mercado pode compensar parte das diferenças entre posições.
- O gol de goleiro vale +10, como o de defensor, mas esse lance não ocorre na simulação.
- Não há vantagem de mandante, então vitórias e derrotas aparecem na mesma proporção.
`;
}

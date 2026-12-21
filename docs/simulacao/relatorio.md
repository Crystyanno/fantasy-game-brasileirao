# Relatório do simulador de pontuação

> **Dados sintéticos.** Clubes, atletas e partidas são fictícios, e as frequências são estimativas próprias, não estatísticas reais. As seções 1 a 6 comparam as propostas analisadas antes da decisão de 20/12/2026. A seção 7 usa o regulamento decidido, que será recalibrado com dados licenciados.

Arquivo gerado por `npm run simulate`. Não edite à mão.

Cada cenário usa 10 temporadas de 38 rodadas e 380 partidas. Todos os valores são em pontos por atleta e por partida, salvo indicação.

## 1. Proposta original por posição

| Posição | Média | Mediana | Acima disto em 10% dos jogos | Jogos negativos |
| --- | ---: | ---: | ---: | ---: |
| Goleiro | 1,46 | 1,00 | 4,00 | 18,3% |
| Defensor | 2,13 | 1,50 | 5,00 | 10,3% |
| Meia | 3,40 | 2,00 | 9,00 | 6,4% |
| Atacante | 3,67 | 2,00 | 10,00 | 5,8% |

## 2. De onde vêm os pontos

Média de pontos que cada regra gera por partida na proposta original.

| Regra | Goleiro | Defensor | Meia | Atacante |
| --- | ---: | ---: | ---: | ---: |
| Gol | 0,00 | 0,54 | 1,06 | 1,93 |
| Assistência | 0,02 | 0,26 | 0,54 | 0,41 |
| Desarme | 0,03 | 1,61 | 1,71 | 0,71 |
| Finalização defendida | 0,00 | 0,12 | 0,29 | 0,51 |
| Finalização para fora | 0,00 | 0,10 | 0,23 | 0,41 |
| Defesa do goleiro | 2,74 | 0,00 | 0,00 | 0,00 |
| Pênalti defendido | 0,14 | 0,00 | 0,00 | 0,00 |
| Gol sofrido | -1,33 | 0,00 | 0,00 | 0,00 |
| Cartão amarelo | -0,10 | -0,39 | -0,35 | -0,23 |
| Cartão vermelho | -0,03 | -0,06 | -0,05 | -0,04 |
| Gol contra | -0,01 | -0,04 | -0,01 | -0,01 |
| Pênalti perdido | 0,00 | 0,00 | -0,01 | -0,02 |

## 3. Comparação entre tabelas

- **A:** Proposta original
- **B:** Sem pontos por finalização para fora
- **C:** Com +3 por jogo sem sofrer gol (goleiro e defensor)
- **D:** B e C juntas

A diferença é a distância entre a posição com maior média e a com menor média.

| Tabela | Goleiro | Defensor | Meia | Atacante | Diferença |
| --- | ---: | ---: | ---: | ---: | ---: |
| A | 1,46 | 2,13 | 3,40 | 3,67 | 2,21 |
| B | 1,46 | 2,03 | 3,17 | 3,26 | 1,80 |
| C | 2,25 | 2,92 | 3,40 | 3,67 | 1,41 |
| D | 2,25 | 2,83 | 3,17 | 3,26 | 1,01 |

### O resultado depende das frequências estimadas?

As mesmas tabelas em jogos com mais ou menos finalizações, gols e desarmes.

| Perfil e tabela | Goleiro | Defensor | Meia | Atacante | Diferença |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mais ofensivo, A | 1,92 | 2,27 | 4,04 | 4,84 | 2,92 |
| Mais ofensivo, B | 1,92 | 2,16 | 3,77 | 4,36 | 2,43 |
| Mais ofensivo, C | 2,36 | 2,70 | 4,04 | 4,84 | 2,49 |
| Mais ofensivo, D | 2,36 | 2,59 | 3,77 | 4,36 | 2,00 |
| Mais defensivo, A | 1,18 | 2,20 | 3,09 | 2,72 | 1,91 |
| Mais defensivo, B | 1,18 | 2,12 | 2,91 | 2,40 | 1,73 |
| Mais defensivo, C | 2,44 | 3,45 | 3,09 | 2,72 | 1,01 |
| Mais defensivo, D | 2,44 | 3,38 | 2,91 | 2,40 | 0,98 |

## 4. Formações

Pontuação média de um time inteiro sorteado ao acaso, sem bônus de capitão.

| Formação | Tabela A | Tabela B | Tabela C | Tabela D |
| --- | ---: | ---: | ---: | ---: |
| 4-3-3 | 31,17 | 28,86 | 35,14 | 32,84 |
| 4-4-2 | 30,90 | 28,77 | 34,88 | 32,75 |
| 3-5-2 | 32,18 | 29,91 | 35,36 | 33,09 |
| 3-4-3 | 32,44 | 30,00 | 35,62 | 33,18 |
| 4-5-1 | 30,64 | 28,69 | 34,61 | 32,66 |

## 5. Capitão

200 times sorteados por temporada, com a proposta original. O capitão é o titular com a maior média até a rodada anterior. Pontos negativos do capitão também são multiplicados.

| Bônus | Média do time | Variação típica | Parte vinda do bônus | Confrontos com resultado alterado |
| --- | ---: | ---: | ---: | ---: |
| Sem bônus | 31,50 | 12,02 | 0,0% | 0,0% |
| 1,5x | 33,27 | 12,88 | 5,3% | 5,0% |
| 2,0x | 35,04 | 14,00 | 10,1% | 8,8% |

A variação típica é o desvio padrão. O último valor compara pares de times na mesma rodada, incluindo empates criados ou desfeitos.

## 6. Casos duvidosos

| Caso | Opção 1 | Pontos | Opção 2 | Pontos | Casos por temporada |
| --- | ---: | ---: | ---: | ---: | ---: |
| Goleiro defende pênalti | Só o pênalti | 7,00 | Pênalti e defesa | 8,00 | 14,8 |
| Expulsão por segundo amarelo | Só o vermelho | -5,00 | Amarelo e vermelho | -7,00 | 56,4 |
| Pênalti cobrado para fora | Só a perda | -4,00 | Perda e finalização | -3,50 | 4,4 |
| Pênalti cobrado e defendido | Só a perda | -4,00 | Perda e finalização | -3,00 | 14,8 |

As seções 1 a 5 usam sempre a opção 1.

## 7. Técnico no regulamento decidido

O técnico pontua pelo resultado do clube: vitória +6, empate +2, derrota -1. Os jogadores usam a tabela D, que foi a escolhida.

| Posição | Média | Mediana | Acima disto em 10% dos jogos | Jogos negativos |
| --- | ---: | ---: | ---: | ---: |
| Goleiro | 2,25 | 2,00 | 6,00 | 17,8% |
| Defensor | 2,83 | 2,00 | 7,00 | 8,0% |
| Meia | 3,17 | 2,00 | 9,00 | 6,8% |
| Atacante | 3,26 | 1,00 | 9,00 | 6,4% |
| Técnico | 2,37 | 2,00 | 6,00 | 37,4% |

Nos jogos simulados, os clubes venceram 37,4%, empataram 25,3% e perderam 37,4% das partidas.

## Limites

- As frequências precisam ser recalibradas com dados licenciados antes de aprovar a pontuação.
- Cada clube usa sempre os mesmos 11 atletas, todos da mesma posição com a mesma habilidade.
- Como não há craques, o simulador tende a subestimar o peso de um bom capitão.
- Não há substituições, vantagem de mandante nem preços. O mercado pode compensar parte das diferenças entre posições.
- O gol de goleiro vale +10, como o de defensor, mas esse lance não ocorre na simulação.
- Não há vantagem de mandante, então vitórias e derrotas aparecem na mesma proporção.

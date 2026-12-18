# Regulamento

> A seção "Time e mercado" está decidida. A pontuação continua em proposta: os valores servem apenas para simulação.

## Time e mercado (decidido em 17/12/2026)

- O time é remontado a cada rodada, com orçamento de 100 moedas virtuais, sem valor em dinheiro.
- 11 jogadores titulares e 1 técnico. Formações: 4-3-3, 4-4-2, 3-5-2, 3-4-3 e 4-5-1.
- Até 4 reservas, opcionais, no máximo um por posição de jogador. O reserva entra se o titular da mesma posição não jogar. O técnico não tem reserva.
- Os reservas não contam no orçamento. Em troca, cada reserva custa no máximo o mesmo que o titular mais barato da posição dele.
- Um capitão, escolhido entre os jogadores titulares, nunca o técnico.
- Um time por conta.

Os preços dos atletas continuam fictícios até a Etapa 7.

## Pontuação: proposta não aprovada

### Valores para simular

| Evento | Pontos |
|---|---:|
| Gol de atacante | +8 |
| Gol de meio-campista | +8 |
| Gol de defensor | +10 |
| Assistência | +5 |
| Desarme | +1 |
| Finalização defendida | +1 |
| Finalização para fora | +0,5 |
| Defesa do goleiro | +1 |
| Pênalti defendido | +7 |
| Gol sofrido pelo goleiro | -1 |
| Cartão amarelo | -2 |
| Cartão vermelho | -5 |
| Gol contra | -5 |
| Pênalti perdido | -4 |

## Perguntas em aberto

- Quanto vale um gol de goleiro?
- Haverá bônus por jogo sem sofrer gol? Para quem e com quantos minutos em campo?
- Os pontos negativos do capitão também são multiplicados?
- Como o técnico pontua?
- Pênalti defendido também conta como defesa?
- Segundo amarelo soma os descontos do amarelo e do vermelho?
- Pênalti para fora também conta como finalização para fora?
- O goleiro perde pontos apenas pelos gols sofridos enquanto está em campo?
- Qual é a definição exata de desarme e assistência? Ela depende do provedor.
- Um jogo adiado conta na rodada original, na data real ou é anulado?
- Até quando uma correção estatística altera o ranking?
- O que acontece quando um atleta muda de clube ou deixa a Série A?
- Qual é o critério de desempate?

## Resultados do simulador

O [relatório](simulacao/relatorio.md) usa dados fictícios e serve para comparar alternativas, não para prever pontuações reais.

- Na proposta original, atacantes e meias pontuam mais que defensores e goleiros. Nos jogos mais defensivos, os meias passam os atacantes.
- Dar +3 por jogo sem sofrer gol (tabela C) reduz a distância entre posições mais do que retirar a finalização para fora (tabela B), exceto nos jogos mais ofensivos, em que o efeito é parecido.
- No perfil mais defensivo, o +3 coloca os defensores na frente. O valor precisa ser calibrado com dados reais.
- O capitão com 1,5x muda menos resultados de confrontos que o com 2x.

### Hipóteses usadas só na simulação

Gol de goleiro vale +10, como o de defensor. Pontos negativos do capitão também são multiplicados. Bola na trave em pênalti não conta como finalização.

## Pontos que orientaram o simulador

- A tabela favorece atacantes? Finalizações para fora pontuam, e não há bônus por jogo sem sofrer gol.
- Qual é o efeito de um capitão com 1,5x ou 2x?
- Como diferenciar o jogo? O orçamento, alguns valores e as formações lembram o Cartola FC.

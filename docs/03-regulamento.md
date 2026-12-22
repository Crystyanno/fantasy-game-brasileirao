# Regulamento

> Time e mercado foram decididos em 17/12/2026, e pontuação e rodada em 20/12/2026. Os valores serão recalibrados quando houver dados licenciados (Etapa 7); cada mudança cria uma versão nova do regulamento, sem alterar rodadas já apuradas.

## Time e mercado (decidido em 17/12/2026)

- O time é remontado a cada rodada, com orçamento de 100 moedas virtuais, sem valor em dinheiro.
- 11 jogadores titulares e 1 técnico. Formações: 4-3-3, 4-4-2, 3-5-2, 3-4-3 e 4-5-1.
- Até 4 reservas, opcionais, no máximo um por posição de jogador. O reserva entra se o titular da mesma posição não entrar em campo. O técnico não tem reserva.
- Os reservas não contam no orçamento. Em troca, cada reserva custa no máximo o mesmo que o titular mais barato da posição dele.
- Um capitão, escolhido entre os jogadores titulares, nunca o técnico.
- Um time por conta.

Os preços dos atletas continuam fictícios até a Etapa 7.

## Pontuação (decidida em 20/12/2026, versão 1)

### Jogadores

| Evento | Pontos |
|---|---:|
| Gol de atacante ou meia | +8 |
| Gol de defensor ou goleiro | +10 |
| Assistência | +5 |
| Desarme | +1 |
| Finalização defendida | +1 |
| Finalização para fora | 0 |
| Defesa do goleiro | +1 |
| Pênalti defendido | +7 |
| Jogo sem sofrer gol (goleiro e defensor, com pelo menos 60 minutos em campo e sem o clube sofrer gol nesse tempo) | +3 |
| Gol sofrido pelo goleiro | -1 |
| Cartão amarelo | -2 |
| Cartão vermelho | -5 |
| Gol contra | -5 |
| Pênalti perdido | -4 |

### Técnico

Pontua pelo resultado do clube: vitória +6, empate +2, derrota -1.

### Capitão

- Os pontos do capitão valem 1,5x, inclusive os negativos.
- Se o capitão não entrar em campo, o time perde o bônus. O reserva que entrar no lugar dele pontua normalmente, sem 1,5x.

### Lances que poderiam contar duas vezes

Cada lance conta por uma só regra:

- Pênalti defendido vale +7 e não conta também como defesa.
- Expulsão por segundo amarelo vale só o vermelho (-5); o amarelo anterior deixa de contar.
- Pênalti perdido vale -4 e não conta como finalização.

## Rodada e rankings (decidido em 20/12/2026)

- **Fechamento:** o mercado fecha no horário do primeiro jogo da rodada. Depois disso, nenhuma escalação muda.
- **Jogo adiado** para depois do fim da rodada: os atletas desse jogo valem zero, e o reserva não entra no lugar deles.
- **Escalação de uma rodada nova** aparece preenchida com a última do participante, mas só vale depois de salva. Quem saiu do mercado fica de fora.
- **Correções** nas estatísticas valem até o mercado da rodada seguinte fechar. Na última rodada da temporada, até 7 dias depois do horário do último jogo. Toda correção fica registrada, e nenhuma altera resultados sem deixar rastro.
- **Desempate** no ranking geral: vence a maior pontuação em uma única rodada; persistindo, a segunda maior, e assim por diante.
- **Quem entra depois** do início da temporada participa a partir da rodada seguinte, com zero nas rodadas que perdeu.
- **Ligas privadas** por convite, cada uma com o próprio ranking. Sem prêmios em dinheiro.

## Perguntas em aberto

- O goleiro perde pontos apenas pelos gols sofridos enquanto está em campo? Hoje, a fonte atribui o gol sofrido ao goleiro que estava em campo.
- Qual é a definição exata de desarme e assistência? Ela depende do provedor.
- O que acontece quando um atleta muda de clube ou deixa a Série A?

## Resultados do simulador

O [relatório](simulacao/relatorio.md) usa dados fictícios e serve para comparar alternativas, não para prever pontuações reais.

- Na proposta original, atacantes e meias pontuam mais que defensores e goleiros. Nos jogos mais defensivos, os meias passam os atacantes.
- Dar +3 por jogo sem sofrer gol (tabela C) reduz a distância entre posições mais do que retirar a finalização para fora (tabela B), exceto nos jogos mais ofensivos, em que o efeito é parecido. A tabela escolhida (D) combina as duas mudanças.
- No perfil mais defensivo, o +3 coloca os defensores na frente. O valor precisa ser calibrado com dados reais.
- O capitão com 1,5x muda menos resultados de confrontos que o com 2x.
- Com vitória +5, empate +1 e derrota -2, o técnico teria média de 1,37 ponto por jogo, bem abaixo dos jogadores. Os valores escolhidos (+6, +2 e -1) levam a média a 2,37, perto da do goleiro.

## Pontos que orientaram o simulador

- A tabela favorece atacantes? Finalizações para fora pontuavam, e não havia bônus por jogo sem sofrer gol.
- Qual é o efeito de um capitão com 1,5x ou 2x?
- Como diferenciar o jogo? O orçamento, alguns valores e as formações lembram o Cartola FC.

# 0008: O banco apura a rodada e guarda o histórico

**Situação:** aceita em 20/12/2026, na Etapa 5.

## Contexto

Os critérios da etapa são: nada muda depois do prazo, o ranking confere com a soma dos pontos e uma correção fora do prazo é recusada. O documento mestre também exige que nenhuma operação administrativa altere em silêncio um resultado histórico. O site só tem a chave publishable, então nada que dependa de uma chave secreta pode rodar nele.

## Decisão

- **Prazos calculados, não digitados.** O mercado de uma rodada fecha no horário do primeiro jogo dela. As correções de lances valem até o mercado da rodada seguinte fechar. A função `save_lineup` passa a recusar mudanças depois do prazo, mesmo com o mercado marcado como aberto.
- **Lances só se acrescentam.** Cada correção é uma nova revisão do mesmo lance; um lance anulado continua registrado. Gatilhos impedem alterar ou apagar lances, participações, regulamentos e apurações, inclusive para o administrador do banco.
- **Depois do fechamento, a rodada fica travada.** Jogos, horários, preços e a versão do regulamento não mudam; só a situação dos jogos (em andamento, encerrado, adiado) continua atualizável.
- **A apuração é uma função do banco.** `private.score_round` roda como administrador, sem permissão para usuários. Cada execução cria um registro com o motivo e guarda os pontos por atleta, a origem de cada ponto, o total de cada time e cada vaga da escalação. Uma nova apuração não apaga a anterior: o ranking usa a mais recente, e as antigas ficam para comparação.
- **O banco repete o motor em TypeScript.** As regras ficam em `src/domain/scoring` e na função do banco. Os valores do regulamento ficam numa tabela com versão, e um teste confere que são iguais a `RULESET_V1`. Outros testes sorteiam rodadas inteiras e exigem o mesmo resultado nas duas implementações.
- **Rankings sem dados pessoais.** Rankings da rodada, da temporada e das ligas saem de funções que devolvem só nome do time, pontos e posição. Os pontos e as vagas de cada time só são visíveis para o dono.
- **Ligas por convite.** Criar, entrar, sair e apagar passam por funções do banco. Uma liga só é visível para os participantes, e o código de convite é sorteado pelo banco.

## Consequências

- Uma mudança de regra de pontuação exige uma migração nova (com nova versão do regulamento) e a mudança em `src/domain/scoring`. Os testes de comparação falham se só um lado mudar.
- Lançar lances e apurar ainda é feito no SQL Editor. A tela de administração, com papel, confirmação e registro de quem fez, entra na Etapa 6.
- A última rodada da temporada não tem rodada seguinte, então hoje as correções dela ficam abertas sem prazo. Isso precisa de uma decisão antes do beta.
- Os testes do banco simulam a passagem do tempo desligando as travas só durante esse passo, porque o horário dos jogos não pode mudar depois do fechamento.

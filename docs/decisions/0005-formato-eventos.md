# 0005: Formato dos eventos e dos pontos

**Situação:** aceita em 17/12/2026, na Etapa 2.

## Contexto

Os provedores enviam lances ou totais, repetem mensagens e corrigem dados depois da partida. Pontos com casas decimais podem gerar diferenças de arredondamento.

## Decisão

- Cada fato tem identificador estável, revisão, situação (válido ou anulado) e quantidade.
- Só a maior revisão conta. Repetições idênticas são ignoradas, e a ordem de chegada não importa.
- Duas versões diferentes da mesma revisão interrompem o cálculo.
- Os tipos não se sobrepõem. O regulamento decide se um fato pontua por mais de uma regra.
- Pontos são centésimos inteiros. Valores têm no máximo uma casa decimal, e o capitão varia em passos de 10%, o que dispensa arredondamento.

## Consequências

- O adaptador do provedor precisa separar, por exemplo, defesa comum de pênalti defendido e atribuir o gol sofrido ao goleiro em campo.
- O cálculo precisa receber o histórico completo da rodada, porque uma correção pode trocar o autor do lance.
- Se a fonte não informar revisões, o adaptador terá de criá-las.

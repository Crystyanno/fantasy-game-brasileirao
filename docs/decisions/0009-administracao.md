# 0009: Administração com papel, segundo fator e registro

**Situação:** aceita em 22/12/2026, na Etapa 6.

## Contexto

Até a Etapa 5, abrir o mercado, lançar lances e apurar exigia o SQL Editor, sem registro de quem fez. O critério da etapa é: toda ação sensível exige papel, confirmação e registro. O site só tem a chave publishable, então a proteção precisa estar no banco.

## Decisão

- **Um papel só, "administrador".** Ele é concedido ou retirado apenas no painel do Supabase, com `private.grant_admin`. Nenhuma tela ou função da API concede o papel.
- **Segundo fator obrigatório.** Toda função de administração exige uma sessão confirmada com o código de um aplicativo autenticador (nível `aal2`). O papel só é concedido a quem já tem autenticador, para que uma senha descoberta não baste para cadastrar um.
- **Ações são funções do banco.** Cada uma confere o papel, exige um motivo, faz a mudança e grava o registro na mesma transação. Se uma parte falhar, nada muda.
- **Registro imutável.** `private.admin_log` guarda quem, quando, o quê, o motivo, o antes e o depois. Ninguém altera nem apaga, e ele sobrevive à exclusão da conta. A concessão e a retirada do papel também entram.
- **As travas valem para o administrador.** Depois do fechamento ou do prazo de correções, as funções recusam a mudança.
- **Lances e minutos em revisões.** Quem grava informa o número da revisão. Um envio repetido, ou feito sobre uma versão antiga, é recusado.
- **Um mercado aberto por vez.**
- **Prazo da última rodada:** 7 dias depois do horário do último jogo. As demais continuam até o mercado seguinte fechar.

- **Telas só repassam.** As páginas em `/admin` pedem motivo e confirmação e chamam as funções do banco; nenhuma regra de proteção depende delas. Quem não é administrador vê "página não encontrada".
- **Autenticador pelo site, remoção não.** O cadastro fica em `/seguranca`, para qualquer conta. A remoção só é feita no painel do Supabase: se fosse pelo site, um administrador ficaria com o papel e sem o segundo fator.

## Consequências

- Mudanças feitas direto no SQL Editor, fora a concessão do papel, não entram no registro. Depois da Etapa 6, ele deve ficar para emergências.
- Tentativas recusadas também não são registradas, porque a transação inteira é desfeita.
- O motivo de uma apuração é visível para os participantes, junto da apuração.
- Quem perder o autenticador precisa, nesta ordem: perder o papel de administrador, ter o autenticador removido no painel do Supabase, cadastrar outro e receber o papel de novo.
- Todas as rodadas da temporada devem ser cadastradas antes de a última cadastrada ficar definitiva; depois disso, o banco recusa a rodada seguinte.

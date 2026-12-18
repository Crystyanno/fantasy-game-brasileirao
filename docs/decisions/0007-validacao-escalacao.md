# 0007: O banco valida e grava a escalação

**Situação:** aceita em 17/12/2026, na Etapa 4.

## Contexto

Os critérios da etapa são: o saldo nunca fica negativo, uma escalação inválida é recusada com uma mensagem clara, e uma conta não vê nem altera o time de outra. O navegador pode chamar a API do Supabase diretamente, sem passar pelas telas, então uma conferência feita só na tela ou no servidor do site pode ser contornada.

## Decisão

- **Quem decide é o banco.** Ninguém escreve nas tabelas de escalação. A única forma de gravar é a função `save_lineup`, que confere todas as regras e grava tudo numa só transação: ou a escalação nova entra inteira, ou a anterior fica como estava.
- **A função usa os preços do banco.** O custo é sempre calculado com os preços da rodada guardados no banco, nunca com valores enviados pelo navegador.
- **A tela repete as regras para orientar.** `src/domain/lineup` aplica as mesmas regras em TypeScript para mostrar saldo e pendências enquanto o time é montado. Os dois usam os mesmos códigos de erro.
- **Testes comparam os dois.** Um mesmo conjunto de escalações inválidas passa pelas duas implementações, e o banco precisa recusar cada uma com um dos códigos apontados pela tela.
- **Mercado aberto ou fechado por rodada.** A função só grava quando a rodada está com o mercado aberto, e trava a rodada durante a gravação.

## Consequências

- Uma mudança de regra precisa ser feita em dois lugares: numa migração nova e em `src/domain/lineup`. Os testes de comparação falham se só um mudar.
- A tela pode mostrar uma escalação como válida e o banco recusar, por exemplo, se o mercado fechar no meio. A mensagem do banco é mostrada nesse caso.
- Abrir e fechar o mercado ainda é feito direto no banco. A tela de administração entra na Etapa 6.

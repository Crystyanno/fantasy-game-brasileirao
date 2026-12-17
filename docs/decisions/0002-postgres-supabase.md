# 0002: PostgreSQL com Supabase

**Situação:** aceita em 17/12/2026, com a aprovação do plano. Nenhum serviço foi contratado.

## Contexto

O jogo precisa de transações, integridade entre tabelas, autenticação e controle de acesso, com pouca operação.

## Decisão

Usar PostgreSQL e autenticação do Supabase a partir da Etapa 3. Compras e escalações passam por operações validadas no servidor e no banco.

## Consequências

- Permissões por linha são obrigatórias e testadas.
- A chave secreta existe somente no servidor.
- Migrações em SQL ficam no repositório, o que facilita trocar de hospedagem.
- Região, plano, backup e contrato de dados pessoais precisam ser avaliados antes da contratação.

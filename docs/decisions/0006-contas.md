# 0006: Contas, sessão e permissões

**Situação:** aceita em 17/12/2026, na Etapa 3.

## Contexto

O critério da etapa é que um usuário nunca acesse dados privados de outro. O navegador pode chamar a API do Supabase diretamente, sem passar pelas telas.

## Decisão

- **A proteção fica no banco.** As migrações retiram todas as permissões e devolvem só as necessárias, com regras por linha.
- **Sem chave secreta.** A aplicação usa só a chave pública e age sempre com a permissão do próprio usuário.
- **Sessão conferida em cada página e ação.** O `proxy.ts` apenas renova a sessão e desvia visitantes.
- **Aceite com versão.** O banco define o autor e o horário, e o aceite não pode ser alterado. Uma nova versão exige novo aceite.
- **Links no formato padrão do Supabase.** Funcionam sem personalizar os modelos de e-mail, o que projetos gratuitos novos não permitem com o serviço padrão.
- **Testes com PostgreSQL embutido (PGlite).** As migrações rodam do zero a cada teste, sem Docker nem conta externa.

## Consequências

- O link de nova senha precisa ser aberto no mesmo navegador que fez o pedido. A rota já aceita o formato que dispensa isso, para quando houver e-mail próprio.
- O teste imita só a parte do Supabase usada pelas migrações. A ligação com um projeto real precisa ser verificada separadamente.
- Não há papel de administrador; ele entra na Etapa 6.

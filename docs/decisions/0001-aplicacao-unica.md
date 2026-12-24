# 0001: Uma única aplicação Next.js

**Situação:** aceita em 17/12/2026, com a aprovação do plano.

## Contexto

O documento mestre sugere pastas separadas para web, mobile, pacotes e serviços, mas pede para não criá-las antes de validar a arquitetura. O MVP tem apenas um site.

## Decisão

Manter um só projeto Next.js em TypeScript, com módulos internos. A hospedagem prevista é a Vercel; desde 24/12/2026 há uma versão de teste no plano gratuito ([como publicar](../publicar-vercel.md)).

## Consequências

- Menos configuração e uma única publicação.
- O código do jogo não pode depender das telas, para ser reaproveitado no futuro app.
- Separar em pacotes quando existir um segundo aplicativo.
- O TypeScript fica na versão 5, pois as ferramentas de lint ainda não aceitam a 7.

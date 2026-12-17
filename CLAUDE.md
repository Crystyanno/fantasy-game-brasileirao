@AGENTS.md

# Regras do projeto

- Trabalhe uma etapa por vez, conforme `docs/08-roadmap.md`. Cada etapa exige aprovação antes de começar.
- Não trate itens de `docs/decisoes-pendentes.md` como aprovados. Apresente opções e peça uma decisão.
- Registre decisões de arquitetura em `docs/decisions/`.
- Use somente dados sintéticos, claramente identificados, até existir licença por escrito de um provedor.
- O jogo não importa nada de `src/simulation/`: os regulamentos de lá são propostas.
- Depois de mudar o motor ou o simulador, rode `npm run simulate` e revise o relatório.
- Não copie marca, textos, interface ou vocabulário próprio do Cartola FC. Não use escudos nem fotos de atletas.
- Não implemente apostas, prêmios ou pagamentos por resultado.
- Nunca grave chaves, senhas ou tokens no repositório.
- Não edite uma migração já aplicada; crie outra. Toda tabela nova precisa de permissão por linha e de teste em `tests/accounts-db.test.ts` ou similar.
- Em cada requisição, reutilize o cliente devolvido por `requireUser` ou `requireAccount`.
- Antes de concluir, rode `npm run check`.

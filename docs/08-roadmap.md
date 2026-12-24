# Roadmap do MVP

Cada etapa exige aprovação para começar e termina com testes e a lista de arquivos alterados.

| Etapa | Entrega | Critérios de aceite | Situação |
|---|---|---|---|
| 1. Base | Projeto, testes automatizados e documentação | Instala e roda seguindo só o README; nenhum segredo no Git | Concluída |
| 2. Motor e simulador | Regras configuráveis, dados sintéticos e relatório comparativo | Todo ponto é rastreável; repetir não muda o resultado | Concluída; pontuação aguarda decisão |
| 3. Contas e banco | Cadastro, senha, perfil, termos e tabelas | Um usuário não acessa dados privados de outro | Ligada ao Supabase em 17/12/2026; cadastro, confirmação e perfil testados com uma conta real; isolamento entre duas contas conferido no banco real |
| 4. Time e mercado | Escalação por rodada, compra, venda, formação, técnico, reservas e capitão | Saldo nunca fica negativo; escalação inválida é recusada | Implementada em 17/12/2026 com dados fictícios; tabelas aplicadas no Supabase real |
| 5. Rodada e rankings | Fechamento, apuração, rankings e ligas privadas | Nada muda após o prazo; ranking confere com a soma dos pontos | Implementada em 20/12/2026; aplicada no Supabase real e testada com uma rodada fictícia apurada |
| 6. Admin e PWA | Gestão de rodadas, reprocessamento e auditoria | Ação sensível exige papel, confirmação e registro | Implementada em 24/12/2026: administração testada com uma correção real na rodada fictícia, versão de teste online e site instalável; falta instalar num celular |
| 7. Dados reais | Adaptador do provedor e reconciliação | Licença por escrito; duplicatas não alteram pontos | Depende de contrato |
| 8. Beta fechado | Monitoramento, backup, exportação e exclusão de conta, e adultos convidados | Duas rodadas completas sem correção manual de pontos; [pendências das contas](07-seguranca-lgpd.md) resolvidas | Não iniciada |

## Calendário de referência

A Série A de 2027 vai de 27 de janeiro a 1º de dezembro, com pausa de 41 dias para a Copa Feminina. A sugestão, ainda não aprovada, é fazer o beta antes da pausa e abrir na retomada.

A estimativa original de 10 a 16 semanas é uma hipótese e deve ser revista após a Etapa 2.

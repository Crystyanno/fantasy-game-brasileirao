# Arquitetura

Uma única aplicação Next.js modular. Hoje existem as contas, o motor de regras e o simulador; o restante é o desenho aprovado para as próximas etapas.

```text
Navegador/PWA -> Next.js (telas, API, admin) -> PostgreSQL (Supabase)
                        |                            ^
                Motor de regras             Rotinas agendadas
                (TypeScript puro)                    ^
                                    Adaptador: sintético | licenciado
```

| Componente | Responsabilidade | Etapa |
|---|---|---|
| Motor de regras | Calcular pontos, sem acesso a banco ou rede | 2 |
| Banco e autenticação | Contas, permissões por linha e transações | 3 |
| Aplicação | Telas e validação no servidor | 3 a 6 |
| Rotinas agendadas | Fechar rodadas, apurar e reconciliar | 5 e 7 |
| Adaptador de dados | Traduzir dados do provedor para o formato interno | 2 (sintético) e 7 (licenciado) |

## Onde está cada parte

| Caminho | Conteúdo |
|---|---|
| `src/domain/scoring/` | Motor de regras. O lint impede acesso a rede, relógio, sorteio e código externo |
| `src/lib/` | Sessão, validações e acesso ao Supabase |
| `src/proxy.ts` | Renova a sessão e desvia visitantes das páginas protegidas |
| `public/` | Ícones, aviso de falta de internet e o `sw.js`, que só mostra esse aviso |
| `supabase/migrations/` | Tabelas e permissões do banco |
| `src/simulation/` | Dados fictícios, propostas de tabela e relatório. O jogo não deve importar nada daqui |

## Princípios

- O navegador nunca decide saldo, prazo ou permissão.
- Cada ponto guarda o evento de origem, a regra e a versão do regulamento.
- Correções geram uma nova revisão, sem apagar a anterior.
- Novos serviços ou pacotes só entram quando houver necessidade concreta.

Os motivos estão nas [decisões de arquitetura](decisions/README.md).

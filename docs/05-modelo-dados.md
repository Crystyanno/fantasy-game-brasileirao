# Modelo de dados preliminar

As tabelas marcadas como criadas estão em `supabase/migrations/`. As demais são rascunho e entram na etapa em que suas regras forem aprovadas.

| Grupo | Tabelas previstas |
|---|---|
| Contas (criadas) | `profiles`, `legal_documents`, `legal_acceptances`; e-mail e senha ficam em `auth.users`, do Supabase |
| Futebol (criadas) | `seasons`, `rounds`, `clubs`, `athletes`, `athlete_club_periods`, `matches` |
| Provedor | `provider_mappings`, `sync_runs`, `player_events` |
| Regras e pontos | `ruleset_versions`, `player_scores`, `team_scores` |
| Jogo | `teams`, `team_athletes`, `lineups`, `lineup_players`, `player_prices`, `transactions` |
| Social | `leagues`, `league_members`, `rankings` |
| Administração (criadas) | `admins` e `admin_log`, no esquema `private`, fora da API |

## Regras de integridade

- IDs internos próprios; os do provedor ficam apenas em `provider_mappings`.
- Um evento externo é único por provedor e identificador. Correções geram revisões.
- `transactions` só recebe acréscimos. Um erro é corrigido com um novo lançamento.
- A escalação usada na apuração é uma cópia congelada no fechamento.
- Pontos são gravados em centésimos inteiros ([decisão 0005](decisions/0005-formato-eventos.md)).
- `rankings` pode ser recalculada a partir dos pontos.

# Decisões de arquitetura

Cada registro traz contexto, decisão e consequências. Para mudar uma decisão aceita, crie um novo registro que a substitua.

| Nº | Decisão | Situação |
|---|---|---|
| [0001](0001-aplicacao-unica.md) | Uma única aplicação Next.js | Aceita |
| [0002](0002-postgres-supabase.md) | PostgreSQL com Supabase | Aceita |
| [0003](0003-motor-puro-auditavel.md) | Motor de pontuação isolado e auditável | Aceita |
| [0004](0004-adaptador-dados.md) | Adaptador de dados e fonte sintética | Aceita |
| [0005](0005-formato-eventos.md) | Formato dos eventos e dos pontos | Aceita |
| [0006](0006-contas.md) | Contas, sessão e permissões | Aceita |
| [0007](0007-validacao-escalacao.md) | O banco valida e grava a escalação | Aceita |
| [0008](0008-apuracao-no-banco.md) | O banco apura a rodada e guarda o histórico | Aceita |
| [0009](0009-administracao.md) | Administração com papel, segundo fator e registro | Aceita |
| [0010](0010-site-instalavel.md) | Site instalável, sem guardar dados no aparelho | Aceita |

Decisões de produto ficam em [decisões pendentes](../decisoes-pendentes.md).

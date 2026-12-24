# Fantasy Game Brasileirão

Fantasy game de futebol, inicialmente para o Campeonato Brasileiro Série A. Cada participante monta um time com atletas reais. Os atletas pontuam conforme o desempenho nas partidas, e os participantes disputam rankings e ligas.

> **Nome provisório.** No site, o projeto aparece como "Projeto Fantasy" até que o nome comercial, o domínio e a identidade visual sejam decididos.

## Situação atual

| | |
|---|---|
| **Etapa concluída** | 6 de 8: administração e site instalável |
| **Funciona hoje** | Contas, montagem do time com mercado fictício, fechamento automático no primeiro jogo, apuração com histórico, pontos por atleta, rankings da rodada e da temporada, ligas privadas por convite, administração com segundo fator e registro, e instalação como aplicativo, num projeto Supabase real |
| **Ainda não existe** | Dados esportivos reais, exportação e exclusão de conta e acesso público |
| **Pontuação** | Regulamento v1 aprovado em 20/12/2026, com valores a recalibrar quando houver dados licenciados |

Veja o [roadmap](docs/08-roadmap.md) para os detalhes de cada etapa.

## Princípios

Estas regras valem para todo o projeto e estão detalhadas no [documento de segurança e LGPD](docs/07-seguranca-lgpd.md):

- **Sem apostas nem prêmios em dinheiro.** Não há pagamento por resultado. Qualquer mudança nisso exige avaliação jurídica antes.
- **Só dados licenciados.** Até existir licença por escrito de um provedor, o projeto usa apenas dados fictícios, sempre identificados como tal.
- **Identidade própria.** Nada de marca, textos, interface, escudos ou fotos de outros produtos, como o Cartola FC.
- **Pontos auditáveis.** Todo ponto pode ser explicado a partir dos eventos da partida, e nenhuma operação administrativa altera resultados passados em silêncio.
- **Nenhum segredo no Git.** Chaves, senhas e tokens ficam fora do repositório, e uma verificação automática bloqueia os casos conhecidos.
- **Privacidade por padrão.** Cada pessoa só acessa os próprios dados privados, e essa regra é garantida pelo próprio banco.

## Tecnologias

| Área | Escolha | Motivo |
|---|---|---|
| Aplicação | [Next.js](https://nextjs.org) 16 com React 19 e TypeScript | Uma só aplicação para telas e servidor ([decisão 0001](docs/decisions/0001-aplicacao-unica.md)) |
| Banco, contas e e-mail | [Supabase](https://supabase.com) (PostgreSQL) | Banco relacional com permissões por linha ([decisão 0002](docs/decisions/0002-postgres-supabase.md)) |
| Testes | [Vitest](https://vitest.dev) e [PGlite](https://pglite.dev) | Testes rápidos, inclusive do banco, sem servidor externo |
| Qualidade | ESLint e TypeScript em modo estrito | Erros encontrados antes de chegar ao usuário |
| Integração contínua | GitHub Actions | Todas as verificações a cada envio |

## Como funciona

```
Navegador ──► Next.js (telas e ações no servidor) ──► Supabase
                    │                                   ├─ Auth: contas, sessão, e-mails
                    │                                   └─ PostgreSQL com permissões por linha
                    └─ Motor de pontuação (código puro, sem acesso a rede ou banco)
```

- **Contas:** o Supabase Auth cuida de e-mail, senha e sessão. O site usa apenas a chave pública (`publishable`). A proteção dos dados vem das permissões por linha no banco ([decisão 0006](docs/decisions/0006-contas.md)).
- **Motor de pontuação:** é código puro e determinístico. Os pontos são inteiros em centésimos, cada evento tem revisão e o regulamento tem versão. Repetir um cálculo sempre dá o mesmo resultado ([decisões 0003](docs/decisions/0003-motor-puro-auditavel.md) e [0005](docs/decisions/0005-formato-eventos.md)).
- **Dados esportivos:** entram por um adaptador. Hoje há só uma fonte sintética, e um provedor licenciado entra na Etapa 7 ([decisão 0004](docs/decisions/0004-adaptador-dados.md)).

Mais detalhes em [Arquitetura](docs/04-arquitetura.md) e [Modelo de dados](docs/05-modelo-dados.md).

## Começando

### Requisitos

- [Node.js](https://nodejs.org) 26 ou mais recente, que inclui o npm
- Git

### Instalação

```
git clone <endereço deste repositório>
cd fantasy-game
npm ci
npm run dev
```

Abra <http://localhost:3000>. O site funciona sem configuração, mas com as contas desativadas.

### Ativar as contas (Supabase)

O passo a passo completo está em [Configurar o Supabase](docs/configurar-supabase.md). Em resumo:

1. Crie um projeto no Supabase.
2. Aplique as tabelas de `supabase/migrations/`, em ordem. Para ter um mercado de teste, aplique depois `supabase/dados-ficticios/mercado.sql` e `jogos.sql`; depois do horário de cada rodada, `resultado.sql` gera lances fictícios e apura.
3. Copie `.env.example` para `.env.local` e preencha o endereço do projeto.
4. Copie a chave **publishable** no painel, pelo ícone de copiar, e execute `npm run chave`.
5. Ajuste a autenticação no painel, conforme a tabela do guia.
6. Reinicie `npm run dev`.

O arquivo `.env.local` nunca vai para o Git. Nunca use a chave **secret** no site.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Inicia o site em modo de desenvolvimento, acessível só neste computador |
| `npm run check` | Executa todas as verificações abaixo, na ordem |
| `npm run check:secrets` | Procura chaves e senhas conhecidas nos arquivos do Git |
| `npm run lint` | Verifica estilo e erros comuns |
| `npm run typecheck` | Verifica os tipos |
| `npm test` | Executa os testes automatizados |
| `npm run build` | Gera a versão de produção |
| `npm run simulate` | Gera o [relatório do simulador](docs/simulacao/relatorio.md) com dados fictícios |
| `node scripts/gerar-icones.mjs` | Gera de novo os ícones provisórios |
| `npm run chave` | Grava em `.env.local` a chave publishable copiada; recusa qualquer outra |

## Testes e qualidade

São 513 testes automatizados, que cobrem:

- **Motor de pontuação:** cálculo, revisões de eventos, arredondamento e regras inválidas.
- **Simulador:** dados sintéticos reproduzíveis e relatório.
- **Banco:** as migrações rodam do zero, e testes confirmam que uma conta não lê nem altera dados de outra.
- **Contas:** validação de formulários e proteção das páginas privadas.
- **Time e mercado:** cada regra da escalação, saldo que nunca fica negativo, e o banco recusando os mesmos casos que a tela; as trocas no campo e a lista de quem pode entrar em cada vaga.
- **Rodada e rankings:** a apuração do banco é comparada com o motor em TypeScript em rodadas sorteadas; prazos, histórico que não muda, rankings e isolamento das ligas; a tela mostra primeiro quem jogou e a posição do próprio time.
- **Administração:** papel, segundo fator, motivo obrigatório, registro imutável e travas de prazo em cada ação.
- **Página inicial e menu:** o texto acompanha o orçamento em vigor, e o menu marca a página atual e só aparece nas páginas do jogo.
- **Cores:** contraste mínimo de cada par nos temas claro e escuro, e o aviso de falta de internet com as mesmas cores.
- **Cabeçalhos de segurança:** valem em todas as páginas e são mais rígidos em produção.
- **Site instalável:** ícones, manifesto e a garantia de que só o aviso de falta de internet fica no aparelho.
- **Segredos:** a verificação detecta chaves de exemplo plantadas de propósito.

O GitHub Actions executa as cinco verificações em paralelo a cada envio para `main` e em cada pull request.

## Motor de pontuação e simulador

O regulamento v1 foi aprovado em 20/12/2026 e está no [Regulamento](docs/03-regulamento.md). O simulador compara propostas com 10 temporadas fictícias e mostra, por posição, médias, distribuição e a origem dos pontos. O relatório gerado está em [docs/simulacao/relatorio.md](docs/simulacao/relatorio.md).

## Estrutura do projeto

| Caminho | Conteúdo |
|---|---|
| `src/app/` | Telas (cadastro, entrar, perfil, aceite, termos, meu time, pontos, ranking, ligas, autenticador e administração) e ações do servidor |
| `src/components/` | Componentes de formulário e de página |
| `src/lib/` | Sessão, validações e acesso ao Supabase |
| `src/domain/scoring/` | Motor de pontuação, regulamento v1, pontos da escalação e rótulos |
| `src/domain/lineup/` | Regras da escalação: formações, orçamento, reservas e capitão |
| `src/simulation/` | Dados fictícios e simulador; o jogo não importa nada daqui |
| `src/config/` | Configurações, como o nome provisório |
| `src/proxy.ts` | Renova a sessão e protege as páginas privadas |
| `public/` | Ícones e aviso de falta de internet |
| `supabase/migrations/` | Tabelas, permissões por linha, gatilhos, gravação da escalação, apuração, rankings e ligas |
| `supabase/dados-ficticios/` | Dados fictícios para testes: mercado, tabela de jogos e resultado de rodadas |
| `tests/` | Testes automatizados |
| `scripts/` | Verificação de segredos, simulador, ícones e gravação da chave |
| `docs/` | Produto, arquitetura, segurança e decisões |
| `.github/workflows/` | Integração contínua |

## Roadmap

| Etapa | Entrega | Situação |
|---|---|---|
| 1. Base | Projeto, testes e documentação | Concluída |
| 2. Motor e simulador | Regras configuráveis, dados sintéticos e relatório | Concluída; pontuação aguarda decisão |
| 3. Contas e banco | Cadastro, senha, perfil, termos e tabelas | Ligada ao Supabase real e testada com duas contas |
| 4. Time e mercado | Escalação por rodada, formação, técnico, reservas e capitão | Implementada com dados fictícios |
| 5. Rodada e rankings | Fechamento, apuração, rankings e ligas | Implementada e aplicada no Supabase real |
| 6. Admin e PWA | Gestão de rodadas, reprocessamento e auditoria | Concluída e testada num celular |
| 7. Dados reais | Adaptador do provedor licenciado | Depende de contrato |
| 8. Beta fechado | Monitoramento, backup, exportação e exclusão de conta | Não iniciada |

Cada etapa só começa depois de aprovada e termina com testes e a lista de arquivos alterados.

## Decisões

- **Pendentes:** provedor de dados, nome, política de idade, prazo de correções da última rodada e valorização dos atletas. As regras de time, pontuação, rodada e ligas já foram decididas e estão no [Regulamento](docs/03-regulamento.md). Veja [Decisões pendentes](docs/decisoes-pendentes.md). Nenhum item dessa lista está aprovado.
- **Tomadas:** registradas em [docs/decisions/](docs/decisions/README.md), uma por arquivo.

## Documentação

1. [Visão do produto](docs/01-visao-produto.md)
2. [Requisitos](docs/02-requisitos.md)
3. [Regulamento: time, pontuação, rodada e ligas](docs/03-regulamento.md)
4. [Arquitetura](docs/04-arquitetura.md)
5. [Modelo de dados](docs/05-modelo-dados.md)
6. [Integração esportiva](docs/06-integracao-esportiva.md)
7. [Segurança e LGPD](docs/07-seguranca-lgpd.md)
8. [Roadmap](docs/08-roadmap.md)
9. [Configurar o Supabase](docs/configurar-supabase.md)
10. [Publicar na Vercel](docs/publicar-vercel.md)

## Como contribuir

As regras completas estão em [CLAUDE.md](CLAUDE.md). As principais:

- Trabalhe numa etapa por vez e só depois de aprovada.
- Não edite uma migração já aplicada; crie outra. Toda tabela nova precisa de permissão por linha e de teste.
- Registre decisões de arquitetura em `docs/decisions/`.
- Execute `npm run check` antes de enviar qualquer mudança.

## Licença

Código distribuído sob a [Apache License 2.0](LICENSE). Copyright 2026 Crystyanno; veja também o [NOTICE](NOTICE).

A licença vale só para o código deste repositório. Ela não autoriza o uso de marcas, nomes, escudos, fotos ou dados esportivos de terceiros, e o nome "Projeto Fantasy" é provisório.

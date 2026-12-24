# Configurar o Supabase

Não envie senhas nem chaves por chat e não as grave no repositório.

## 1. Criar o projeto

1. Crie uma conta em <https://supabase.com> e um projeto novo.
2. Escolha a região de São Paulo, se disponível.
3. Guarde a senha do banco em um gerenciador de senhas.

## 2. Criar as tabelas

Na pasta do projeto, execute um comando por vez. O primeiro abre o navegador para você entrar. Troque `ID_DO_PROJETO` pelo código que aparece no endereço do painel.

```
npx supabase@3.7.0 login
npx supabase@3.7.0 link --project-ref ID_DO_PROJETO
npx supabase@3.7.0 db push --remote
```

Também é possível colar cada arquivo de `supabase/migrations/`, em ordem, no **SQL Editor** do painel. Nesse caso, a ferramenta não sabe que eles já foram aplicados. Antes do próximo `db push`, registre isso uma vez:

```
npx supabase@3.7.0 migration repair --remote --status applied 20261217000100 20261217000200 20261218000100 20261220000100 20261222000100
```

> No projeto `fantasy-game`, os cinco arquivos foram aplicados pelo SQL Editor, o último em 22/12/2026. O registro acima ainda está pendente.

Para ter um mercado de teste, aplique depois `supabase/dados-ficticios/mercado.sql`, uma única vez. Ele não é uma migração: cria 20 clubes, 500 atletas e técnicos e os preços da rodada 1, todos fictícios, e abre o mercado dessa rodada. Se for aplicado de novo, ele para sem gravar nada.

## 3. Ligar o site

1. Copie `.env.example` para `.env.local`.
2. No painel, copie a URL do projeto para `.env.local`. Em **Project Settings → API Keys**, copie a chave **publishable** pelo ícone de copiar (o texto na tela aparece cortado) e execute `npm run chave`: ele grava a chave copiada e recusa qualquer outra. Não use a chave secreta.
3. Reinicie `npm run dev`.

## 4. Ajustar a autenticação no painel

Os nomes podem variar conforme a versão do painel.

| Ajuste | Valor |
|---|---|
| Site URL | `http://localhost:3000` |
| Redirect URLs | `http://localhost:3000/auth/confirm**` e, se houver versão online, `https://ENDERECO-DO-SITE/auth/confirm**` |
| Confirmação de e-mail | Ativada |
| Tamanho mínimo da senha | 8 |
| Exigir login recente para trocar a senha | Ativado |
| Permitir novos cadastros | Só durante os testes, até o beta |

## 5. Conferir

Use um e-mail que seja membro da equipe do projeto, porque o serviço padrão só envia para eles, com limite de 2 mensagens por hora.

1. Crie uma conta e abra o link recebido no mesmo navegador.
2. Altere o nome no perfil, saia e entre de novo.
3. Peça uma nova senha e troque-a.
4. Crie uma segunda conta e confirme que cada uma vê só o próprio perfil.

## 6. Definir quem administra

1. Entre no site com a conta que vai administrar e abra **Perfil → Autenticador**.
2. Leia o código QR com um aplicativo autenticador e confirme o número de 6 dígitos.
3. No **SQL Editor**, execute o comando abaixo, trocando pelo e-mail da conta. Não grave o e-mail no repositório.

```sql
select private.grant_admin('E-MAIL DA CONTA');
```

4. No perfil, abra **Administração**.

Para retirar o papel, apague a linha da conta em `private.admins`. A concessão e a retirada ficam no registro de ações.

Antes de abrir a outras pessoas, resolva as [pendências das contas](07-seguranca-lgpd.md).

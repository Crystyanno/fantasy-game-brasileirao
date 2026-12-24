# Segurança, privacidade e conformidade

Lista de trabalho. Não substitui parecer jurídico.

## Segurança

| Risco | Controle previsto | Etapa |
|---|---|---|
| Segredo no repositório | `.gitignore`, verificação automática e chaves só no servidor | 1 |
| Acesso a dados de outro usuário | Permissões por linha no banco, com testes | 3 |
| Contas falsas e robôs | Verificação de e-mail e limite de requisições | 3 |
| Saldo negativo ou compra duplicada | Transação atômica e chave de idempotência | 4 |
| Escalação após o prazo | Horário validado no banco | 5 |
| Site exibido dentro de outro ou script de fora | Cabeçalhos de segurança | 6 |
| Abuso do painel | Papéis, segundo fator, confirmação e auditoria | 6 |
| Perda de dados | Backup com teste de restauração | 8 |

## Pendências das contas antes do beta

- Configurar um serviço de e-mail próprio. O padrão do Supabase só envia para membros da equipe, com limite de 2 mensagens por hora.
- Encaminhar o IP do usuário ao Supabase. Hoje os limites de tentativas são contados pelo IP do servidor, e um abuso poderia afetar todos.
- Avaliar proteção contra robôs no cadastro.
- Criar exportação e exclusão de conta. O banco já apaga perfil e aceites junto com a conta.
- Publicar os textos definitivos de termos e privacidade. Os atuais são rascunhos.
- Definir a política de idade. O cadastro ainda não pergunta nem verifica a idade, então deve ficar fechado ao público.

## Cabeçalhos do site

Todas as respostas levam os cabeçalhos de `src/config/security-headers.ts`: outro site não pode exibir o nosso, scripts de outros endereços são recusados e, em produção, o navegador passa a exigir HTTPS. Scripts embutidos na página ainda são aceitos, porque as páginas são geradas em parte antes da requisição. Rever antes do beta se vale trocar isso por uma política mais rígida.

## Aparelho do participante

O site instalado guarda no aparelho só o aviso de falta de internet ([decisão 0010](decisions/0010-site-instalavel.md)). Os cookies da sessão são os mesmos do navegador.

## LGPD

- Coletar somente o necessário: nome ou apelido, e-mail e a informação exigida para a idade.
- Definir base legal, prazos de retenção e o canal do titular.
- Permitir exportação e exclusão da conta, preservando rankings de forma anônima.
- Mapear operadores e transferências internacionais, como Vercel e Supabase.
- Preparar um plano de resposta a incidentes.

## Questões para o advogado

1. O projeto se enquadra no artigo 49 da Lei 14.790/2023? A MP 1.394/2026 alterou essa lei e ainda tramitava em 17/12/2026.
2. É permitido usar nomes de atletas e clubes sem licença própria?
3. Quais obrigações do ECA Digital (Lei 15.211/2025) se aplicam, inclusive sobre verificação de idade?
4. Termos de uso, política de privacidade e contratos com operadores.

Até haver parecer, a sugestão é um beta somente para adultos convidados.

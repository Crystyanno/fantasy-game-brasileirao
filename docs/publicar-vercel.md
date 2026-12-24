# Publicar na Vercel

Guia da versão de teste. O plano gratuito (Hobby) só permite uso pessoal ou não comercial; o lançamento exige um plano pago ou outra hospedagem.

> Desde 24/12/2026 há uma versão de teste online, fechada pelo login da Vercel. Ela usa o mesmo banco do site local, com dados fictícios.

Siga a ordem: o site só recebe o banco depois de fechado.

1. **Importar.** Em *Add New → Project*, escolha este repositório e publique **sem variáveis**. Não adicione a integração do Supabase.
2. **Fechar.** Em *Settings → Deployment Protection*, ligue *Vercel Authentication* para **All Deployments**. A opção padrão deixa o endereço principal aberto. Confira numa janela anônima.
3. **Região.** Em *Settings → Functions*, escolha São Paulo (`gru1`).
4. **Variáveis.** Em *Settings → Environment Variables*, adicione só para *Production*:

   | Nome | Valor |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto, começando com `https://` e terminando em `.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave **publishable**; nunca a secreta |
   | `NEXT_PUBLIC_SITE_URL` | Endereço do site, com `https://` |

5. **Supabase.** Inclua `https://ENDERECO-DO-SITE/auth/confirm**` em *Redirect URLs*.
6. **Publicar de novo.** Mudanças de variáveis só valem depois de um *Redeploy*.

A partir daí, cada envio para `main` publica sozinho. Uma migração nova deve ser aplicada no banco **antes** do envio do código que depende dela.

Se aparecer "Algo deu errado", veja a mensagem em *Logs*. `Invalid supabaseUrl` indica valor errado em `NEXT_PUBLIC_SUPABASE_URL`.

Antes de abrir ao público, resolva as [pendências das contas](07-seguranca-lgpd.md).

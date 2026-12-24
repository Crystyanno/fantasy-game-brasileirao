# 0010: Site instalável, sem guardar dados no aparelho

**Situação:** aceita em 24/12/2026, na Etapa 6.

## Contexto

O jogo deve poder ser instalado no celular (RF10) sem um aplicativo de loja. Guardar páginas no aparelho deixaria o site abrir sem internet, mas também deixaria nele o time, o nome e as ligas de quem usou, e poderia mostrar saldo, prazo ou pontos antigos como se fossem atuais.

## Decisão

- **Só o aviso fica no aparelho.** `public/sw.js` guarda uma única página, `sem-internet.html`. Tudo o mais vem sempre da rede.
- **Só age na abertura de páginas.** Dados, imagens e envios não passam por ele.
- **Sem notificações** e sem pedir nenhuma permissão.
- **Nome e ícone provisórios.** O ícone é um campo desenhado por `scripts/gerar-icones.mjs`, sem marca. O nome fica em `src/config/site.ts` e no aviso.
- **Sem biblioteca extra.** O arquivo é pequeno e escrito à mão.
- **Manifesto em `/app.webmanifest`.** O arquivo especial do Next.js não permite pedir o manifesto com cookies, e o site de teste fica atrás do login da Vercel.

## Consequências

- Sem internet, o jogo não abre: aparece o aviso.
- A instalação exige HTTPS; a exceção é `localhost`.
- Quando a marca for escolhida, troque o nome, o ícone e o aviso. Quem já instalou pode continuar vendo o nome antigo por um tempo.
- Ao mudar o aviso, mude também o número em `CACHE`, no `sw.js`.

# Integração de dados esportivos

**Situação:** nenhum provedor contratado. Usar somente dados sintéticos, com clubes e atletas fictícios.

## Condição para a Etapa 7

Só começar com confirmação por escrito do provedor sobre:

1. Série A com estatísticas por jogador e por partida: gols, assistências, desarmes, finalizações, defesas, pênaltis, cartões e minutos jogados.
2. Uso comercial em um fantasy game público.
3. Permissão para armazenar eventos e histórico, inclusive após o fim do contrato.
4. Permissão para exibir estatísticas e nomes aos usuários.
5. Como as correções são publicadas e se os identificadores são estáveis.
6. Preço, limites de uso, suporte e disponibilidade.

## Levantamento inicial (17/12/2026)

| Provedor | O que foi encontrado | Falta confirmar |
|---|---|---|
| Sportmonks | Tem [página do Brasileirão](https://www.sportmonks.com/football-api/brasileirao-api/) e documenta [desarmes e defesas por jogador](https://docs.sportmonks.com/v3/definitions/types/statistics/player-statistics). Os [termos](https://www.sportmonks.com/terms-of-service/) proíbem armazenar e distribuir dados sem consentimento por escrito e não garantem direitos sobre escudos e fotos. [Planos](https://www.sportmonks.com/football-api/plans-pricing/) a partir de €29 por mês, sem impostos. | Estatísticas por partida na Série A, licença para fantasy e armazenamento |
| API-Football | O site bloqueou a consulta automática | Tudo, inclusive termos e preços |
| Terceiro provedor | Ainda não escolhido | Tudo |

## Escudos, fotos e nomes

O MVP não usa escudos nem fotos. O uso de nomes de atletas e clubes depende de parecer jurídico.

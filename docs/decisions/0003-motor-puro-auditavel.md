# 0003: Motor de pontuação isolado e auditável

**Situação:** aceita em 17/12/2026, com a aprovação do plano.

## Contexto

As regras ainda vão mudar, e o provedor pode corrigir estatísticas depois da partida.

## Decisão

O motor será TypeScript puro, sem acesso a banco, rede ou relógio. Ele recebe eventos e uma versão do regulamento e devolve os pontos com a origem de cada um.

## Consequências

- As mesmas entradas produzem sempre o mesmo resultado.
- Valores ficam na configuração do regulamento, não espalhados pelo código.
- Correções geram uma nova revisão e preservam a anterior.
- O mesmo motor serve ao simulador, ao site e ao futuro app.

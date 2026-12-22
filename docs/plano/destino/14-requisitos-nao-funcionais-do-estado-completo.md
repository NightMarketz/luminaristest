---
tipo: "destino"
secao_sdd: "§14"
titulo: "Requisitos não funcionais do estado completo"
---
# §14 Requisitos não funcionais do estado completo

Os alvos com número foram aprovados em 22/12/2026 ([[D-2026-12-22-LIDER-DE-MERCADO]]). **Nenhum foi medido ainda.** Um alvo só
vira "atendido" com a medição colada no PR que o entrega. BRIEF novo cita daqui o número que vale para ele.

| Requisito | Alvo |
|---|---|
| Exatidão monetária | Centavo inteiro, igualdade exata, zero epsilon; Σ subrazão = saldo GL verificado por reconcile |
| Integridade | Constraint de banco para idempotência; gate in-tx para invariante mutável; trilha verificável por hash |
| Disponibilidade | Emissão fiscal com contingência e reenvio; indisponibilidade de terceiro nunca bloqueia a venda |
| Desempenho, lista | p95 ≤ 500 ms no servidor para uma página de lista, com 50 mil lançamentos no tenant |
| Desempenho, relatório | p95 ≤ 3 s para balancete, DRE e BP de um mês, com 50 mil lançamentos no tenant |
| Desempenho, ECD | Arquivo anual gerado em ≤ 60 s com 100 mil partidas |
| Recuperação | Backup diário com restauração testada; perda máxima de 24 h de dado; sistema de volta em até 4 h; exportação completa pelo dono |
| Telas críticas (venda, receber, pagar) | Usáveis a 375 px de largura e só pelo teclado; WCAG 2.2 nível AA |
| Estados de tela | Toda tela que lê do servidor mostra quatro estados: vazio, carregando, erro com "tentar de novo" e sem permissão |
| Observabilidade | Log de erro agregado (hoje NDJSON local); alerta remoto só com produção existente |
| Evolução | Migração versionada com smoke-gate sobre dado real; mudança fiscal como dado com vigência |

## Como medir

- **Volume de referência:** 50 mil lançamentos cobrem um ano de um salão de um caixa pela conta 30 vendas por dia × 4
  lançamentos × 300 dias = 36 mil. É estimativa, sem dado de cliente; rever com o 1º cliente em produção.
- **Lista e relatório:** 20 chamadas seguidas, uma por vez, contra o build de produção na máquina do deploy, com o banco
  semeado no volume acima. O p95 é o 19º valor em ordem crescente.
- **Recuperação:** cronometrar do início da restauração até o login funcionar, pelo roteiro `scripts/deploy/README.md`.
- **Telas:** teste automatizado a 375 px e percurso só com Tab, Shift+Tab, Enter e Esc.

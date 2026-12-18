---
id: "D-2026-12-18-LEITURA-BARATA"
tipo: "decisao"
dominio: "plataforma"
titulo: "Leitura barata: codebase-memory primeiro para achar código, contexto novo por PR, Haiku só para achar e saída de comando com teto"
estado: "decided"
autorizacao: "dono, chat, 2026-12-18, relatado pelo Maestro: 'Sim, faça dessa forma' (o plano de leitura) e 'Pode fazer essa mudança, é uma exceção à pauisa' (este PR). Não autoriza merge"
atualizado: "2026-12-18"
---
# D-2026-12-18-LEITURA-BARATA

**Estado:** `decided`  
**Autorização:** dono, chat, 18/12/2026, relatado pelo Maestro. Não autoriza merge.

## Resposta do dono (literal)

> "Sim, faça dessa forma"

> "Pode fazer essa mudança, é uma exceção à pauisa"

A primeira responde ao plano de leitura de cinco itens; a segunda libera este PR durante a pausa.

## Medição (17 e 18/12/2026)

- Entre 85% e 92% das chamadas dos engenheiros e do revisor eram leitura.
- Nenhum agente usou o codebase-memory nem subagente em Haiku. O índice estava 125 commits atrás da `main`.
- No #1693, as funções mudadas somam 19 mil caracteres; os mesmos arquivos inteiros, 103 mil.

## Decisão

1. **Contexto novo por PR**, na revisão e na implementação.
2. **PR se lê pelas funções mudadas**, não pelo arquivo inteiro.
3. **Codebase-memory primeiro para achar código.** Grep quando ele não achar ou para texto literal. `[CBM-001]` continua: o
   grafo localiza, não prova.
4. **Haiku só acha**, nunca julga.
5. **Nenhum comando devolve mais de ~8 mil caracteres sem filtro.**

## O que muda

Troca só o ponto "cbm deixa de ser obrigatório" (MR-3) da [[D-2026-11-10-METODO-FABLE-5-2]]. O resto dela continua.

Economia não dispensa prova: quem revisa ou muda código lê tudo o que a conclusão exigir.

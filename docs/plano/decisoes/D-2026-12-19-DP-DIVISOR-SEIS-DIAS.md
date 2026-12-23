---
id: "D-2026-12-19-DP-DIVISOR-SEIS-DIAS"
tipo: "decisao"
dominio: "pessoal"
titulo: "DP (nó PES-4): o divisor do salário-hora volta à semana de seis dias (200/210) — substitui a F-DPF-1 neste ponto"
estado: "decided"
autorizacao: "dono, chat com o Maestro, 2026-12-19: \"executa o divisor\" — cobre só a troca da linha FOLHA_REGRA/SALARIO_HORA_DIVISOR; não libera outro item da folha"
atualizado: "2026-12-19"
---
# D-2026-12-19-DP-DIVISOR-SEIS-DIAS — divisor do salário-hora 200/210 (nó PES-4), 19/12/2026

**Estado:** `decided`. **Autorização:** dono, chat com o Maestro, 19/12/2026: *"executa o divisor"* (relatada pelo
Maestro). Nó: [[PES-4]]. A pausa continua para o resto da folha.

## Decisão

A linha `FOLHA_REGRA`/`SALARIO_HORA_DIVISOR` vale `SEMANA_SEIS_DIAS` desde 16/12/2026: minutos semanais ÷ 6 × 30.

| Jornada em 5 dias | Antes (pela escala) | Agora (semana de seis dias) |
|---|---|---|
| 40 h por semana | 240 | **200** |
| 42 h por semana | 252 | **210** |

Com 44 h em 6 dias, as duas formas dão 220. Substitui, só neste ponto, a F-DPF-1 de [[D-2026-11-06-DP-BRIEF-F2]].

## O que sustenta e o que falta

- É **decisão do dono**. A forma é a da Súmula 431 do TST (divisor 200 para 40 h). Pela letra do CLT art. 64, com 8 h por
  dia, o número seria 240: a divergência está no dossiê `pesquisas-legais/brief-pes4-f2-contador/relatorio.md` §1.
- **Nenhum contador com CRC assinou.** A pergunta segue aberta no §5 do
  [`BE-INCR-DP-F2-brief.md`](../../accounting/BE-INCR-DP-F2-brief.md). Resposta diferente entra como linha nova, sem código.

## Como foi aplicada

- **Vigência:** 16/12/2026, a mesma da linha substituída. O sistema ainda não tem tabela de folha calculada, então não há
  folha fechada que mude.
- **Dado:** linha nova `dp-regra-divisor-2026-v2` com `supersedesId` da antiga, que fica na base (linha publicada não se
  edita). Migração `20261224120000_legal_parameters_dp_divisor_seis_dias`.
- **Código:** nenhuma mudança de cálculo; as duas formas já existiam em `divisorHoras`.

---
name: harness-governanca
description: Instala a governança do próprio harness — decisões registradas (cédula de decisão do dono), mapa regra→enforcement que declara o gap de cada regra, auditoria mecânica do harness (config válida, deny, agentes, gates, doc que cita script inexistente) e plano de evolução de nível. Use para impedir que o harness apodreça, ao fechar uma instalação, ou periodicamente (reauditoria). Triggers "audita o harness", "o harness está em dia?", "mapa de regras", "registrar decisão", "evoluir de N1 para N2", "doc cita script que não existe".
---

# harness-governanca (camada L15)

Harness sem auditoria apodrece: regra nova sem gate, doc que cita script removido, corte de DoR para trás. `<H>` = pasta `_harness`.

## Entradas do config
Tudo (a auditoria lê o config inteiro). Em especial `fluxo.nivel`, `decisoes.*`, `convencoes.limite_raiz_linhas`, `ci_cd.branch_protection.checks_obrigatorios`.

## Passos
1. **Decisões**: `renderizar` `decisao.md.tpl` → `docs/plano/decisoes/D-AAAA-MM-DD-<SLUG>.md` (ou `docs/adr/` se o projeto já usa ADR — **um** lugar só). Cada decisão do dono (nível, fork, exceção) ganha uma cédula com **data, autor, opções vistas, escolha, revogação possível**. Decisão que revoga outra cita o id.
2. **Mapa regra → enforcement** (`docs/operating-manual/MAPA-REGRA-ENFORCEMENT.md`, N1+): uma linha por regra do `CLAUDE.md`:
   `regra · onde está escrita · enforcement (comando/gate/hook/deny, ou nenhum) · quem falha · gap declarado`. Regra com `enforcement: nenhum` é **lacuna** (`classe=debito|gate`), não segredo.
   Esta tabela é o que separa "o harness garante" de "o harness pede". O relatório final da orquestradora a resume.
3. **Auditoria mecânica**: `node <H>/bin/auditar-harness.mjs --raiz .` (copie para `scripts/auditar-harness.mjs` em N1+ e chame do CI Governance). Checagens: A01 config válida · A02 `CLAUDE.md` ≤ teto · A03 `deny` cobre `settings.json` + `defaultMode` ·
   A04 4 agentes com `model:` (revisor com `tools:`) · A05 gates exigidos pelo nível · A06 `dor_corte` é commit real · A07 doc não cita script inexistente · A08 mapa existe · A09 checks obrigatórios existem no CI.
   Exit 0 = tudo OK · 1 = falha · 2 = config ilegível. **Cada FALHA diz o arquivo.**
4. **Gate de auditoria no CI** (Governance): `node scripts/auditar-harness.mjs` — sem `|| true`. Finding aceito pelo dono vira linha em `decisoes.escolhas_tomadas` e **exceção explícita** na auditoria, não um gate desligado.
5. **Reauditoria periódica**: lacuna recorrente `classe=gate` ("auditar harness") a cada 30 dias ou a cada 20 PRs. Mude `fluxo.nivel` **só** com decisão do dono (nunca por inércia).
6. **Evolução de nível**: `motor-de-decisao.md §1`. Subir N0→N1: instale `papeis-sessoes`, `dor-brief`, `lacunas`, `revisao-merge` (REVIEW + revisor), mapa; `dor_corte` = commit de hoje. N1→N2: `classe-risco`, `execucao-isolada`, tabela de merge. N2→N3: `turnos`.
   **Descer** nível é possível, mas apaga enforcement: precisa de decisão registrada.
7. **Aposentadoria**: regra sem uso há 90 dias ou gate sem falha há 90 dias → revisar (gate que nunca falha pode estar cego: refaça a prova de vida).
8. **Limites anti-laço**: aparato de auditoria novo entra como **nó do plano**, nunca como reação a um incidente na mesma sessão; gate ou revisor novo exige BRIEF.

## Saída
`docs/plano/decisoes/*.md`, `MAPA-REGRA-ENFORCEMENT.md`, job de auditoria no CI, plano de evolução no relatório.

## Verificação (binária)
- [ ] `node <H>/bin/auditar-harness.mjs --raiz .` → exit 0, ou cada FALHA está listada em `decisoes` com motivo.
- [ ] Prova de vida: **sabote** (remova o `deny` de `settings.json` numa cópia) e confirme que a auditoria sai **1** `[V]`.
- [ ] O mapa tem **uma linha por regra** do `CLAUDE.md` (contagem de regras = contagem de linhas).
- [ ] Nenhum doc em `docs/operating-manual/` cita `scripts/<x>` inexistente (A07).
- [ ] O job de auditoria no CI não tem `|| true`.

## Lacunas
Toda linha `enforcement: nenhum` do mapa; findings aceitos; regra duplicada em dois docs (fonte única?) → `classe=debito`, `dominio=engenharia`, `deteccao=silencioso` (é exatamente o que a auditoria deve tornar ruidoso).

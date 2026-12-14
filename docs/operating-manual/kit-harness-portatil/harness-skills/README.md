# Pacote de skills do harness (instalável)

Transforma o kit de docs (`../00..06-*.md`) em **skills** que uma **orquestradora** executa: ela descobre o projeto, entrevista o dono só no que não se detecta, decide, grava `harness.config.json` e despacha as skills de camada. Nada é aplicado sem o "sim" do dono.

## Instalar

```powershell
# simulação (lista o que copiaria); acrescente --aplicar para copiar
node instalar.mjs --alvo C:\caminho\do\projeto
node instalar.mjs --alvo C:\caminho\do\projeto --aplicar
# ou para todo projeto do usuário
node instalar.mjs --global --aplicar
```

Depois, numa sessão do projeto: **`/harness-orquestradora`**.
`instalar.mjs` nunca cria `scripts/` e nunca sobrescreve sem `--forcar`. Os gates vão para `scripts/` só pelo `_harness/bin/instalar-gates.mjs --alvo . --nivel N1 --aplicar`, que a orquestradora chama (N0 não instala gate algum).

## As 13 skills

| Skill | O que faz |
|---|---|
| `harness-orquestradora` | Fluxo: pré-voo → descobrir → entrevistar → decidir → gravar e validar o config → resumo e "sim" → despachar → auditar → relatório |
| `harness-descoberta` | Lê arquivos e detecta stack e estado de governança (sem executar nada do projeto) |
| `harness-contexto` | `CLAUDE.md` raiz enxuto + `settings.json` (permissões e freio protegido) |
| `harness-arquitetura` | Camadas, fronteiras entre tecnologias, bloco STOP, contrato de arquitetura |
| `harness-ci-cd` | Workflow GitHub Actions ou GitLab CI (governança, qualidade, segurança), hook pre-push |
| `harness-papeis-sessoes` | 4 agentes e as sessões de trabalho, com modelo por papel |
| `harness-dor-brief` | DoR e BRIEF; `dor-gate` mecânico |
| `harness-lacunas` | Fila de lacunas com matriz de eixos e prioridade derivada |
| `harness-revisao-merge` | `REVIEW.md`, revisor independente, `classe-risco` |
| `harness-execucao-isolada` | Worktree por tarefa e vagas pesadas (`heavy-slot`) |
| `harness-turnos` | Maestro e janelas de revisão agendadas (N3) |
| `harness-humano-economia` | Gates humanos com runbook, economia de tokens |
| `harness-governanca` | Decisões registradas, mapa regra→enforcement, auditoria do próprio harness |

(a orquestradora + 12 de camada.)

## Níveis

N0 só regras e CI · N1 + DoR, lacunas, agentes, revisor · N2 + classe-risco, heavy-slot, worktree · N3 + maestro e turnos. Suba só quando o nível anterior falhou de um jeito que o próximo pega (`../00-LEIA-ME.md` §3).

## Mecânico × regra escrita

- **Mecânico (testado):** validação e derivação do config (`validar-config.mjs`), renderização dos templates (falha em placeholder sem valor), detector de stack, instalação das skills e dos gates, auditoria A01–A09 com prova de sabotagem, `dor-gate`, `lacunas`, `classe-risco`, `heavy-slot`.
- **Só regra escrita:** a conduta que as skills descrevem para o modelo (entrevista, decisão, despacho). Quem garante é o hábito do dono e a auditoria, não um script.

## Alterações sobre os gates originais do Luminaris (marcadas `[harness-kit]`)

- `dor-gate`: corte e mínimo de critérios vêm do config (`dor_corte`, `dor_min_criterios`).
- `lacunas.mjs` (v10): 5 alterações (domínio vindo do config, matriz obrigatória, dados fora do git status, entre outras).
- `heavy-slot`: número de vagas lido do config (`vagas_pesadas`); variável de ambiente vence.
- `dor-gate.test`: caso G-25 portátil.
- `classe-risco`: **novo**, genérico, com `red_paths` do config.

## Bugs achados e corrigidos durante a construção

Import ESM de caminho absoluto no Windows; escape de heredoc que quebrava scripts; prioridade P0 errada na skill de lacunas; `heavy-slot` ignorando o config; detector confundindo "teste"/"arq"; layout de instalação sem os gates embarcados; `CLAUDE.md` gerado em N0 citando `scripts/lacunas.mjs` inexistente (agora a linha de lacunas e o bloco de merge dependem do nível).

## Testes

```powershell
node --test harness.test.mjs   # 23 testes (H-1 … H-20)
```

Sempre que os docs-fonte do kit mudarem, recopie: `cp ../0*.md _harness/references/kit/` (o teste H-20 confere).

## Limites (não verificado ou grau [P])

- O fluxo conversacional da orquestradora é executado por modelo; não há teste automático dele.
- Comandos de `presets-stack.md` são plausíveis [P], não rodados em projeto real de cada stack.
- Versões de Actions no template de CI não foram conferidas contra o registro; o job de CI nunca rodou num repositório real.
- `sincronizar` só cobre GitHub.
- `instalar --global` só foi simulado.
- Proteção de branch e agendamento (N3) nunca foram executados.
- Herdado do Luminaris: prefixo `LUMINARIS_HEAVY_*` e a pasta de travas `luminaris-heavy-slots` no `heavy-slot`; fallback do corte do `dor-gate` para um sha do Luminaris quando o config não traz `dor_corte`.

# Motor de decisão — respostas → configuração

Regras determinísticas que a orquestradora aplica **depois** de descobrir e perguntar. Sem julgamento escondido: cada regra cita o campo de entrada e o de saída.
Quando duas regras divergem, vale a **mais cautelosa**. Toda regra aplicada é listada no resumo final ("porque X, escolhi Y").

## 1. Nível de adoção (`fluxo.nivel`)

Parte da escolha do dono (H1); a regra só **sobe** o piso, nunca desce sem confirmação.

| Condição | Piso |
|---|---|
| `risco.criticidade = regulada` | N2 |
| `risco.criticidade = alta` **e** `risco.irreversiveis` não vazio | N2 |
| `risco.criticidade = alta` | N1 |
| `capacidade.humanos ≥ 3` ou `agentes_simultaneos ≥ 3` | N1 (alguém precisa coordenar) |
| `projeto.fase = novo` | N0 → N1 em 1 mês (a skill agenda lembrete como lacuna `feature`) |
| Nenhum dos acima | N0 |

Conteúdo por nível (o instalador copia só o que o nível pede):

| Camada | N0 | N1 | N2 | N3 |
|---|---|---|---|---|
| CLAUDE.md raiz + deny + STOP | ✔ | ✔ | ✔ | ✔ |
| Arquitetura verificada + gates rápidos | ✔ | ✔ | ✔ | ✔ |
| CI (Governance + Quality) | ✔ | ✔ | ✔ | ✔ |
| Agentes (4) + DoR + `dor-gate` + lacunas | — | ✔ | ✔ | ✔ |
| Revisor independente + REVIEW.md + hook pre-push | — | ✔ | ✔ | ✔ |
| `classe-risco` + merge por tabela + execução isolada (`heavy-slot`, worktree) | — | — | ✔ | ✔ |
| Maestro + janelas de revisão + passagem de turno + branch longa | — | — | — | ✔ |
| Governança (decisões, mapa regra→enforcement, auditoria periódica) | resumo | ✔ | ✔ | ✔ |

## 2. Caminhos vermelhos (`red_paths[]`)

Entrada: pastas detectadas × `risco`. A skill propõe e **mostra a lista inteira** ao dono.
Candidatos (só entram se a pasta/arquivo existir):

| Padrão de caminho | `motivo` | `lote` |
|---|---|---|
| `**/auth/**`, `**/middleware/auth*`, `**/security/**` | autenticação/autorização | sempre |
| `**/billing/**`, `**/payment*/**`, `**/checkout/**` | dinheiro | sempre |
| `**/migrations/**`, `prisma/schema.prisma`, `alembic/**`, `db/migrate/**` | schema/migração | sempre |
| `.github/**`, `.gitlab-ci.yml`, `Dockerfile*`, `infra/**`, `terraform/**` | CI/infra | sempre |
| `.claude/**`, `**/CLAUDE.md`, `AGENTS.md` | regra de agente | sempre |
| `docs/adr/**`, `docs/decisoes/**` | decisão registrada | sempre (`texto: true`) |
| diretório do domínio regulado (ex.: `fiscal/`, `accounting/`, `clinical/`) | oráculo externo | sempre |

`texto: true` = só texto (`.md`): exige revisão humana mas **dispensa o revisor independente**.
Regra: se `risco.oraculo.tipo = nenhum`, nenhum caminho recebe `lote: nao` (sem oráculo não há PASS que mereça merge automático).

## 3. Modelos por papel (`capacidade.modelos`)

| Papel | Escolha | Racional |
|---|---|---|
| planejador | o mais forte | erro de plano custa todas as fases |
| implementador | o médio | volume; o gate pega o resto |
| revisor-independente | o mais forte | precisa achar o que o implementador não viu; **modelo ≠ do implementador** quando possível |
| classificador e leitura/busca | o menor | tarefa de rótulo |

Se o dono só tem um modelo: todos iguais, e a skill anota o risco ("revisão sem diversidade de modelo") em `decisoes.escolhas_tomadas` e **aumenta** `max_rodadas` para 3 se estava em 2.

## 4. CI — o que entra e o que bloqueia

1. Governance (sempre, N1+): `dor-gate`, `auditar-harness`, teto do `CLAUDE.md`.
2. Quality (sempre): `TYPECHECK_CMD`, `CHECK_ARCH_CMD`, teste completo (`TESTE_COMPLETO_CMD`).
3. Security: ligado se `risco.dados_sensiveis` **ou** `criticidade ≥ alta` **ou** o detector achou ferramenta SAST. Caso contrário, só segredos + dependências (barato).
4. `checks_obrigatorios` = os jobs acima que existem; **nunca** exija um job que o CI não define (a auditoria A09 acusa).
5. `aprovacoes`: 0 se há revisor independente e `risco ≤ media`; senão 1.
6. Deploy automático só se `criticidade ∈ {baixa, media}` **e** há rollback testado; senão manual.

## 5. Teto do `CLAUDE.md` e do que fica fora

`limite_raiz_linhas` (padrão 120). O raiz leva: índice dos docs, STOP, gates rápidos, regras que valem **sempre**. Tudo o mais vai para
`docs/operating-manual/` com um ponteiro. Se o conteúdo gerado passar do teto, a skill move seções para `CLAUDE-RAIZ-DETALHE.md` (nunca corta regra).

## 6. Lacunas (`fluxo.lacunas`)

- `dominios`: do negócio (A/C), 4–8 itens; sempre inclui `engenharia`.
- `dominio_critico`: o domínio onde o erro é irreversível ou regulado; é o que entra na meta com prioridade P2 (`ehMeta`).
- `prazos_dias`: P0=1, P1=7, P2=30 (padrão do kit; dono pode apertar).
- `teto_despachos`=3, `teto_sessoes_dia`=`capacidade.max_sessoes_dia`, `limite_lote`=5, `prazo_posse_h`=12.

## 7. Itens que a skill **nunca** decide sozinha (sempre pergunta)

1. Aceitar `criticidade` menor que a detectada (ex.: dono diz `baixa`, mas há `payment/`).
2. Remover um caminho vermelho proposto.
3. Ligar merge automático.
4. Deploy automático.
5. Executar `gh api` / alterar proteção de branch / criar segredo no CI.
6. Sobrescrever arquivo existente (`CLAUDE.md`, `settings.json`, workflow): sempre `--forcar` explícito + diff mostrado.
7. Mudar `dor_corte` (só o dono, e só para frente).

## 8. Critério de "configurado"

`validar-config` exit 0 **e** `renderizar` de todos os templates do nível sem placeholder pendente **e** `auditar-harness` exit 0 (ou findings listados e aceitos em `decisoes`).
Fora disso a orquestradora diz "parcial" e lista o que falta; não declara pronto.

---
id: "D-2026-10-23-IRRF-DISTRIBUICAO-LACUNAS"
tipo: "decisao"
dominio: "fiscal"
titulo: "IRRF-DISTRIBUICAO PR-2..PR-4: 6 lacunas de spec decididas (saldo de lucro, limite do JCP, crédito/TJLP, JCP pago, 409 da confirmação, Parte A)"
estado: "decided"
autorizacao: "dono, questionário na sessão de feature, 2026-10-23 (as 6 recomendadas, em duas rodadas); executa: dono, chat, 2026-10-23, \"Executa todas\""
atualizado: "2026-12-23"
---
# D-2026-10-23-IRRF-DISTRIBUICAO-LACUNAS — lacunas de spec do PR-2 ao PR-4

**Estado:** `decided`. **Autorização:** dono, questionário de 2026-10-23 na sessão de feature. Nó: [[IRRF-DISTRIBUICAO]].
BRIEF: [`BE-INCR-IRRF-DISTRIBUICAO-brief.md`](../../accounting/BE-INCR-IRRF-DISTRIBUICAO-brief.md). Forks anteriores:
[[D-2026-10-17-IRRF-DISTRIBUICAO-FORKS]].

## Cédulas

| # | Item do BRIEF | Lacuna | Escolha do dono (literal) | Recomendação | Diverge? |
|---|---|---|---|---|---|
| L-IRD-1 | 18 | Quais contas formam o "saldo de lucros acumulados + reservas de lucros" do aviso | "Plano padrão (Recomendado)" | idem | não |
| L-IRD-2 | 25 | Data do saldo no limite de 50% de lucros acumulados + reservas (IN 1.700 art. 75 § 2º II não fixa) | "Início do período (Recomendado)" | idem | não |
| L-IRD-3 | 22–24 | `dataCredito` fora do período e até quando a TJLP é exigida | "Dentro, TJLP até crédito (Recomendado)" | idem | não |
| L-IRD-4 | 30 | Como detectar "JCP pago (passivo já baixado)" no cancelamento | "Débito após o crédito (Recomendado)" | idem | não |
| L-IRD-5 | 27 | O 409 da confirmação compara o recálculo com o quê | "Hash da prévia (Recomendado)" | idem | não |
| L-IRD-6 | 29 | IND_RELACAO e conta das linhas da Parte A (o M312 exige relação contábil) | "Conta debitada (Recomendado)" | idem | não |

## Efeitos

- **L-IRD-1:** prefixos 2.3.1 (lucros acumulados) e 2.3.3 (reservas de lucros) do plano padrão + resultado (receita −
  despesa) do ano até a data, na PJ inteira (todas as unidades). Os lançamentos das distribuições e os estornos deles ficam
  fora do saldo, porque o bruto do ano já os conta. Funciona sem configurar o mapa do JCP.
- **L-IRD-2:** saldo no fim do dia anterior ao início do período de apuração (T0n ou o ano), sem o resultado corrente.
- **L-IRD-3:** `dataCredito` dentro do período (fora → 400). A TJLP é exigida do início do período até a `dataCredito`,
  os dias que o cálculo usa (L14, SC Cosit 45/2018). Substitui a leitura literal do item 22 ("todos os dias do período").
- **L-IRD-4:** qualquer débito na conta de JCP a pagar com data ≥ `dataCredito`, vindo de lançamento que não seja o próprio
  JCP nem o estorno dele, bloqueia o cancelamento com 409. **Emendada em 23/12/2026** (abaixo): o estorno de outro JCP
  também não conta.
- **L-IRD-5:** a prévia devolve `previaSha256` (hash do cálculo inteiro + proveniência dos parâmetros); a confirmação o
  reenvia e o serviço recalcula dentro da tx: hash diferente → 409 `PREVIA_DESATUALIZADA`.
- **L-IRD-6:** IND_RELACAO 2 com a conta debitada no lançamento do JCP (despesa de JCP em `DESPESA`; a conta de PL escolhida
  em `PL`), vínculo M312 ao lançamento e histórico fixo do sistema.

## Emenda de 23/12/2026 — L-IRD-4: estorno de JCP não é baixa

**Autorização:** dono, chat, 2026-12-23, *"Corrige as duas"*, em resposta a *"Corrijo as duas regras de cancelamento, a do
JCP e a da distribuição de lucros?"*. O quadro que ele leu dizia: *"O estorno de outro JCP deixa de contar como pagamento."*
Lacuna `L-20261223-045238-0347`.

**Por quê:** cancelar um JCP debita a conta de JCP a pagar. Pela letra anterior, esse débito contava como pagamento de
outro JCP da mesma conta com crédito na mesma data ou antes, e o cancelamento dele respondia 409 para sempre.

**Regra vigente:** bloqueia com 409 `JCP_JA_PAGO` qualquer débito na conta de JCP a pagar com data ≥ `dataCredito`, menos o
que vem do próprio JCP e o que vem do estorno de lançamento de JCP (deste ou de outro). O pagamento continua bloqueando. O
estorno de lançamento que não é de JCP, na mesma conta, continua contando como baixa, como antes. Estorno de estorno segue o
lançamento na raiz da cadeia.

**Complemento de 23/12/2026 — JCP preso com o lançamento já estornado à mão.** Autorização: dono, chat, 2026-12-23, *"Pode
liberar"*, em resposta a *"Libero o cancelamento do JCP e da distribuição que já foram estornados à mão?"*. O texto que ele leu
dizia: *"Recomendo permitir o cancelamento direto nesse caso, sem novo estorno, porque o lançamento já foi desfeito."* Lacuna
`L-20261223-052226-ec75`. O JCP em `PENDING_POST` (queda entre o lançamento e o vínculo) cujo lançamento foi estornado no razão
não se concluía nem se cancelava, e ocupava o período. Agora o cancelamento o leva direto a `CANCELLED`, sem lançamento novo e
mesmo com o período fechado, e o período fica livre. Continuam valendo: pago → 409 `JCP_JA_PAGO`; sem lançamento ou com ele vivo
→ 409 `JCP_NAO_POSTADO`, que manda concluir e depois cancelar; estorno também estornado (o valor voltou ao razão) → 409
`JCP_NAO_POSTADO`, que nomeia o lançamento a estornar antes.

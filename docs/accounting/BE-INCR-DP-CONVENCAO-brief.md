# BE-INCR-DP-CONVENCAO — Convenção aplicável e REPIS na folha (BRIEF, nó PES-4)

> **Sessão:** planejamento, 19/12/2026. Produz decisão, não código.
> **Autorização (dono, chat, 2026-12-19, relatada pelo Maestro):** *"2. Sim"*, à pergunta se a convenção da clínica de
> estética entrava no plano, com o cadastro guardando qual convenção vale e se há REPIS. Cobre **só o plano**.
> **`executa` só do PR-1:** dono, 23/12/2026, relatado pelo Maestro: *"Manda resolver por mim"* (nota
> [[D-2026-12-19-DP-CONVENCAO]]). PR-2 a PR-5 e deploy seguem sem `executa`.
> **Base lida:** `origin/main` `015096b08`; `origin/integration/dp-f2-motor` `14adb6296` (motor, fora da `main`).
> **Forks:** F-CCT-1 a F-CCT-7 **decididos** pelo dono em 19/12/2026 (chat, relatado pelo Maestro): *"1. aceito todas"*, na
> opção recomendada de cada um (§4; nota [[D-2026-12-19-DP-CONVENCAO]]). O aceite de 19/12
> não era `executa`. As perguntas Q1 a Q14 (§5) seguem abertas com o contador.
> **Emenda de 19/12/2026:** lido o aditivo do salão (SP009373/2026). Mudou §1.2, §2, critérios 12 a 15, §5 e §6.
> **Correção de 19/12/2026 (revisão, rodada 1):** certificado só de piso na clínica, hora extra no PR-2, mudança no meio do
> mês (F-CCT-7), folha desatualizada, piso estadual e outros casos de pagamento errado sem aviso (§2.4).
> **Parte de:** `BE-INCR-DP-F0-F1` (itens 32 e 33), `BE-INCR-DP-F2` (itens 44 e 50, F-DPF-6) e `FE-INCR-DP`. Não os reabre.

## TLDR

Salão e clínica de estética têm convenções diferentes com o **mesmo sindicato de empregados**. O motor escolhe a convenção
só por esse sindicato: com as duas cadastradas, uma pode tomar o lugar da outra sem aviso. O plano faz o estabelecimento
apontar a convenção e o certificado REPIS, com vigência, e recusa o cálculo quando falta o valor vigente.

## 0. Como está hoje (lido no código)

| # | Fato | Onde |
|---|---|---|
| H1 | Sindicato, convenção e parâmetro já existem, com vigência e fonte | `schema.prisma`: `DpSindicato`, `DpConvencaoColetiva`, `DpConvencaoParametro` |
| H2 | Só há a chave `PISO_SALARIAL_CENTS`, por cargo; o valor tem de ser maior que zero | `models/cadastros.ts:28`, `DpCadastrosDto.ts:117` |
| H3 | O vínculo aponta o **sindicato**, não a convenção | `DpVinculoVersao.sindicatoId` |
| H4 | Duas convenções do mesmo sindicato podem valer na mesma data; a trava de sobreposição só age dentro de cada uma | `DpCadastroService.createConvencao` |
| H5 | O motor junta os pisos por sindicato; em empate, vence a vigência de início mais recente | motor, `folha/motor.ts:446`, e `parametroCctVigente` |
| H6 | Sem piso vigente, o motor **não lança o complemento e não avisa** | motor, `folha/motor.ts:454` |
| H7 | O cálculo de hora extra já aceita o adicional da convenção, se maior que o da lei, mas recebe vazio | motor, `adicionalAplicavel(lei, null)` |
| H8 | Não há campo para sindicato patronal, REPIS, data de admissão do piso nem piso estadual | leitura do schema e do motor |
| H9 | O motor lê o piso uma vez, com a regra do **último dia** do período | motor, `folha/motor.ts:452` |
| H10 | Parâmetro sem data final vale para sempre | `DpConvencaoParametro.vigenteAte` nulo |
| H11 | Hora extra é um total do mês; a data só é obrigatória na falta | `DpLancamento.data` |
| H12 | Hora extra usa o salário do contrato; o complemento do piso não entra nessa base | motor, `horaExtra(sh.valor, …)` |

**H5, H6, H7 e H9 a H12 são os riscos:** valor errado ou valor nenhum, sem aviso. O §2.4 diz o que segura cada um.

## 1. O que dizem as convenções

### 1.1 Clínica — SP003636/2026 (MR011267/2026), conferida no Mediador em 19/12/2026

Sindicato patronal: CNPJ 07.866.505/0001-82. Sindicato de empregados: CNPJ 62.638.937/0001-44. Inclui a capital (cl. 2ª).

| Regra | Texto | Cláusula |
|---|---|---|
| C1 | Vale de 01/01/2026 a 31/12/2027; data-base 1º de janeiro | 1ª |
| C2 | REPIS: MEI, ME e EPP com certificado. Cada filial é tratada por CNPJ. Validade de 01/01 a 31/12/2026 | 3ª, §§1º e 5º |
| C2-A | Empresa **acima** do limite de receita pode praticar "piso salarial REPIS", desde que conceda benefício fora da convenção ou superior a ela, formalizado no sindicato laboral e descrito na certidão de regularidade. O documento tem o **mesmo nome** do REPIS comum | 3ª, §7º |
| C3 | Pedido até 30/09/2026, salvo empresa nova ou que estava sem empregados | 3ª, §6º |
| C4 | Desenquadramento: declaração falsa, diferenças desde abril de 2021; descumprimento, desde a data da irregularidade. Sem certificado, diferenças do período indevido. A prova é a certidão | 3ª, §§4º e 8º |
| C5 | Sem Termo de Responsável Técnico, não pode praticar piso REPIS | 28, §3º |
| C6 | Pisos garantidos **só até 31/12/2026**, sobre 220 horas; salário mínimo federal ou estadual prevalece se maior | 4ª e 5ª |
| C7 | Reajuste de 5% em 01/01/2026 para quem ganha acima do piso; sem REPIS, mais 3% em 01/04/2026 | 6ª |
| C8 | Pagamento até o 5º dia útil e adiantamento até o dia 20, sem percentual | 7ª |
| C9 | Hora extra a 100%; com REPIS, pode ser 50% | 15ª |
| C10 | Adicional de 5% por biênio, até 3; admitidos desde 01/01/2019, 5% por triênio, até 3. Incide sobre o **piso** | 16ª |
| C11 | Comissionado tem a garantia do piso | 17ª |
| C12 | Vale-compra de R$ 295 (REPIS: R$ 210), sem natureza salarial. Não alcança esteticista, dermoesteticista e RT | 18ª |
| C13 | Enquadramento por CNPJ, pela atividade principal; a secundária exige prova de preponderância no faturamento | 88ª, §§1º e 2º |

Pisos de 2026, em reais por mês. Com REPIS: admitidos desde 01/01/2026 (cl. 4ª). Sem REPIS: desde 01/04/2026 (cl. 5ª).

| Função | Com REPIS | Sem REPIS |
|---|---|---|
| Demais empregados | 1.824 | 2.243 |
| Auxiliar de estética, consultor de beleza | 1.829 | 2.294 |
| Micropigmentador, tatuador | 1.854 | 2.363 |
| Recepcionista, auxiliar administrativo | 1.856 | 2.364 |
| Depilador, maquilador | 1.954 | 2.445 |
| Técnica em estética, massoterapeuta | 2.019 | 2.522 |
| Podólogo | 2.177 | 2.594 |
| Esteticista ou cosmetólogo | 2.425 | 2.871 |
| Dermoesteticista especialista | 2.532 | 3.035 |
| Esteticista ou cosmetólogo responsável técnico | 3.603 | 4.271 |

Os pisos de 2027 ainda não existem. O documento não os estima.

### 1.2 Salão — SP006651/2026 (MR008673/2026) e aditivo SP009373/2026 (MR060354/2026)

Convenção principal conferida no Mediador; aditivo, na cópia do Mediador guardada no repositório (§7). Os dois em 19/12/2026.
Mesmo sindicato de empregados (CNPJ 62.638.937/0001-44), outro patronal.

| Regra | Texto | Cláusula |
|---|---|---|
| S1 | Vale de 01/06/2025 a 31/05/2027; data-base 1º de junho | 1ª |
| S2 | Hora extra a 100%; com REPIS, pode ser **60%** | 16ª |
| S3 | Adicional de 1,5% ao ano, até 15%; com REPIS, pode ser 1% ao ano, até 15%. Respeita biênio e triênio adquiridos | 17ª |
| S4 | Pisos e vale-compra de 2025/2026 (esteticista R$ 2.253,97; REPIS R$ 1.791,87; vale R$ 248,50; REPIS R$ 164,00). Pisos só até 31/05/2026 | 4ª, 5ª e 20ª |
| S5 | Aditivo: vale de 01/06/2026 a 31/05/2027 e mantém as cláusulas que não menciona, como S2 e S3 | ad. 1ª e 11ª |
| S6 | Adesão ao REPIS 2026/2027 encerrou em **30/09/2026**; o texto não traz exceção para empresa nova | ad. 3ª, §2º |
| S6-A | Declaração falsa desenquadra do REPIS e traz o piso geral por toda a vigência da convenção | ad. 3ª, §8º |
| S7 | Empresa fora de MEI, ME e EPP pode ter certidão de **equivalência salarial**: "única e exclusivamente" o piso REPIS, sem os demais benefícios, até 31/05/2027 e no mesmo prazo de adesão | ad. 4ª, §1º |
| S8 | Piso sem REPIS vale "independente da sua data de admissão"; salário mínimo federal ou estadual prevalece se maior | ad. 5ª, §§1º e 2º |
| S9 | Reajuste em 01/06/2026 para quem ganha acima do piso: 6% sem REPIS e 4,80% com; 1/12 por mês para admitidos após 01/06/2025; compensa aumentos dados desde 01/06/2026 | ad. 6ª |
| S10 | Pisos próprios para 180 e 120 horas e para horista | ad. 7ª |
| S11 | Vale-compra de R$ 250,00, até o dia 15, sem natureza salarial. Não alcança cabeleireiro, depilador, maquilador, esteticista e gerente; manicure recebe. Não traz valor próprio para REPIS | ad. 8ª |

Pisos de 01/06/2026 a 31/05/2027, em reais (ad. 4ª, 5ª e 7ª). "REPIS" inclui a equivalência salarial (S7) na coluna de 220 horas;
se ela alcança as outras colunas é a Q10.

| Função | Regime | 220 h | 180 h (36 h/semana) | 120 h (24 h/semana) | Hora do horista |
|---|---|---|---|---|---|
| Demais empregados | Sem REPIS | 2.185,00 | 1.787,73 | 1.191,82 | 11,67 |
| Demais empregados | REPIS | 1.875,00 | 1.534,09 | 1.022,73 | 10,00 |
| Cabeleireiro, manicure, depilador, maquilador, esteticista | Sem REPIS | 2.380,00 | 1.947,27 | 1.298,18 | 12,71 |
| Cabeleireiro, manicure, depilador, maquilador, esteticista | REPIS | 1.900,00 | 1.554,55 | 1.036,36 | 10,15 |
| Gerente | Sem REPIS | 2.805,00 | 2.295,00 | 1.530,00 | 14,98 |
| Gerente | REPIS | 2.227,20 | 1.822,25 | 1.214,84 | 12,15 |

### 1.3 Piso estadual de São Paulo — dois textos que não se encaixam

| Texto | O que diz |
|---|---|
| Lei SP 18.471/2026, que muda o art. 1º da Lei 12.640/2007 | **R$ 1.874,36** por mês, desde o primeiro dia do mês seguinte ao da publicação. Antes, R$ 1.804,00 (Lei 18.153/2025) |
| Mesma lei, art. 1º, I e II | Cita barbeiros, cabeleireiros, manicures e pedicures, "empregados não especializados do comércio, da indústria e de serviços administrativos" e "trabalhadores de serviços de higiene e saúde". **Não cita esteticista** |
| Lei 12.640/2007, art. 2º (redação da Lei 16.162/2016) | Não se aplica a quem tem outro piso em lei federal, convenção ou acordo coletivo, **sem ressalva de valor**. A ressalva "salvo se inferiores" existiu em 2013 e saiu em 2014 (Leis 14.945 e 15.250) |
| Clínica, cl. 4ª e 5ª, §1º; salão, ad. 4ª, §2º, e 5ª, §1º | Respeita "os reajustes do salário mínimo (Estadual/Federal)", se superar o piso: "sempre será adotado o valor que melhor atenda a categoria" |

Pela lei, quem tem piso em convenção fica de fora. Pela cláusula, a própria convenção pode trazer o valor estadual de volta.
Também não está claro se "salário mínimo estadual" é o piso por função da lei. **Este plano não afirma que o piso estadual vale
sempre nem que nunca vale:** é dúvida para o contador (Q12).

Onde importa: quatro pisos REPIS da clínica ficam abaixo de R$ 1.874,36.

| Piso REPIS da clínica | Valor | Diferença por mês |
|---|---|---|
| Demais empregados | 1.824,00 | 50,36 |
| Auxiliar de estética, consultor de beleza | 1.829,00 | 45,36 |
| Micropigmentador, tatuador | 1.854,00 | 20,36 |
| Recepcionista, auxiliar administrativo | 1.856,00 | 18,36 |

No salão, os pisos de 220 horas desde 01/06/2026 já superam o valor; o menor é 1.875,00.

## 2. Desenho proposto

### 2.1 Onde ficam (F-CCT-1 (a) e F-CCT-2 (a), decididas)

1. **Convenção:** `DpConvencaoColetiva` ganha `sindicatoPatronalId`, que aponta para o `DpSindicato` existente, e
   `dataBaseMes`, `temTabelaDeJornada` e `exigeTermoRt`. Os dois últimos são sim/não de resposta obrigatória, sem valor
   pressuposto; convenção antiga sem resposta não aceita certificado e dá pendência na jornada menor. O `sindicatoId` atual segue sendo o dos empregados.
2. **Convenção do estabelecimento:** tabela nova `DpEstabelecimentoConvencao` (`userId`, `unitId`, `convencaoId`,
   `vigenteDesde`, `vigenteAte`, `fonte`). Uma viva por unidade e data, com trava na transação. Aponta a convenção, não o
   sindicato: quando ela vence, é preciso apontar a próxima.
3. **Certificado REPIS:** tabela nova `DpRepisCertificado` (`userId`, `unitId`, `convencaoId`, `identificacao`,
   `tipo`, `vigenteDesde`, `vigenteAte` **obrigatório**, `fonte`). Um sim/não não serve, porque o certificado vence e há dois
   tipos. Só pessoa cadastra; o sistema não deduz REPIS do porte.
   - `PLENO`: piso e demais regras, para MEI, ME e EPP. As regras reduzidas são opção da empresa ("poderão"): o cadastro
     exige responder se ela adota a hora extra reduzida e o adicional por tempo reduzido.
   - `SO_PISO`: só o piso. Cobre a equivalência do salão (S7) e a empresa acima do limite na clínica (C2-A). Nesta, o
     cadastro exige descrever o benefício concedido e a certidão que o registra.
   - **O tipo é sempre informado por quem cadastra**, nunca pressuposto: na clínica, os dois documentos têm o mesmo nome.
   - **Termo de Responsável Técnico (C5):** se a convenção exige, o certificado guarda início e fim do termo. Sem termo
     vigente na data, o regime é `GERAL`, com aviso.
   - **Desenquadramento (C4, S6-A):** uma pessoa informa data e motivo. Desde essa data o regime é `GERAL`, e as folhas
     atingidas ficam desatualizadas. Diferença anterior ao uso do sistema é apurada fora dele, com o contador.
4. **Parâmetro:** `DpConvencaoParametro` ganha `regime` (`GERAL` ou `REPIS`) e `admitidoDesde`/`admitidoAte`, opcionais. A
   trava de sobreposição passa a considerar os três. Linhas antigas viram `GERAL`. Sem data de admissão, a linha vale para
   todos: é o caso do salão (S8). Na clínica, o corte existe (cl. 4ª e 5ª). Linha sem data e linha com data, para o mesmo
   cargo, regime e período, **não convivem**: 409. `vigenteAte` passa a ser obrigatório no piso, dentro da vigência da
   convenção; piso antigo sem fim dá pendência até alguém corrigir. Cada linha de piso guarda a função escrita na convenção.
5. **Vínculo:** chega à convenção pela lotação e pela unidade. O `sindicatoId` fica e passa a ser conferido: se vier vazio ou
   diferir do sindicato da convenção, o vínculo recebe pendência. Só vale para empregado com jornada (101 e 103): sócio e
   estagiário não têm piso de convenção.
6. **Mesmo CNPJ:** unidades com o mesmo CNPJ não podem apontar convenções diferentes na mesma data (C13). Unidade sem
   CNPJ recebe recusa com o dado que falta. O PR-1 usa a leitura de CNPJ da unidade que o fiscal já tem.
7. **Aditivo:** entra como parâmetros da convenção principal, com o registro do aditivo em `instrumento`, campo novo e
   opcional do parâmetro. Não vira outra convenção: perderia as cláusulas mantidas (S5).
8. **Piso estadual:** entra em `legal_parameters`, por UF, com valor, vigência e link da lei. O cargo guarda a resposta do
   contador (`ALCANCA` ou `NAO_ALCANCA`), com fonte. Com `ALCANCA`, vale o maior entre convenção, federal e estadual.

Regime usado em cada regra:

| Certificado vigente | Piso | Hora extra | Adicional por tempo | Reajuste e vale-compra |
|---|---|---|---|---|
| Nenhum | `GERAL` | `GERAL` | `GERAL` | `GERAL` |
| `SO_PISO` | `REPIS` | `GERAL` | `GERAL` | `GERAL` |
| `PLENO`, clínica | `REPIS` | `REPIS` (50%), se adotada | Igual para todos (C10) | `REPIS` |
| `PLENO`, salão | `REPIS` | `REPIS` (60%), se adotada | `REPIS` (1%), se adotado | `REPIS`; o vale depende da Q6 |

**`SO_PISO` na clínica é leitura prudente:** o §7º só fala de piso. Até a resposta da Q11, a empresa acima do limite paga hora
extra a 100% e vale de R$ 295. Se a leitura estiver errada, paga a mais, nunca a menos.

**Mudança no meio do mês (F-CCT-7):** certificado, termo, convenção, unidade ou parâmetro que muda dentro do mês divide o mês
pela data. O piso devido é a soma dos trechos, pela base de 30 dias do F2. A hora extra usa a regra do dia em que foi feita.

```mermaid
flowchart LR
  V[Vínculo] --> L[Lotação] --> U[Estabelecimento]
  U --> C[Convenção vigente]
  U --> R[REPIS vigente e tipo]
  C --> P[Parâmetro: cargo, regime, admissão, data]
  R --> P
  P -->|achou um| F[Folha]
  P -->|faltou| X[Pendência: não calcula]
```

### 2.2 Parâmetros e efeito na folha

| Chave | Valor | O que muda | PR |
|---|---|---|---|
| `PISO_SALARIAL_CENTS` (existe) | centavos, por cargo e regime | Complemento até o piso, proporcional à jornada (F-DPF-6) | PR-2 |
| `ADICIONAL_HE_BP` (prevista no F2) | pontos-base, por regime | Hora extra usa o maior entre lei e convenção. Em repouso e feriado, nunca menos que o adicional da lei | **PR-2** |
| `TEMPO_SERVICO_MESES` | meses por período, por regime e admissão | Diz quem já completou período e ainda não pode calcular (§2.3) | PR-2 |
| `TEMPO_SERVICO_BP`, `TEMPO_SERVICO_MAX` | percentual e teto de períodos | Rubrica nova de adicional. Clínica: 5%, 24 ou 36 meses, 3. Salão: 1,5%, 12 meses, 10; REPIS pleno: 1%, 12 meses, 15 | PR-3 |
| `REAJUSTE_BP` | pontos-base, por data e regime | Só aviso de salário abaixo do reajustado; não altera o contrato | PR-4 |
| `VALE_COMPRA_CENTS` | centavos, por cargo e regime; zero = não se aplica | Valor informativo, fora das bases | PR-4 |

- Na hora extra e nos meses de serviço, **zero** quer dizer "a convenção não trata disso". Chave ausente é pendência, não zero.
- O mesmo cargo recebe uma linha por convenção. O sistema não usa "demais empregados" por conta própria: quem cadastra
  escolhe a função da convenção para cada cargo. Esteticista responsável técnica precisa de cargo próprio: R$ 4.271 e não
  R$ 2.871.
- O percentual do adiantamento continua em `DpParametrosFolha` (F2, item 50): a convenção da clínica só fixa o dia.
- Paternidade não ganha chave: a cl. 64ª remete à lei, já tratada em `BE-INCR-DP-PATERNIDADE`.

**Jornada menor: o motor não chega sempre à tabela do salão.** Conferido pela fórmula de `pisoProporcional` (F-DPF-6), com
arredondamento de meio para cima, nos 12 valores de 180 e 120 horas:

| Situação | Resultado |
|---|---|
| Limite semanal de 44 horas (até 15/12/2026), jornada marcada como tempo parcial | Os 12 valores batem ao centavo |
| Limite de 42 horas (desde 16/12/2026, EC 141) | Nenhum bate; o motor dá mais. Esteticista REPIS, 36 h: 1.628,57 contra 1.554,55 |
| 36 horas semanais sem a marca de tempo parcial | O motor exige o piso inteiro: 1.900,00 contra 1.554,55 |
| Horista | O piso por hora não sai de piso ÷ 220: 1.900 ÷ 220 = 8,64, e a tabela diz 10,15 |

A marca não resolve as 36 horas: o tempo parcial da CLT vai até 30 horas semanais (art. 58-A). O F-DPF-6 **não é reaberto
aqui**. Até a resposta da Q9, o PR-2 não usa a tabela reduzida: com `temTabelaDeJornada` sim ou sem resposta,
jornada semanal abaixo do limite legal da data, ou horista, dá `PISO_JORNADA_A_CONFIRMAR`.

### 2.3 Quando falta parâmetro vigente

Segue o padrão de pendência bloqueante do F2 (item 44): o vínculo não calcula; os outros seguem.

| Situação | Pendência | Mensagem diz |
|---|---|---|
| Estabelecimento sem convenção na competência | `CONVENCAO_NAO_INFORMADA` | unidade e competência |
| Convenção vencida em algum dia do período | `CONVENCAO_VENCIDA` | registro e fim da vigência |
| Sem piso para cargo, regime, admissão e data; ou sem adicional de hora extra, havendo hora extra; ou sem `TEMPO_SERVICO_MESES` | `PARAMETRO_CCT_AUSENTE` | chave, cláusula, cargo, regime, data e fim do último valor |
| Jornada menor ou horista, com `temTabelaDeJornada` sim ou sem resposta | `PISO_JORNADA_A_CONFIRMAR` | cláusula, cargo e horas semanais |
| Sindicato do vínculo vazio ou diferente do da convenção | `SINDICATO_DIVERGENTE` | os dois sindicatos |
| Completou período de adicional por tempo, nesta convenção ou na anterior da unidade, antes do PR-3 | `ADICIONAL_TEMPO_A_CONFIRMAR` | admissão, período completado e cláusula |
| Hora extra sem data em mês cuja regra de hora extra muda | `HORA_EXTRA_SEM_DATA` | minutos sem data e dia da mudança |
| Piso da convenção abaixo do estadual e remuneração abaixo do estadual, sem resposta do contador para o cargo (ou unidade sem UF) | `PISO_ESTADUAL_A_CONFIRMAR` | cargo, os dois valores e a lei |
| Salário fixo abaixo do piso com hora extra ou noturno no mês | `BASE_HORA_EXTRA_A_CONFIRMAR` | salário, piso e minutos |

- **Janeiro de 2027 na clínica:** a convenção vale, os pisos não. Resultado: `PARAMETRO_CCT_AUSENTE`, nunca o piso de 2026
  em silêncio. A saída para pagar no prazo é o F-CCT-3.
- **REPIS vencido:** o regime volta a `GERAL`, com aviso do vencimento. Se também não houver valor `GERAL`, não calcula.
- **Folha já calculada fica desatualizada** (estende o F2, item 52) quando se cadastra, corrige, encerra ou apaga, em
  competência calculada: convenção da unidade, convenção, certificado ou termo, **piso ou outro parâmetro da convenção**,
  resposta do contador, piso estadual, ou a unidade da lotação. A marca sai na mesma transação da escrita. Nada é
  recalculado sozinho, a execução antiga não muda e nenhuma diferença é descontada do empregado.
- **Caso real:** o aditivo do salão foi registrado em 30/09/2026 e vale desde 01/06. Uma folha de junho a setembro feita com
  piso provisório de 2.253,97 (esteticista sem REPIS) deve R$ 126,03 por mês até 2.380,00.
- **O que ainda não é calculado aparece na folha:** aviso `CCT_NAO_COBERTA`, com reajuste e vale-compra até o PR-4 e os itens
  de "Fora de escopo" sempre. O aviso não trava, mas ninguém lê silêncio como "está tudo pago".

### 2.4 Onde a folha pagaria errado sem avisar

| Caso | Exemplo | O que segura |
|---|---|---|
| Empresa acima do limite cadastrada como REPIS comum | Clínica paga hora extra a 50% e vale de R$ 210 | Tipo obrigatório e benefício descrito |
| Hora extra só com a lei | Clínica sem REPIS, R$ 2.871, 10 horas: R$ 195,75 e não R$ 261,00 | Hora extra no PR-2 |
| Regra do fim do mês no mês todo | REPIS desde 12/10: 2.425,00 e não 2.588,53 | F-CCT-7 |
| Piso sem data final | Piso de 2026 usado em 2027 | Data final obrigatória |
| Adicional por tempo ainda sem cálculo | Salão, um ano de casa, piso de 2.380: até R$ 35,70 a menos por mês, se a base for o piso (Q4) | Pendência até o PR-3 |
| Troca de salão para clínica | Anual já adquirido some, porque a clínica conta 36 meses | A pendência olha também a convenção anterior |
| Salário fixo abaixo do piso com hora extra | Salário de 1.900 e piso de 2.425: a hora parte de 8,64 e não de 11,02 | Pendência até a Q13 |
| Certificado sem o termo técnico | Piso REPIS sem direito a ele | Termo com vigência |
| Responsável técnica no cargo de esteticista | 2.871 e não 4.271 | Cargo próprio e função escrita na prova |
| Parâmetro corrigido depois da folha | Aditivo do salão | Folha desatualizada |

## 3. PRs, se houver `executa`

| PR | Conteúdo | Espera |
|---|---|---|
| PR-1 | Schema aditivo, convenção por estabelecimento, certificado com tipo, termo e desenquadramento, regime, piso estadual e travas | `executa` e vez da migração |
| PR-2 | Snapshot e motor pela convenção apontada, por trecho do mês; **piso, REPIS e hora extra**; pendências, avisos e folha desatualizada do §2.3 | PR-1 e motor do F2 na `main` (FILA B1, item 2) |
| PR-3 | Adicional por tempo | PR-2 e respostas Q4 e Q5 |
| PR-4 | Aviso de reajuste e vale-compra | PR-2 e respostas Q3, Q6 e Q11 |
| PR-5 | Telas, por emenda ao `FE-INCR-DP` | PR-1 e telas 1.2 e 1.4 |

**Proteção até o PR-2:** não cadastrar as duas convenções com o mesmo sindicato em uso real (H5).
**Reversão:** o schema é aditivo; reverter o código deixa tabelas e colunas sem uso, sem perda do que existe hoje.

## Critérios de aceite (DoR)

Todos seguem a opção decidida nos forks. Não há chamada externa, então não há caso de falha externa.

1. **Dado** salão e clínica com o mesmo sindicato e vigência na mesma data, **quando** a folha de um empregado da clínica é
   calculada, **então** só usa valores da clínica, em qualquer ordem de cadastro — *Verificação:* `unit` e `integration` (PR-2).
2. **Dado** uma esteticista de 220 horas admitida em 2026-05-04, **quando** a folha de junho é calculada com e sem
   certificado e termo técnico, **então** o piso é 242500 e 287100 centavos, com id, função e cláusula na prova — *Verificação:* `unit` (PR-2).
3. **Dado** a convenção vigente e pisos até 2026-12-31, **quando** a folha de 2027-01 é calculada, **então** o vínculo
   recebe `PARAMETRO_CCT_AUSENTE`, sem linhas, e os outros calculam — *Verificação:* `integration` (PR-2).
4. **Dado** um REPIS até 2026-12-31 e um valor `GERAL` em 2027, **quando** 2027-01 é calculada, **então** usa o `GERAL` e
   avisa o vencimento — *Verificação:* `unit` (PR-2).
5. **Dado** um empregado da clínica sem REPIS admitido em 2026-03-10, ou com REPIS admitido em 2025-11-03, **quando**
   calcula, **então** dá `PARAMETRO_CCT_AUSENTE`, sem usar o piso de outra admissão — *Verificação:* `unit` (PR-2).
6. **Dado** duas unidades com o mesmo CNPJ, **quando** a segunda aponta outra convenção na mesma data, **então** responde
   409 e nada é gravado; com CNPJs diferentes, grava — *Verificação:* `integration` (PR-1).
7. **Dado** um certificado sem data final, ou duas convenções da mesma unidade com vigência sobreposta, **quando** é
   enviado, **então** responde 400 ou 409 e nada é gravado — *Verificação:* `integration` (PR-1).
8. **Dado** unidade, convenção ou certificado de outro dono, **quando** é lido, editado ou apontado, **então** responde 404
   e nada é gravado — *Verificação:* `integration` (PR-1).
9. **Dado** folhas de 2026-06 a 2026-09 já calculadas, **quando** o piso do aditivo, com vigência desde 2026-06-01, é
   registrado em 2026-09-30, **então** as quatro ficam desatualizadas na mesma transação e as execuções antigas não mudam;
   o mesmo ocorre ao corrigir ou apagar parâmetro, trocar a convenção ou a unidade da lotação e registrar, encerrar ou
   desenquadrar certificado; uma folha de 2026-05 não é marcada — *Verificação:* `integration` (PR-2).
10. **Dado** a clínica com 100% geral, 50% REPIS e lei de 50%, e 600 minutos extras sobre R$ 2.871,00 no divisor 220,
    **quando** calcula sem REPIS, **então** paga 26100 centavos, e não 19575; com `PLENO` e regra adotada, usa 50%; um valor
    abaixo da lei nunca vence — *Verificação:* `unit` (PR-2).
11. **Dado** admissões em 2018-12-31 e 2019-01-01, **quando** o adicional da clínica é calculado na véspera e no dia de
    cada período, **então** aplica biênio e triênio, com teto de 3, sobre o piso — *Verificação:* `unit` (PR-3).
12. **Dado** um certificado `SO_PISO` vigente no salão, **quando** a folha de 2026-07 tem hora extra e adicional por tempo,
    **então** o piso é o `REPIS` (190000 centavos), a hora extra usa 100% e o adicional usa 1,5% ao ano; com `PLENO` e regra
    reduzida adotada, usa 60% e 1% — *Verificação:* `unit` (PR-2 no piso e na hora extra, PR-3 no adicional por tempo).
13. **Dado** uma esteticista de salão sem REPIS, admitida em 2019-03-01 ou em 2026-07-01, **quando** o piso de 2026-08 é
    resolvido sem `admitidoDesde`, **então** o piso é 238000 centavos nos dois casos — *Verificação:* `unit` (PR-2).
14. **Dado** um certificado sem `tipo`, **quando** é enviado, **então** responde 400 e nada é gravado — *Verificação:*
    `integration` (PR-1).
15. **Dado** uma jornada de 36 horas no salão, **quando** a folha é calculada antes da resposta da Q9, **então** o vínculo
    recebe `PISO_JORNADA_A_CONFIRMAR`, sem linhas — *Verificação:* `unit` (PR-2).
16. **Dado** uma clínica acima do limite com certificado `SO_PISO`, **quando** a folha de 2026-06 tem hora extra, **então** o
    piso da esteticista é 242500 centavos e a hora extra usa 100%; sem descrição do benefício, o cadastro responde 400 —
    *Verificação:* `unit` (PR-2) e `integration` (PR-1).
17. **Dado** uma esteticista de R$ 2.425,00 na clínica e certificado desde 2026-10-12, **quando** outubro é calculado, **então**
    o piso devido é 105270 centavos por 11 dias mais 153583 por 19 dias, total de 258853, e nunca 242500; a troca de unidade
    no dia 20 também divide o mês — *Verificação:* `unit` (PR-2).
18. **Dado** o mesmo mês com hora extra sem data, **quando** calcula, **então** dá `HORA_EXTRA_SEM_DATA`, sem linhas; com data,
    a do dia 11 usa 100% e a do dia 12 usa o regime novo — *Verificação:* `unit` (PR-2).
19. **Dado** o motor antes do PR-3, **quando** o empregado do salão completa 12 meses, ou o da clínica admitido em 2023-10-02
    completa 36, **então** dá `ADICIONAL_TEMPO_A_CONFIRMAR` desde o mês em que completa, e não no anterior; quem completou no
    salão e mudou para a clínica também recebe — *Verificação:* `unit` (PR-2).
20. **Dado** recepcionista da clínica com REPIS, admitida em 2026-05-04, salário de R$ 1.856,00 e piso estadual de R$ 1.874,36, **quando** não há
    resposta para o cargo, **então** dá `PISO_ESTADUAL_A_CONFIRMAR`; com `ALCANCA`, o piso é 187436 centavos; com
    `NAO_ALCANCA`, 185600 — *Verificação:* `unit` (PR-2).
21. **Dado** unidade sem convenção, convenção encerrada antes do fim do mês, ou sindicato do vínculo vazio ou diferente,
    **quando** calcula, **então** dá `CONVENCAO_NAO_INFORMADA`, `CONVENCAO_VENCIDA` ou `SINDICATO_DIVERGENTE`, sem linhas, e os
    outros vínculos e o sócio sem jornada calculam — *Verificação:* `integration` (PR-2).
22. **Dado** 2027-01 sem piso novo, **quando** uma pessoa confirma o último piso como provisório, **então** só 2027-01 calcula,
    com autor e aviso; 2027-02 volta a dar `PARAMETRO_CCT_AUSENTE`, e o piso definitivo deixa janeiro desatualizado —
    *Verificação:* `integration` (PR-2).
23. **Dado** um piso sem data de admissão, **quando** se envia outro com data para o mesmo cargo, regime e período, **então**
    responde 409; piso sem `vigenteAte` responde 400; nada é gravado — *Verificação:* `integration` (PR-1).
24. **Dado** um certificado sem termo técnico vigente, ou com desenquadramento desde 2026-08-01, **quando** a folha de 2026-08
    é calculada na clínica, **então** usa o regime `GERAL` e avisa o motivo — *Verificação:* `unit` (PR-2).
25. **Dado** salário fixo de R$ 1.900,00, piso de R$ 2.425,00 e hora extra no mês, **quando** calcula, **então** dá
    `BASE_HORA_EXTRA_A_CONFIRMAR`, sem linhas — *Verificação:* `unit` (PR-2).

- [ ] **Não funcional:** 0 nomes, CPFs ou salários em log, auditoria ou mensagem de erro destas rotas — *Verificação:*
  `integration` (PR-1 e PR-2).

## Fora de escopo

Nenhum destes itens é calculado; os que geram pagamento aparecem no aviso `CCT_NAO_COBERTA`.

- Contribuição assistencial (cl. 76ª), multas, auxílios (cl. 20ª, 21ª e 23ª) e cesta de benefícios (cl. 24ª).
- Pedido do certificado, envio a sindicato e leitura automática do Mediador.
- Escolha automática da convenção pelo CNAE.
- Trabalho em domingo e feriado (cl. 54 e 55), que tem autorização própria.
- Férias, 13º e rescisão: seguem nos BRIEFs próprios e têm de usar esta mesma escolha de convenção e regime antes de calcular.
- Diferenças de desenquadramento anteriores ao uso do sistema (C4).

## 4. Decisões do dono (decididas em 19/12/2026)

O dono respondeu *"1. aceito todas"* (chat, 19/12/2026) à tabela com as sete decisões e a recomendação de cada uma. Vale a opção
marcada como recomendada: F-CCT-1 (a), F-CCT-2 (a), F-CCT-3 (b), F-CCT-4 (a), F-CCT-5 (a), F-CCT-6 (a) e F-CCT-7 (a). As outras
ficam como registro. **Isto não é `executa`.** Nota: [[D-2026-12-19-DP-CONVENCAO]].

### F-CCT-1 — Onde se escolhe a convenção?

- (a) **No estabelecimento (recomendado).** Cada CNPJ tem a sua e o empregado a herda. É como a clínica define (cl. 3ª e 88ª).
- (b) Na empresa inteira. Mais simples, mas não atende filiais com atividades diferentes.
- (c) Em cada empregado. Mais flexível e mais fácil de errar.

### F-CCT-2 — E a empresa que é salão e clínica ao mesmo tempo?

- (a) **Uma convenção por CNPJ, escolhida por uma pessoa com o contador (recomendado).** CNPJs diferentes podem ter
  convenções diferentes.
- (b) Uma por setor do mesmo CNPJ. Contraria a cl. 88ª, §2º, da clínica.
- (c) Aplicar sempre a mais vantajosa a cada item. Pode misturar convenções sem base.

### F-CCT-3 — E se o piso novo ainda não saiu no dia de pagar?

- (a) Não calcula até alguém cadastrar o piso. Mais seguro, mas pode atrasar o pagamento.
- (b) **Não calcula, salvo se uma pessoa confirmar o último piso como provisório (recomendado).** Vale para uma competência,
  fica registrado e marca a folha para acertar a diferença. Nunca é automático.

### F-CCT-4 — E o estabelecimento sem convenção informada?

- (a) **Não calcula até escolher a convenção ou declarar "nenhuma se aplica", com motivo (recomendado).**
- (b) Calcula só pela lei e avisa. É mais cômodo, mas pode pagar abaixo do piso.

### F-CCT-5 — O que entra primeiro?

- (a) **Convenção, REPIS, piso e hora extra; depois adicional por tempo; por fim reajuste e vale-compra (recomendado).** A hora
  extra não depende de resposta do contador. O adicional por tempo depende (Q4 e Q5).
- (b) Tudo junto. Demora mais e fica preso às dúvidas do contador.

O que custa adiar cada parte, na opção (a):

| Parte | Custo de adiar |
|---|---|
| Hora extra (não adiar) | Clínica sem REPIS, esteticista de R$ 2.871: R$ 65,25 a menos a cada 10 horas, sem aviso |
| Adicional por tempo (PR-3) | Quem já completou período **não calcula** no sistema: um ano no salão, dois ou três na clínica. Fica fora até Q4 e Q5 |
| Reajuste e vale-compra (PR-4) | Só aviso; uma pessoa confere e paga fora do cálculo |

### F-CCT-6 — O reajuste anual muda o salário sozinho?

- (a) **Não: avisa quem ficou abaixo e uma pessoa altera (recomendado).** Há compensações e proporcionais.
- (b) Sim, com confirmação em lote. Pode vir depois.

### F-CCT-7 — E se o certificado, a convenção ou a unidade muda no meio do mês?

- (a) **Dividir o mês pela data da mudança e aplicar a cada trecho a sua regra (recomendado).** Paga o devido em cada dia, e o
  motor já divide o mês quando muda o contrato. Custo: naquele mês, a hora extra precisa de data; sem data, não calcula.
- (b) Usar a regra do fim do mês no mês todo. **Descartada:** com REPIS desde 12/10, a esteticista teria 2.425,00 no mês, quando
  os 11 primeiros dias seguem o piso de 2.871,00 e o total é 2.588,53. Faltariam R$ 163,53.
- (c) Não calcular e pedir conferência. Não paga errado, mas para a folha de todos da unidade no mês da mudança. É o que
  vale quando falta dado para dividir.

## 5. Quem responde o quê

| Tipo | Itens |
|---|---|
| **Convenção** (já escrito) | C1 a C13 e S1 a S11 (com C2-A e S6-A), com a cláusula ao lado |
| **Regra já decidida no projeto** | Maior entre lei e convenção na hora extra; piso proporcional à jornada (F-DPF-6) |
| **Escolha de produto** | F-CCT-1 a F-CCT-7 (decididas, §4) e os nomes de tabela, chave e pendência |
| **Só contador, advogado ou sindicato** | Q1 a Q14 |

- **Q1.** Qual convenção vale para a empresa mista e como provar a atividade preponderante?
- **Q2.** Na clínica, qual piso vale para quem entrou antes do corte: 01/04/2026 sem REPIS (cl. 5ª) e **01/01/2026 com REPIS**
  (cl. 4ª)? Até a resposta, esses empregados não calculam.
- **Q3.** Os 3% de abril incidem sobre o salário já corrigido (8,15%) ou somam 8%? A cl. 6ª, §3º, diz "totalizando 8%".
- **Q4.** O adicional por tempo do salão incide sobre piso, salário fixo ou remuneração com comissão? A cl. 17ª não diz. A
  natureza salarial e os reflexos já estão no dossiê `pesquisas-legais/salao-cct-adicional-tempo-servico/`.
- **Q5.** Como tratar biênio e triênio já adquiridos e a mudança de uma convenção para outra?
- **Q6.** Desde quando se paga o vale-compra da clínica? A cl. 18ª cita 1º de janeiro e início em 10/07/2026. E, no salão,
  os R$ 164,00 do REPIS continuam? O aditivo fixa R$ 250,00 e remete às "condições e valores" da convenção.
- **Q7.** Que função da convenção corresponde a cada cargo e CBO da empresa?
- **Q8.** Onde lei e convenção divergem, qual prevalece (CLT, art. 611-A; L-PES-7)?
- **Q9.** Com o limite semanal de 42 horas, os pisos de 180 e 120 horas do salão continuam valendo como estão? E a jornada de
  36 horas, que não é tempo parcial, pode receber o piso reduzido?
- **Q10.** A equivalência salarial alcança também a tabela de jornadas? A cl. 4ª, §1º, fala do piso "previsto nesta cláusula".
- **Q11.** Na clínica, a empresa acima do limite que pratica piso REPIS (cl. 3ª, §7º) pode pagar também hora extra a 50% e vale
  de R$ 210? E os 3% de abril (cl. 6ª, §3º), ela deve?
- **Q12.** O piso estadual de R$ 1.874,36 vale para quem tem piso menor na convenção, já que a Lei 12.640/2007, art. 2º,
  exclui e a cláusula manda adotar o maior? Responder por função: demais empregados, auxiliar de estética e consultor de
  beleza, micropigmentador e tatuador, recepcionista e auxiliar administrativo. Em jornada menor, é proporcional?
- **Q13.** Com salário fixo abaixo do piso, a hora extra e o noturno partem do salário do contrato ou do piso?
- **Q14.** Certificado emitido durante o ano vale desde a emissão ou desde 01/01/2026 (cl. 3ª, §5º)? Até a resposta, vale só a
  data escrita no documento.

Nada foi enviado a sindicato, contador ou terceiros.

## 6. O que não foi conferido

1. O motor não foi executado na comparação de jornadas: a conta refez a fórmula do código com os parâmetros dele.
2. Pisos de 2027 da clínica: não existem na fonte lida.
3. Piso estadual: a página da Lei 18.471/2026 não mostra o dia da publicação. Publicada ainda em maio, vale desde 01/06/2026;
   confirmar no Diário Oficial antes de cadastrar. O alcance por função é a Q12.
4. Se há aditivo posterior da clínica: conferir de novo no Mediador antes de cadastrar.
5. Nas duas convenções não há regra de adicional noturno nem de quebra de caixa, por busca no texto; vale a lei, já no F2.

## 7. Fontes

- Ministério do Trabalho, Sistema Mediador: `MR011267/2026` (SP003636/2026) e `MR008673/2026` (SP006651/2026), lidos no
  original em 19/12/2026.
- Aditivo `MR060354/2026` (SP009373/2026, registrado em 30/09/2026): cópia do Mediador em
  `pesquisas-legais/parecer-salao-sp-4-pessoas/docs/D58_ResumoVisualizar.txt`, lida em 19/12/2026.
- Cópia do Mediador da clínica em `pesquisas-legais/parecer-salao-sp-4-pessoas/docs/D57_ResumoVisualizar.txt`.
- Assembleia Legislativa de SP, lidas em 19/12/2026:
  [Lei 18.471/2026](https://www.al.sp.gov.br/repositorio/legislacao/lei/2026/lei-18471-27.05.2026.html) e
  [Lei 12.640/2007, texto compilado](https://www.al.sp.gov.br/repositorio/legislacao/lei/2007/lei-12640-11.07.2007.html).
- Código nas bases do cabeçalho. Nenhuma regra veio de resumo de terceiro.

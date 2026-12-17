# BE-INCR-DP-PATERNIDADE — Licença e salário-paternidade de 2027 (BRIEF, nó PES-4, parte da F3)

> **Sessão:** planejamento, 16/12/2026. Produz decisão, não código.
> **Autorização (dono, chat, 2026-12-16, relatada pelo Maestro):** *"Pode mandar o executa"*, para escrever este BRIEF.
> **Executa do código (dono, questionário, 2026-12-16, relatado pelo Maestro):** PR-1 e PR-2, um por vez, sem merge.
> PR-3 e PR-4 **não** têm `executa`. Cédula: [[D-2026-12-16-DP-PATERNIDADE]].
> **Passo 1 (a autorização cobre o item?):** cobre. O item é o G1 de `D-2026-11-14-DP-ESCOPO-LACUNAS-2` (F3 + F4) e a
> linha A5 da `FILA-ORDEM.md` ("A F3 da folha não tem BRIEF").
> **Base lida:** `origin/main` `8e4a18afc`; `origin/integration/dp-f2-motor` `14adb6296` (motor do F2, fora da `main`).
> **Forks:** F-PAT-1, 2, 3, 4, 6, 7 e 9 decididos em 16/12 e F-PAT-11 e 12 em 17/12/2026 (§4). **F-PAT-5, 8 e 10 abertos**,
> com o contador; são do PR-3.
> **Emenda de 17/12/2026** (lacuna `L-20261217-201259-c417`): responsável sobrevivente separado de adoção e guarda no motivo 48.
> **Escopo:** parâmetro legal, cadastro do afastamento e cálculo do holerite. Fora: S-2230 e S-1200 (F4), reembolso e
> patronal (F5 e regulamento), rescisão e férias (resto da F3).
> **Fontes:** §1.1. O que não foi possível confirmar está no §5.

## TLDR (2 linhas)

A licença passa de 5 para **10 dias em 01/01/2027** e vira benefício da Previdência pago pela empresa, com rubrica própria.
Autorizados o **PR-1 (só parâmetro legal)** e o **PR-2 (cadastro)**, que não dependem do F2 PR-5; o holerite espera o motor.

## 0. Fatos consumados (conferidos no código)

Grau **V** = lido no arquivo. Caminhos relativos a `server/src/features/dp/`, salvo indicação.

| # | Fato na `main` | Onde | Grau |
|---|---|---|---|
| 1 | Nenhuma folha é calculada pela API: motor e rota não estão na `main` | `models/folha/` só tem calculadoras; F2 BRIEF §10 | V |
| 2 | Motivos 46 a 52 da Tabela 18 carregados, desde 2027-01-01 | `server/prisma/data/legal_parameters_dp_v1.sql:441-447` | V |
| 3 | Naturezas 4052, 4053, 9928 e 9929 carregadas, desde 2026-12-01 | mesmo arquivo, `:167-168` e `:258-259` | V |
| 4 | Incidências de CP 23, 24, 27 e 28 carregadas | mesmo arquivo, `:279-284` | V |
| 5 | **Não existe** linha com 10, 15 ou 20 dias | busca nas cargas do DP | V |
| 6 | O cadastro aceita motivo 46 com início ≥ 2027-01-01 e recusa antes | `services/DpAfastamentoFeriasService.ts:192` | V |
| 7 | O cadastro só confere início do vínculo e sobreposição. Aceita motivo 46 com 3 ou 300 dias | mesmo arquivo, `:175` | V |
| 8 | `DpAfastamento` tem motivo, início, fim e observação. Não guarda a data do nascimento ou da adoção | `server/prisma/schema.prisma:4214` | V |
| 9 | O afastamento pago pela empresa só conhece o art. 60 § 3º (doença) | `models/folha/afastamento.ts:24`, `:35`, `:48` | V |
| 10 | As chaves de `FOLHA_REGRA` são catálogo fechado em código | `models/regrasFolha.ts:22-40` | V |
| 11 | Há leitor pontual por data, que serve de molde | `models/regrasFolha.ts:96`, `:155`, `:168` | V |
| 12 | 19 rubricas, nenhuma de paternidade | `models/rubricas/catalogo.ts:46-230` | V |
| 13 | `DpVinculo.dataTermino` não tem motivo de desligamento nem trava de estabilidade | `server/prisma/schema.prisma`, `DpVinculo` | V |
| 14 | Não existe indicador de Empresa Cidadã no servidor | busca em `server/` | V |

No ramo do motor (`origin/integration/dp-f2-motor`, **fora** da `main`):

| # | Fato | Onde | Grau |
|---|---|---|---|
| 15 | Só o motivo `'03'` tem regra; o resto vira `SEM_REGRA` | `models/folha/fatiar.ts:22`, `:54` | V |
| 16 | `SEM_REGRA` gera pendência bloqueante: **o vínculo não calcula** (não sai valor errado em silêncio) | `models/folha/motor.ts:273-279` | V |
| 17 | A base do INSS do segurado só soma incidência `11`; o código 23 ficaria **fora** da base | `models/folha/motor.ts:81` | V |
| 18 | A fatia paga pela empresa usa sempre a rubrica `AFASTAMENTO_EMPRESA_15D` | `models/folha/motor.ts:365` | V |

### 0.1 O que acontece se nada entrar até 01/01/2027

- **No sistema:** nada quebra, porque nenhuma folha roda hoje (fato 1). Quando o motor entrar, o vínculo com motivo 46 a 52
  trava com pendência visível (fato 16).
- **Na empresa:** a obrigação corre fora do sistema. São 10 dias, pagamento integral, rubrica separada e estabilidade.
- **Saída manual provisória:** existe e não precisa de código.
  1. Cadastrar o afastamento com motivo 46 (nascimento) ou 48 (adoção ou guarda), com início na data do fato e fim no 10º
     dia. O sistema **não** avisa se a duração estiver errada. O **responsável sobrevivente** também usa o 48, mas não segue
     essas datas: goza o período todo ou o restante, o mais favorável (R22), e recebe direto da Previdência (R11).
  2. O contador calcula e paga o holerite **fora do Luminaris**, com o salário-paternidade em rubrica própria.
  3. Anotar à mão o fim da estabilidade e guardar a certidão ou o termo de guarda para o reembolso.
- **O que não fazer:** lançar como salário comum ou como motivo 03. O primeiro mistura o principal na base patronal; o
  segundo paga e classifica como doença.
- **A janela começa antes:** nascimentos de **23/12 a 31/12/2026** já levantam a dúvida de transição (F-PAT-1).

## 1. Regras com base legal

### 1.1 Fontes lidas

| Ref | Fonte | Leitura | SHA-256 (início) |
|---|---|---|---|
| [L] | Lei 15.371, de 31/03/2026, **lida inteira**: <https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/l15371.htm> | 16/12/2026 | `ef3cc1b3beb590fe` |
| [D] | Lei 15.371 no DOU de 01/04/2026, edição 62, seção 1, pp. 1 a 3: **comparada com [L], sem diferença** de palavra ou número | 16/12/2026 | no dossiê do PR-1b |
| [P] | Parecer PGFN SEI 4140/2026/MF, trechos decisivos: <https://dadosabertos.pgfn.gov.br/Portal_da_Cidadania_Tributaria/Parecer%20SEI%20N%c2%ba%204140-2026-MF.pdf> | 16/12/2026 | `ecec1cfc5b08a1fd` |
| [N] | eSocial, Nota Técnica S-1.3 07/2026 rev. 20/10/2026, § 3.5 | 16/12/2026 | `717fbef9272d5b90` |
| [T] | eSocial, tabelas do leiaute S-1.3 NT 08/2026 (Tabelas 03 e 18) | 16/12/2026 | `d2e19152` |
| [M] | eSocial, MOS S-1.3 consolidado até a NO 13/2026, publicado em 02/12/2026 | 16/12/2026 | `999d0cd0c246ca71` |
| [CF] | Constituição, art. 248 e ADCT art. 10 § 1º | cópia do repositório: `pesquisas-legais/brief-pes4-f0-f1/docs/D12_constituicao-htm.txt:6856`, `:6944` | – |
| [F] | Lei 8.036/1990, art. 15 | `pesquisas-legais/brief-pes4-f0-f1/docs/D04_lei-8036-1990-05-11.txt:369-381` | – |
| [R] | Dec. 9.580/2018 (RIR), art. 648 | `pesquisas-legais/brief-pes4-f2/docs/D11_d9580-htm.txt:8821` | – |

SHA-256 completo de [L], usado na carga: `ef3cc1b3beb590fe0c63baefa60cb37825542ff925ae9f72a19f8dcbca9ab140`.

As cópias de [CF], [F] e [R] são do acervo do repositório; não foram baixadas de novo em 16/12, porque o Planalto passou
a recusar conexões. `dp-obrigacoes-r2a.txt` não foi usado como fonte.

### 1.2 Regras

| # | Regra | Texto que sustenta |
|---|---|---|
| R1 | **Vigência:** 01/01/2027 | [L] art. 14: *"Esta Lei entra em vigor no dia 1º de janeiro de 2027."* |
| R2 | **Duração:** 10 dias (2027), 15 (2028), 20 (2029) | [L] art. 11: *"I – 10 (dez) dias, a partir de 1º de janeiro de 2027; II – 15 (quinze) dias, a partir de 1º de janeiro de 2028; III – 20 (vinte) dias, a partir de 1º de janeiro de 2029."* |
| R3 | **Os 20 dias são condicionais** à meta fiscal. Se ela não for cumprida, só valem no segundo exercício seguinte ao do cumprimento | [L] art. 11 § 1º: *"só será efetivada caso a meta apurada […] referente ao segundo ano tenha sido cumprida"*; § 2º |
| R4 | **Quem tem direito na folha:** o empregado (aqui, categorias 101 e 103), por nascimento, adoção ou guarda para adoção | [L] art. 2º: *"será concedida ao empregado, em razão de nascimento de filho, de adoção ou de guarda judicial para fins de adoção de criança ou de adolescente, sem prejuízo do emprego e do salário"* |
| R5 | **Contagem:** a partir da data do fato, não da escolha do empregado | [L] art. 2º § 1º: *"contado da data de nascimento de filho, de adoção ou de guarda judicial"* |
| R6 | **Vale também** no parto antecipado e no falecimento da mãe | [L] art. 2º § 6º |
| R7 | **Aviso:** 30 dias de antecedência, com atestado ou certidão; no parto antecipado o afastamento é imediato | [L] art. 3º e § 2º |
| R8 | **Estabilidade:** do início do gozo até 1 mês após o término | [L] art. 4º: *"É vedada a dispensa arbitrária ou sem justa causa do empregado no período entre o início do gozo da licença-paternidade até o prazo de 1 (um) mês após o término da licença."* |
| R9 | **Indenização em dobro** se a rescisão, depois do aviso e antes do gozo, frustrar a licença | [L] art. 4º, parágrafo único: *"será indenizado em dobro o período indicado no caput deste artigo"* |
| R10 | **Valor:** remuneração integral, proporcional à duração. No salário variável, média dos 6 últimos meses | [L] art. 8º (Lei 8.213, 73-D): *"renda mensal igual à sua remuneração integral, proporcional à duração do benefício"*; art. 6º (CLT 393): *"calculado de acordo com a média dos 6 (seis) últimos meses de trabalho"* |
| R11 | **Quem paga:** a empresa, com reembolso | [L] art. 8º (8.213, 73-D § 1º): *"Cabe à empresa pagar o salário-paternidade devido ao respectivo empregado, efetivando-se o reembolso, em prazo razoável, observado o disposto no art. 248 da Constituição Federal, nos termos de regulamento."* ME e EPP também (§ 2º). **Exceção, responsável sobrevivente:** Lei 8.213, art. 71-B § 2º, na redação de [L]: *"O benefício será pago diretamente pela Previdência Social durante o período entre a data do óbito e o último dia do término do benefício originário"* |
| R12 | **Teto:** a lei não aplica o teto do INSS ao valor. O limite é o do art. 37, XI, da CF | [L] 73-D; [CF] art. 248: *"observarão os limites fixados no art. 37, XI"* |
| R13 | **Empregado de MEI** e trabalhador avulso recebem direto da Previdência | [L] 73-D § 3º |
| R14 | **Sócio e contribuinte individual** recebem direto da Previdência: fora da folha | [L] 73-E |
| R15 | **INSS do empregado incide** | [L] art. 7º (Lei 8.212, 28 § 9º "a"); [P] itens 97–104 |
| R16 | **INSS patronal e terceiros não incidem**, para fatos geradores a partir de 01/01/2027 | [P] itens 87–88 e 97–104 |
| R17 | **Rubrica própria**, com principal separado da prorrogação | [P] item 90 |
| R18 | **Empresa Cidadã:** mais 15 dias, além do período obrigatório. Custo da empresa, deduzido do IRPJ só no lucro real e vedado como despesa operacional | [L] arts. 9º–10 (Lei 11.770, art. 1º, II): *"por 15 (quinze) dias a duração da licença-paternidade, além do período obrigatório fixado em lei"*; [R] art. 648 |
| R19 | **Criança ou adolescente com deficiência:** mais 1/3 do período desta lei | [L] art. 12: *"o período de licença estabelecido nesta Lei será acrescido de 1/3 (um terço)"* |
| R20 | **Internação** da mãe ou do bebê ligada ao parto: prorroga, e o prazo volta a correr na alta que ocorrer por último | [L] art. 6º (CLT 392 § 8º); 8.213, 73-G |
| R21 | **Equiparação à maternidade** (duração e estabilidade): mãe ausente no registro, ou adoção só pelo pai | [L] art. 6º (CLT 392-D); motivos 51 e 52 [T] |
| R22 | **Falecimento** da mãe ou do pai: quem assume goza o período todo ou o restante, o mais favorável. Não se aplica se a criança falecer ou for abandonada. Não fica preso à contagem da data do fato (R5) | [L] art. 6º (CLT 392-B): *"por todo o período da licença-maternidade ou da licença-paternidade ou pelo tempo restante a que teria direito a mãe ou o pai falecido, o que for mais favorável"*; CLT 473 § 1º: *"ressalvado o disposto […] no art. 392-B"* |
| R23 | **Adoção conjunta:** uma licença-maternidade e uma paternidade | [L] art. 6º (CLT 392-A § 5º) |
| R24 | **Férias** logo após a licença, se pedidas com 30 dias de antecedência. A licença não é falta para as férias | [L] art. 6º (CLT 134 §§ 4º–5º; 131, II) |
| R25 | **Suspensão** por violência doméstica ou abandono material, *"nos termos de regulamento"* | [L] art. 2º §§ 3º–5º; 8.213, 73-H |
| R26 | **FGTS:** deve incidir. *Inferência:* a Lei 8.036 exclui só as parcelas do art. 28 § 9º da 8.212, e a nova alínea "a" põe o salário-paternidade como exceção | [F] art. 15 e § 6º; [L] art. 7º. Contador confirma |
| R27 | **eSocial:** motivos 46 a 52 desde 01/01/2027; S-2230 obrigatório para empregado do RGPS. Leiaute em produção desde 14/12/2026 | [T] Tabela 18; [M] pp. 260 ss.; [N] § 3.5 |

### 1.3 Regulamento do reembolso

**Não encontrei publicado.** A prova oficial mais recente é o MOS de 02/12/2026, § 24.1: *"As orientações relativas aos
códigos de incidências das rubricas referentes ao salário-paternidade só serão inseridas no MOS após a publicação da
regulamentação do pagamento deste benefício."* As buscas de 16/12 não acharam decreto, IN ou portaria. Isso não exclui um
ato publicado entre 02/12 e 16/12. O dever de pagar do art. 73-D não espera o regulamento; o reembolso, sim.

### 1.4 Transição

A lei **não traz regra** para nascimento antes de 01/01/2027 nem para licença que atravessa a virada do ano. O regime
antigo são 5 dias, pagos pela empresa ([CF] ADCT art. 10 § 1º; CLT 473, III, na redação da Lei 14.457/2022). O parecer
[P] também não trata da licença que cruza a virada. As leituras e a decisão estão no F-PAT-1.

## 2. Divisão em PRs

Limite por PR: 15 arquivos e 800 linhas. Os tamanhos abaixo são estimativas.

| PR | Conteúdo | Depende de | Itens | Tamanho | Muda comportamento? |
|---|---|---|---|---|---|
| **PR-1** | Parâmetro legal com vigência e leitor pela data do fato | Só da `main` | 1–7 | ~8 arquivos, ~300 linhas | Não. Dado novo, sem consumidor |
| **PR-2** | Cadastro: data do fato, duração conferida, estabilidade visível | PR-1 | 8–15 | ~12 arquivos, ~550 linhas | Sim: duração errada passa a dar 400 |
| **PR-3** | Cálculo: rubrica, fatiamento, base do INSS, goldens | PR-2 e **motor do F2 na `main`** (PR-3/PR-4/ponte) | 16–24 | ~12 arquivos, ~650 linhas | Sim: o vínculo deixa de travar |
| **PR-4** | Prova pela API: folha de 2027 com licença | PR-3 e **F2 PR-5** | 25–27 | ~4 arquivos, ~300 linhas | Não (testes e seed) |

### 2.1 O que depende do F2 PR-5

| Entrega | Precisa do motor na `main`? | Precisa do F2 PR-5? |
|---|---|---|
| Dias por vigência (PR-1) | — | — |
| Cadastro, duração e estabilidade (PR-2) | — | — |
| Conta do salário-paternidade como função pura (PR-3) | ✓ | — |
| Holerite gravado, rota e folha marcada `desatualizada` ao editar o afastamento | ✓ | ✓ |

**Recomendação:** PR-1 antes de 01/01/2027; PR-2 em seguida. Os dois sozinhos **não** pagam ninguém: tiram o número legal
da cabeça do operador e impedem cadastro com duração errada. O holerite segue manual até o F2 PR-5.

### 2.2 O PR-1 sai em três

O dossiê com os textos do DOU passa do limite junto com o código. Por isso o PR-1 foi dividido (Maestro, 16/12). Cada um
sai da `main` e volta para ela, sem empilhar. Ordem de merge: 1a, 1b, 1c.

| PR | Conteúdo |
|---|---|
| **PR-1a** | Este BRIEF e a cédula [[D-2026-12-16-DP-PATERNIDADE]] |
| **PR-1b** | Dossiê `pesquisas-legais/dp-paternidade-2027-dou/` (três páginas do DOU) |
| **PR-1c** | Itens 1 a 7 e dossiê `pesquisas-legais/dp-paternidade-2027/` (texto do Planalto) |

## 3. Checklist de comportamentos

### PR-1 — parâmetro legal

1. Chaves novas em `FOLHA_REGRA_CHAVES_INT`: `PATERNIDADE_DIAS`, `PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS`,
   `PATERNIDADE_EMPRESA_CIDADA_DIAS` e `PATERNIDADE_ESTABILIDADE_MESES`.
2. Linhas `PUBLISHED`, com `fonte`, `fonteUrl` e `fonteSha256` completo de [L]:

   | Chave | Valor | De | Até | Base |
   |---|---|---|---|---|
   | `PATERNIDADE_DIAS` | 10 | 2027-01-01 | 2027-12-31 | art. 11, I |
   | `PATERNIDADE_DIAS` | 15 | 2028-01-01 | 2028-12-31 (F-PAT-3) | art. 11, II |
   | `PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS` | 4 (F-PAT-2) | 2027-01-01 | 2027-12-31 | art. 12 |
   | `PATERNIDADE_ACRESCIMO_DEFICIENCIA_DIAS` | 5 | 2028-01-01 | 2028-12-31 | art. 12 (15 ÷ 3, exato) |
   | `PATERNIDADE_EMPRESA_CIDADA_DIAS` | 15 | 2027-01-01 | aberto | Lei 11.770, art. 1º, II |
   | `PATERNIDADE_ESTABILIDADE_MESES` | 1 | 2027-01-01 | aberto | art. 4º |

3. **Não** carregar 20 dias em 2029: a lei condiciona (R3).
4. Leitor `regrasPaternidade(fotografia, dataFato)`, no molde de `mesesFerias`. Data sem linha ⇒ `PARAMETRO_LEGAL_AUSENTE`.
5. As chaves **não** entram em `regrasFolha()`. Se entrassem, toda folha de 2026 falharia por parâmetro ausente.
6. Migração só de dados (`INSERT OR IGNORE`), com carga própria. A carga `legal_parameters_dp_regras_v1.sql` não muda,
   porque o teste dela congela contagem e hash.
7. O acréscimo é gravado em **dias por vigência**, não como fração em código. Se o regulamento arredondar diferente do
   F-PAT-2, troca-se o dado.

### PR-2 — cadastro

8. `DpAfastamento.dataFato` (data, opcional no banco): nascimento, adoção ou guarda. Obrigatória para os motivos 46 a 52;
   recusada nos demais. Para o responsável sobrevivente, continua sendo o nascimento, a adoção ou a guarda, e **não** o óbito.
   `DpAfastamento.responsavelSobrevivente` (sim ou não, opcional no banco): obrigatório no 48, recusado nos demais (F-PAT-11).
9. O motivo já diz o tipo do trecho, então não há campo de deficiência nem de Empresa Cidadã por pessoa. A licença é a
   sequência de afastamentos com a mesma `dataFato`: 46 ou 48 (principal), 50 (acréscimo), 49 (internação), 47 (prorrogação).
10. Principal de nascimento (46), adoção ou guarda (48) com início ≠ `dataFato` ⇒ 400 (R5).
11. O mesmo principal com `fim` diferente de `dataFato + dias − 1` ⇒ 400, com os dias esperados e a fonte. `fim` vazio ⇒ o
    sistema preenche. Motivo 50 idem, com os dias do acréscimo, encostado no principal.
    - **Responsável sobrevivente (48):** os itens 10 e 11 **não** se aplicam. Período inteiro ou restante, com início no
      óbito ou depois, nunca dá 400 por início ou duração (R22). `fim` vazio fica vazio. A resposta leva o aviso
      "duração não conferida". Sobrevivente que assume a licença-**maternidade** não é 48: é o motivo 20 [T].
    - O campo `responsavelSobrevivente` distingue os dois casos do 48 (F-PAT-11 (a)).
    - Acréscimo (50) de um principal sem duração conferida (sobrevivente, 51 ou 52): aceito, com o mesmo aviso. Sem principal
      de mesma `dataFato` ⇒ 400. Se o principal mudar depois, o 50 que deixou de encostar nele passa a sair com o aviso.
12. Motivo 47 (Empresa Cidadã) fica **fora** (F-PAT-4 (c)): não é calculado nem conferido. O PR-2 descreve o que o cadastro
    faz com ele.
13. Motivos 49, 51 e 52: aceitos sem conferir duração, com aviso "duração não conferida" (F-PAT-9).
14. A leitura do afastamento devolve `estabilidadeAte`, contada do último dia da sequência (F-PAT-6). Definir
    `dataTermino` dentro dela gera aviso (F-PAT-7). Motivos 51 e 52: sem data, com aviso; sobrevivente: 1 mês (F-PAT-12 (a)).
    Hoje `dataTermino` só entra na criação do vínculo, antes de existir afastamento; por isso o aviso sai na resposta do
    afastamento, e `DpVinculoService` não muda. Fim em aberto ou fato sem parâmetro vigente ⇒ sem data, com aviso.
15. Auditoria segue sem `motivo`, `dataFato` e `responsavelSobrevivente`: o motivo 50 revela deficiência. Mensagem de erro não leva nome.

### PR-3 — cálculo

16. Rubrica `SALARIO_PATERNIDADE`: natureza 4052, CP 23, categorias 101 e 103, cálculo `CONTRATUAL`.
17. Rubrica `PRORROGACAO_PATERNIDADE_EMPRESA_CIDADA`, separada (R17). **Natureza e incidência pendentes**: não há código
    específico na Tabela 03 lida. Sem isso definido, motivo 47 continua em pendência bloqueante.
18. `fatiar` ganha quem paga por motivo: 03 segue como hoje; 46, 48 de adoção ou guarda e 50 ⇒ empresa, todos os
    dias. 48 de responsável sobrevivente ⇒ Previdência, sem linha da empresa (R11).
19. O motor escolhe a rubrica pelo motivo, não mais fixo em `AFASTAMENTO_EMPRESA_15D`.
20. A base do INSS **do segurado** passa a somar CP `11` e `23`. A base patronal do F5 **não** pode reaproveitar essa soma.
21. Valor: 10 dias = 10/30 do salário, e salário + paternidade nunca passa do salário mensal (F-PAT-8).
22. A rubrica entra na remuneração comparada ao salário mínimo e ao piso, como o afastamento de 15 dias.
23. Vínculo com salário variável ou por hora ⇒ pendência bloqueante no primeiro corte (F-PAT-5).
24. `MOTOR_VERSAO` sobe. Folhas antigas se reproduzem pelo snapshot.

### PR-4 — prova pela API

25. Seed com um empregado fictício e nascimento em 2027, escrito pelos serviços.
26. `POST /dp/folhas/:id/calcular` devolve o holerite com as duas linhas; editar o afastamento marca `desatualizada`.
27. Outro dono recebe 404 na folha e no afastamento.

### 3.1 Contratos (esboço)

```ts
// PR-1 — models/regrasFolha.ts
export interface RegrasPaternidade {
  dias: ValorRegra<number>;
  acrescimoDeficienciaDias: ValorRegra<number>;
  empresaCidadaDias: ValorRegra<number>;
  estabilidadeMeses: ValorRegra<number>;
}
export function regrasPaternidade(fotografia: readonly LinhaLegal[], dataFato: string): RegrasPaternidade;

// PR-2 — models/folha/licencaPaternidade.ts (pura, sem I/O)
export function periodoPaternidade(dataFato: string, dias: number): { inicio: string; fim: string };
export function estabilidadeAte(fimDaLicenca: string, meses: number): string; // usa somaMeses (models/ferias.ts:33)
```

```prisma
// PR-2 — DpAfastamento (duas colunas, sem tabela nova)
dataFato String? // YYYY-MM-DD; nascimento, adoção ou guarda; só nos motivos 46 a 52
responsavelSobrevivente Boolean? // só no motivo 48
```

HTTP: nenhuma rota nova. Os corpos de criar e editar afastamento ganham `dataFato?` e `responsavelSobrevivente?`; a resposta
ganha os dois, `estabilidadeAte` e `avisos` (código e detalhe). `reason` novos: `DP_PATERNIDADE_DURACAO_INVALIDA`,
`DP_PATERNIDADE_DATA_FATO_OBRIGATORIA` e `DP_PATERNIDADE_SOBREVIVENTE_OBRIGATORIO`.

### 3.2 write_set

| PR | Arquivos |
|---|---|
| PR-1c | `pesquisas-legais/dp-paternidade-2027/`; `server/src/features/dp/models/regrasFolha.ts`; `server/prisma/data/legal_parameters_dp_paternidade_v1.sql` (novo); `server/prisma/migrations/<data>_legal_parameters_dp_paternidade/migration.sql` (novo); `server/test/helpers/templateDb.ts` (o teste `templateDbSeeds` exige a carga nova na lista); `server/src/features/dp/models/__tests__/regrasPaternidade.test.ts` (novo); `server/src/features/dp/README.md` |
| PR-2 | `server/prisma/schema.prisma`; migração das duas colunas; `models/folha/licencaPaternidade.ts` (novo) e teste; `dtos/DpAfastamentoFeriasDto.ts`; `dtos/DpRespostasDto.ts`; `repositories/IDpAfastamentoFeriasRepository.ts`; `services/DpAfastamentoFeriasService.ts`; `models/erros.ts`; testes do serviço; `server/src/routes/docs/dp.paths.ts`; `README.md`; contratos gerados |
| PR-3 | `models/rubricas/catalogo.ts`; `models/rubricas/published.json`; `models/folha/rubricaCalculo.ts`; `models/folha/fatiar.ts`; `models/folha/motor.ts`; `models/folha/licencaPaternidade.ts`; snapshot; goldens e testes |
| PR-4 | Seed do DP e testes de integração |

### 3.3 Migração

- **PR-1:** só dados. **PR-2:** duas colunas anuláveis (`dataFato` e `responsavelSobrevivente`), sem preencher registros antigos.
- A fila de migração é serial na frota: o executor **pede a vez ao Maestro** antes de numerar. A última na `main`
  lida é `20261218120000_br_product_fiscal_profiles`; a nova precisa de data maior.
  Vez do PR-2 dada em 17/12/2026: `20261221120000_dp_afastamento_paternidade`.
- Se o item `datedRule` do `LEGAL-REGRAS` (VG-11) entrar antes, nada muda: 10 → 15 → 20 é número por vigência, não regra de
  forma nova.

### 3.4 Testes que provam cada regra

| Regra | Teste | PR |
|---|---|---|
| R1 | Fato em 2026-12-31 ⇒ `PARAMETRO_LEGAL_AUSENTE`; em 2027-01-01 ⇒ 10, com o id da linha | 1 |
| R2 | 2027-12-31 ⇒ 10; 2028-01-01 ⇒ 15 | 1 |
| R3 | 2029-01-01 ⇒ ausente, e não 15 nem 20 | 1 |
| R19 | Acréscimo em 2027 ⇒ valor do F-PAT-2; em 2028 ⇒ 5 | 1 |
| Item 5 | `regrasFolha` em 2026-03-15 continua igual ao teste atual | 1 |
| Item 6 | A migração contém a carga e só insere; contagem e hash fixados | 1 |
| R2, R5 | Fato em 2027-02-10 ⇒ 10/02 a 19/02. Fim em 18/02 ou 20/02 ⇒ 400 | 2 |
| R5 | Fato em 2027-12-28 ⇒ dias conforme o F-PAT-1, atravessando o ano | 2 |
| R5 | Motivo 48 de **adoção** com início fora da `dataFato` ⇒ 400 e nada gravado | 2 |
| R22 | Motivo 48 de **sobrevivente**, fato em 2027-02-10 e óbito em 2027-02-14: 14/02 a 23/02 (inteiro) e 14/02 a 19/02 (restante) ⇒ aceitos, com aviso | 2 |
| R8 | Licença até 2027-02-19 ⇒ `estabilidadeAte` 2027-03-19; caso de fim de mês (31/01) | 2 |
| R18 | Motivo 47 não passa pela conferência de duração nem recebe dias da carga (F-PAT-4 (c)) | 2 |
| F-PAT-12 | 51 e 52 ⇒ `estabilidadeAte` vazio, com aviso; sobrevivente ⇒ 1 mês após o fim | 2 |
| Item 15 | O evento de auditoria não contém motivo, `dataFato` nem `responsavelSobrevivente` | 2 |
| Dono | Afastamento de outro dono ⇒ 404 e nada gravado | 2 |
| R10 | Salário R$ 3.000,00, fato em 10/02/2027 ⇒ paternidade R$ 1.000,00 + salário R$ 2.000,00 | 3 |
| R15 | Mesmo caso: o INSS do segurado é igual ao do mês sem licença | 3 |
| R16 | A soma da base patronal (só CP 11) exclui os R$ 1.000,00 | 3 |
| F-PAT-8 | Fato em 22/01 (mês de 31 dias) e em 19/02 (28 dias): o total continua R$ 3.000,00 | 3 |
| R12 | Salário acima do teto do INSS ⇒ paternidade sem corte; o INSS segue limitado | 3 |
| F-PAT-5 | Horista ou comissionista com motivo 46 ⇒ pendência, sem linhas | 3 |
| Regressão | Golden do motivo 03 fica idêntico | 3 |

## Critérios de aceite (DoR)

Cobrem só o que tem `executa`: PR-1 e PR-2. Saem do §3 e do §3.4, sem regra nova. PR-3 e PR-4 ganham os seus quando
forem autorizados. Não há chamada externa nesta entrega, então não há caso de falha externa.

1. **Dado** a carga do PR-1 aplicada, **quando** `regrasPaternidade` é lida com fato em 2027-01-01 e em 2028-01-01,
   **então** devolve 10 e 15 dias, com o id e a fonte da linha (R1, R2) — *Verificação:* `unit` (PR-1).
2. **Dado** a mesma carga, **quando** o fato é 2026-12-31 ou 2029-01-01, **então** o leitor falha com
   `PARAMETRO_LEGAL_AUSENTE`, sem usar a vigência vizinha (R1, R3) — *Verificação:* `unit` (PR-1).
3. **Dado** a folha de 2026-03-15, **quando** `regrasFolha` é lida com e sem a carga nova, **então** o resultado é idêntico
   (item 5) — *Verificação:* `unit` (PR-1).
4. **Dado** a migração do PR-1, **quando** o teste lê o arquivo, **então** ela contém o texto da carga e só tem
   `INSERT OR IGNORE` com id fixo, o que a deixa repetível (item 6) — *Verificação:* `unit` (PR-1).
5. **Dado** um afastamento de motivo 46 com fato em 2027-02-10, **quando** o fim vem vazio, **então** o sistema grava
   2027-02-19; **quando** vem 18/02 ou 20/02, **então** responde 400 com os dias esperados e a fonte, e nada é gravado
   (R2, R5, item 11) — *Verificação:* `integration` (PR-2).
6. **Dado** um afastamento de motivo 46 a 52 sem `dataFato`, ou de outro motivo com `dataFato`, **quando** é enviado,
   **então** responde 400 e nada é gravado (item 8) — *Verificação:* `integration` (PR-2).
7. **Dado** uma licença que termina em 2027-02-19, **quando** o afastamento é lido, **então** `estabilidadeAte` é
   2027-03-19, e definir `dataTermino` dentro dela gera aviso, sem impedir (R8, F-PAT-6, F-PAT-7) — *Verificação:*
   `unit` e `integration` (PR-2).
8. **Dado** um afastamento de outro dono, **quando** é lido ou editado, **então** responde 404 e nada é gravado —
   *Verificação:* `integration` (PR-2).
9. **Dado** um motivo 48 de responsável sobrevivente, com fato em 2027-02-10 e óbito em 2027-02-14, **quando** vem com
   14/02 a 23/02 ou com 14/02 a 19/02, **então** é gravado com o aviso "duração não conferida", sem 400; **dado** um motivo
   48 de adoção com início fora da `dataFato`, **então** responde 400 e nada é gravado (R5, R22, itens 10 e 11) —
   *Verificação:* `integration` (PR-2).

- [ ] **Não funcional:** 0 ocorrências de `motivo` e de `dataFato` no evento de auditoria do afastamento, e 0 nomes em
  mensagem de erro (item 15) — *Verificação:* `integration` (PR-2).

## Fora de escopo

- Cálculo do holerite e prova pela API (PR-3 e PR-4): descritos no §3, sem `executa`.
- Empresa Cidadã e motivo 47 como licença calculável ou conferida (F-PAT-4 (c)). O PR-1 só carrega o dado.
- Férias logo após a licença, adiadas pelo dono em 16/12.
- Os 20 dias de 2029, que dependem da meta fiscal (R3, F-PAT-3).
- Bloqueio da dispensa sem justa causa: fica para a rescisão da F3 (F-PAT-7).
- F-PAT-5, F-PAT-8 e F-PAT-10: abertos, com o contador.
- Licença-maternidade assumida pelo responsável sobrevivente (motivos 18 e 20): não é licença-paternidade.
- S-2230 e S-1200 (F4); reembolso e parte patronal (F5 e regulamento).

## 4. Forks — decididos 1, 2, 3, 4, 6, 7, 9, 11 e 12; abertos 5, 8 e 10

Cédula: [[D-2026-12-16-DP-PATERNIDADE]]. O texto de cada fork fica como foi apresentado ao dono.

### F-PAT-1 — Nascimento antes de 01/01/2027 e licença que cruza a virada

**Decidido em 16/12: (c).**

- **(a)** Vale a data do fato. Nascido em 2026: regra antiga, 5 dias. Nascido em 28/12/2027: 10 dias. *Custo:* zero; risco
  de negar dias a quem um juiz entenda ter direito.
- **(b)** Vale a lei em cada dia: a licença que ainda corre em 01/01 ganha os dias novos. *Custo:* regra a mais, e duas
  contas para a mesma licença (parte trabalhista, parte benefício).
- **(c)** Como (a), mas os nascidos de **23/12 a 31/12/2026** não são calculados pelo sistema e vão ao advogado, caso a caso.
- **Recomendação: (c).** A lei é omissa. O sistema segue a data do fato, e a janela curta tem decisão humana. Para quem
  precisar decidir antes do advogado, conceder os 10 dias é o lado de menor risco trabalhista, com reembolso incerto.

### F-PAT-2 — Arredondar o acréscimo de 1/3 (10 ÷ 3 = 3,33 dias)

**Decidido em 16/12: (a), 4 dias.**

- **(a)** Para cima: 4 dias, total 14. **(b)** Para baixo: 3 dias, total 13. **(c)** Não carregar e travar até o regulamento.
- *Custo:* igual nos três; é uma linha de dado. **Recomendação: (a).** A lei manda acrescer 1/3, e 3 dias ficam abaixo
  disso. O risco é o reembolso cobrir só 3 dias.

### F-PAT-3 — Como tratar 2029

**Decidido em 16/12: (a).**

- **(a)** Fechar os 15 dias em 31/12/2028: em 2029 o sistema para e pede o dado. **(b)** Deixar os 15 dias em aberto: se a
  meta for cumprida, o sistema concede 5 dias a menos sem avisar. **(c)** Carregar 20 dias já.
- **Recomendação: (a).** Custa publicar uma linha em 2028, com lembrete. (c) contraria o art. 11 § 1º.

### F-PAT-4 — Onde guardar a adesão à Empresa Cidadã

**Decidido em 16/12: (c). A Empresa Cidadã sai desta entrega.**

- **(a)** Parâmetro da instância com vigência, junto do `DpParametrosFolha`, que só nasce no F2 PR-5. **(b)** Coluna nova
  no cadastro da empresa já no PR-2. **(c)** Motivo 47 fora do primeiro corte, com pendência.
- **Recomendação: (c) agora e (a) depois do F2 PR-5.** A prorrogação também espera a natureza da rubrica (item 17).
  Se houver empresa aderente hoje, (b) passa a valer o custo: uma coluna e uma tela.

### F-PAT-5 — Salário variável e por hora (média de 6 meses)

**Aberto: contador, antes do PR-3.**

- **(a)** Travar com pendência; o contador calcula. **(b)** Informar a média à mão num lançamento novo. **(c)** Calcular
  pelo histórico de folhas, que só existe seis meses depois do F2 PR-5.
- **Recomendação: (a) no primeiro corte, (c) com as médias da F3.** (b) custa rubrica e validação extras, e aceita número
  sem prova.

### F-PAT-6 — De onde contar o mês de estabilidade

**Decidido em 16/12: (a).**

- **(a)** Do último dia da sequência inteira, com acréscimo, internação e prorrogação. **(b)** Só do fim do período legal,
  sem a prorrogação da Empresa Cidadã.
- **Recomendação: (a).** A lei fala em "término da licença"; é a leitura que evita demissão indevida. Custo igual.

### F-PAT-7 — Desligamento dentro da estabilidade

**Decidido em 16/12: (a) agora; o bloqueio da dispensa sem justa causa fica para a rescisão da F3.**

- **(a)** Aviso no cadastro, sem impedir. **(b)** Bloqueio total. **(c)** Bloqueio só na dispensa sem justa causa.
- **Recomendação: (a) agora e (c) na rescisão da F3.** Hoje o vínculo não guarda o motivo do desligamento, e (b) impediria
  também pedido de demissão e justa causa, que a lei permite.

### F-PAT-8 — Divisão do mês entre salário e salário-paternidade

**Aberto: contador, antes do PR-3.**

Na base de 30 dias, uma licença de 22 a 31/01 vale 9 dias comerciais, mas são 10 dias de benefício.

- **(a)** Primeiro o benefício (10/30); o salário fica com o resto (20/30). **(b)** Manter a conta atual do motor (9/30 e 21/30).
- **Recomendação: (a), com o contador.** O empregado recebe o mesmo total. Em (b) a empresa declara um dia a menos para
  reembolso, e em fevereiro declara dias a mais. *Custo:* ajuste no fatiamento, com teste próprio.

### F-PAT-9 — Casos especiais no primeiro corte (motivos 49, 51 e 52)

**Decidido em 16/12: (a).**

- **(a)** Cadastrar com aviso e travar o cálculo. **(b)** Calcular tudo já.
- **Recomendação: (a).** 51 e 52 seguem a licença-maternidade, que o F2 também não calcula; 49 depende de datas de alta que
  o sistema não guarda. (b) puxa a maternidade inteira para dentro deste BRIEF.

### F-PAT-10 — Publicar a rubrica antes do regulamento

**Aberto: contador, antes do PR-3.**

- **(a)** Publicar com natureza 4052 e CP 23, que já estão na tabela oficial, e marcar "não conferida pelo contador".
  **(b)** Esperar o regulamento e o MOS.
- **Recomendação: (a) para o principal; (b) para a prorrogação e o 13º.** Esperar deixaria o holerite travado por prazo
  indefinido. Se o MOS mudar o código, sobe nova versão da rubrica. O envio ao eSocial continua fora até a F4.

### F-PAT-11 — Como distinguir o responsável sobrevivente dentro do motivo 48

**Decidido em 17/12/2026 pelo dono: (a), *"Campo sim/não (Recomendado)"*.** A Tabela 18 usa o mesmo 48 para adoção, guarda e sobrevivente, mas a lei dá regras
diferentes de início, duração e pagador (R5, R11, R22).

- **(a)** Campo novo no afastamento, `responsavelSobrevivente` (sim ou não), obrigatório no 48 e recusado nos demais.
  *Custo:* mais uma coluna anulável na mesma migração da `dataFato`, e um dado pessoal a mais, fora da auditoria.
- **(b)** Sem campo: todo 48 entra só com aviso. *Custo:* zero, mas a adoção com data errada passa, e o PR-3 não sabe
  quem paga.
- **(c)** Deduzir pelo início diferente da `dataFato`. *Custo:* zero, mas adoção digitada errada vira sobrevivente em silêncio.
- **Recomendação: (a).** É a única que aceita o sobrevivente sem afrouxar a adoção, e o PR-3 precisa do mesmo dado.

### F-PAT-12 — Estabilidade nos motivos 51 e 52 e no responsável sobrevivente

**Decidido em 17/12/2026 pelo dono: (a), *"51/52 só com aviso (Recomendado)"*.** O item 14 soma 1 mês em todos os casos. Nos motivos 51 e 52 a lei manda usar a
estabilidade da maternidade (R21), e contar só 1 mês mostraria um prazo errado. Para o sobrevivente, o art. 4º fala em
"licença-paternidade" sem citar esse caso.

- **(a)** 51 e 52: `estabilidadeAte` vazio, com aviso "estabilidade segue a da maternidade". Sobrevivente: 1 mês após o fim
  da licença, como no art. 4º.
- **(b)** Os três vazios, com aviso. **(c)** Calcular já a estabilidade da maternidade nos motivos 51 e 52.
- **Recomendação: (a).** Não mostra prazo menor que o da lei e protege o sobrevivente. (c) traz a maternidade para dentro
  deste BRIEF, o que o F-PAT-9 já afastou. *Custo de (a) e (b):* igual.

## 5. Pendente de validação externa (não confirmado)

- **Regulamento do reembolso:** não localizado (§1.3). Prazo, documentos e forma do pedido desconhecidos.
- **Transição:** sem texto legal nem orientação oficial lida (advogado).
- **FGTS:** incidência inferida (R26). O Dec. 99.684/1990, regulamento do FGTS, não abriu em 16/12 (contador).
- **Imposto de renda do empregado:** nenhuma fonte lida trata do salário-paternidade. Não há isenção expressa no que
  li do RIR; proponho tributar como salário até o contador confirmar.
- **Código de FGTS e de IRRF da rubrica**, e natureza da prorrogação da Empresa Cidadã (contador).
- **13º do período de licença** (natureza 4053, CP 24): fica com o 13º da F3.
- **Lei 11.770 compilada:** não abriu. Usei a alteração feita pela própria Lei 15.371 e o RIR art. 648.
- **Sobrevivente com período inteiro a partir do óbito:** a CLT 392-B dá o gozo inteiro, mas a Lei 8.213, art. 71-B § 2º, fala em
  pagamento até o fim do benefício originário. Quem paga os dias que passarem desse fim é dúvida do PR-3 (contador).
- **Dia 1 da licença** quando o empregado trabalhou no dia do nascimento: a lei conta da data do fato; não há orientação
  oficial lida sobre esse dia.
- **Nascimentos de 23/12/2026 ao fim de janeiro de 2027:** o dono respondeu "Não" em 16/12. Se surgir um, vale o F-PAT-1 (c).

## 6. Insumos ausentes

- Parecer PGFN lido nos trechos decisivos, não inteiro.
- DOU de 01/04/2026: comparado em 16/12 com o texto do Planalto, por script, do preâmbulo à data. Sem diferença de palavra
  ou número; a comparação ignora pontuação, espaços e maiúsculas. As páginas entram no dossiê do PR-1b.

## 7. Encaixes registrados

| Encaixe | Onde entra |
|---|---|
| S-2230 dos motivos 46 a 52 e rubrica no S-1010/S-1200 | F4 |
| Base patronal sem o salário-paternidade, reembolso e DCTFWeb | F5, depois do regulamento |
| Dedução do IRPJ da prorrogação (só lucro real) | Apuração do lucro real |
| Indenização em dobro (R9) e aviso prévio de 30 dias (R7) | Rescisão, F3 |
| Férias logo após a licença (R24) | Férias, F3. **Diverge do G1**, que pede "na mesma entrega": hoje o sistema não tem pedido nem gozo de férias (`models/ferias.ts:60`), então não há onde ligar |
| Empregado de MEI (R13) | Fora: pagamento direto pela Previdência. O PR-3 deve gerar pendência se o empregador for MEI |

**Adiamento aceito (dono, 16/12):** o G1 pede estabilidade, férias contínuas e Empresa Cidadã na mesma entrega. Este plano
entrega a estabilidade no PR-2; as outras duas saem desta entrega ([[D-2026-12-16-DP-PATERNIDADE]]).

## 8. Achados fora de escopo (registrados, não planejados)

- O motivo **53** (licença-maternidade por atividade insalubre) está no leiaute NT 08/2026 e **não** está na carga da `main`,
  que conta 56 motivos (`models/__tests__/cargaDp.test.ts:49`).
- O repositório tem o MOS até a NO 12/2026. O vigente é o da NO 13/2026, de 02/12/2026.

## 9. Perfil previsto por PR (previsão, não decisão)

| PR | Perfil | Por quê |
|---|---|---|
| PR-1 | opus-baixo | Molde pronto; o cuidado é a fonte e a vigência |
| PR-2 | opus-medio | Validação em sequência de afastamentos e dado sensível |
| PR-3 | opus-alto | Mexe no motor, na base do INSS e nos goldens |
| PR-4 | opus-baixo | Testes pela API |

## 10. Riscos (incluindo os vieses do autor)

- **O prazo não salva o holerite.** Mesmo com o PR-1 e o PR-2 prontos, a folha de janeiro de 2027 com licença é manual.
- **Regulamento pode mudar o desenho:** arredondamento, documentos e códigos. Por isso os números ficam em dado.
- **Base patronal:** somar o código 23 à base do segurado e reaproveitar a soma no patronal cobraria INSS indevido. O teste
  do R16 existe para isso.
- **Dado sensível:** o motivo 50 revela deficiência da criança. Não vai a log, auditoria nem exemplo.
- **Conflito com o ramo do motor:** PR-3 edita os mesmos arquivos que ainda não chegaram à `main`. Começar antes geraria retrabalho.
- **Viés do autor:** escolhi uma coluna em vez de uma tabela de licença. Se o reembolso exigir protocolo, documentos e
  situação por licença, uma tabela própria será melhor; ela pode nascer da `dataFato` sem perder dado.

# BRIEF FE-INCR-NFCE, EMENDA 1: tela de emissão da NFC-e e do DANFE com A1

> Complementa o [`FE-INCR-NFCE-brief.md`](FE-INCR-NFCE-brief.md) (#1457), com `F-BAL-1..13` ratificados pelo dono em 01/12/2026.
> Não o substitui nem muda esses forks. Forks novos a partir de `F-BAL-14`, itens a partir de `BAL-35`.
> **F-BAL-14..21 ratificados pelo dono em 16/12/2026** (§10). Nenhum desses forks está aberto; respostas no §14.
> Permissão de leitura do caixa decidida pelo dono em 23/12/2026: quem emite também vê e imprime a nota (§6.1, BAL-58).
> Escrita em 16/12/2026. Arquivos, linhas e PRs reconferidos em 23/12/2026 sobre `origin/main` em `bcaa6a2f7`.
> Só documento: esta emenda não traz código.
> **Grau:** V = visto na fonte ou no código; I = inferido; A = em aberto.

## 0. Autorização e resultado

Dono, 16/12/2026:

| Palavras do dono | Efeito |
|---|---|
| "Vai usar A1 sim" | Certificado A1 no servidor |
| "Pode planejar a tela de emissão de acordo com os apps lançados pela receita federal no github" | Este plano |
| "os códigos fiscais vão ser pesquisados e deixa pra aprovação no contador já em produção" | Revisão de códigos (§7) |
| **"Executa a tela de emissão nfc-e"** | `executa` da tela (ORCH-006) |
| **"codigo fiscal sem contador terá aviso vermelho, então acho que é suficiente"** | F-BAL-15 (a): avisar e emitir, sem trava e sem aceite |
| "1. trava" | F-BAL-21 (b): código reprovado pelo contador trava |
| **"2. autorizo criar login de funcionario"** | `executa` de `USUARIOS-DO-TENANT` |
| "3. sim" | O caixa cancela no prazo legal |
| **"4. também vale para os de servidor"** | O `executa` da tela cobre PR-CPF, PR-COD-BE-1, PR-COD-BE-2 e PR-0 do cupom |

As quatro últimas respondem às perguntas do §14. Em 17/12/2026 o dono deu o `executa` de `USUARIOS-DO-TENANT` e da PR-PERM-NFCE ([`D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA`](../plano/decisoes/D-2026-12-17-USUARIOS-DO-TENANT-EXECUTA.md)).

**O `executa` não dá OK de merge, de produção nem de deploy.** O código espera o despacho. O da Fase 1 nativa (`BE-INCR-EMISSAO-NATIVA-A1`) é outro e **não foi dado**.

1. **Não há app oficial da Receita com tela de emissão, nem app oficial de NFC-e** entre os achados. Os três repositórios oficiais são duas calculadoras e um gerador de PDF de NFS-e. (V)
2. **Desenho:** manter o já ratificado (emitir no mesmo clique da venda, cupom impresso pelo navegador) e trazer da calculadora oficial a forma de mostrar erro, aviso e cálculo **por item**.
3. **Primeira fatia: PR-A1, certificado.** Não é tela nova: é o porte de parte do #1467, que já está escrito e parado na `integration/nfce-balcao` (§2.1).
4. **Falta de contrato 1:** não há onde registrar "código pesquisado, sem aprovação do contador" (§7).
5. **Falta de contrato 2:** ainda não há como criar login de funcionário. Separar dono e caixa depende do nó `USUARIOS-DO-TENANT` (§6.1).
6. **Produção continua fechada** pelos gates do `BE-INCR-EMISSAO-NATIVA-A1` (parecer do advogado, M2, homologação, esta tela). O F-BAL-15 (a) dispensou a trava por falta de aprovação do contador, não estes gates.

## 1. Aplicativos da Receita no GitHub

**Prova de oficialidade (V):** a [notícia da Receita em gov.br, 16/11/2026](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/novembro/receita-federal-publica-primeiro-codigo-fonte-aberto-no-github-e-amplia-transparencia-da-reforma-tributaria) aponta para os três repositórios. A organização não tem selo de verificada; a prova é o link de gov.br.

| Repositório oficial | Dono e licença | Última atualização vista | Tela? | O que se aproveita |
|---|---|---|---|---|
| [calculadora-rtc-regime-regular](https://github.com/ReceitaFederal/calculadora-rtc-regime-regular) | Receita, com Serpro; MIT | 26/11/2026 (1.7.3) | Não, API Java | Base de cálculo para os modelos 55 e 65, NCM × cClassTrib, validação contra XSD, formato de erro |
| [calculadora-rtc-simples-nacional](https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional) | Receita, com Serpro; MIT | 20/11/2026 (1.0.2) | Não, API Java | Estado por item, alíquotas efetivas, memória de cálculo, avisos separados de erros |
| [calculadora-rtc-gerador-danfse](https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse) | Receita, com Serpro; MIT | 27/10/2026 | Não, gerador Go | Nada direto: é documento auxiliar de **NFS-e**, não de NFC-e |

Outras buscas:

| Origem | Resultado |
|---|---|
| Serpro, ENCAT, Portal da NF-e/NFC-e | Nenhum emissor aberto achado. Ausência de achado não prova inexistência |
| Portal Nacional da NFS-e | Tem emissor web com tela, sem código aberto achado; é de serviço |
| Nota Fiscal Fácil (NFF), app dos fiscos | Tem tela; código aberto não achado; NFC-e em SP **não confirmada**. [Manual](https://sefaz.es.gov.br/Media/Sefaz/NFF/Manual_NFF_MEI.pdf) |
| Emissores comunitários (`jitsistemas/nfce-emitter`, `souzamonteiro/aurora-nfce`, `DSBRBrasil/DFeBR`) | Não são oficiais. O último é GPL-2.0: não copiar |

A NFC-e é autorizada pela SEFAZ do estado. **Referência mais próxima proposta:** regras e leiaute do Portal da NF-e/SEFAZ, mais as calculadoras oficiais para cálculo e mensagens. Nada foi executado e nenhum código foi copiado.

### 1.1 Padrões a adotar

| Padrão oficial (V) | Na nossa tela |
|---|---|
| Estado por item: `CALCULADO`, `INCONSISTENCIA_ENTRADA`, `NAO_CALCULADO` com motivo | Cada produto mostra "pronto", "falta dado" ou "sem aprovação do contador" |
| Erro com `code`, `title`, `detail`, `pointer` | Código + frase literal + link que abre o campo do cadastro |
| Avisos separados de erros | Aviso não trava; erro trava (F-BAL-15 a) |
| Memória de cálculo | Painel "Ver cálculo" com base, alíquota e período |
| Aviso de dado simulado | Faixa fixa "HOMOLOGAÇÃO, SEM VALOR FISCAL" |
| Vigência pela data do fato gerador | Usar a data da venda, não a data em que a tela abriu |

## 2. O que já existe (V)

| Peça | Onde | Situação |
|---|---|---|
| Perfil fiscal do produto | `my-app/features/accounting/components/ProductFiscalProfilesPanel.tsx:147` (NCM), `:165` (cAtivSN) | **BAL-7 já está feito** |
| Perfil do emitente | `my-app/features/accounting/components/FiscalProfilePanel.tsx:252-283` | Na main, só o emitente da NFS-e. BAL-6 escrito no #1467 |
| Campos do emitente no servidor | `server/src/features/accounting/dtos/FiscalProfileDto.ts:103-114`, `:158` | IE, séries, razão social, endereço e prazo de cancelamento prontos |
| Botão de emitir | `my-app/features/accounting/components/dfe/EmitNfseButton.tsx:50`, `:63` | `kind:'NFSE'` fixo |
| Lista de documentos | `my-app/features/accounting/components/dfe/FiscalDocumentsSection.tsx:23`, `:203-205`, `:245-299` | Textos e ações presos à NFS-e |
| Certificado | `server/src/routes/accounting.ts:293-295`; `server/src/features/accounting/dtos/FiscalCertificateDto.ts:17-27` | Rotas na main; tela escrita no #1467, fora da main |
| CSC e contingência | `server/src/routes/accounting.ts:308-313` | Rotas na main; tela do CSC escrita no #1467; contingência sem tela |
| Inutilização | `server/src/routes/dfe.ts:57-58` | Rotas prontas, sem tela |
| DANFE da NFC-e | `GET /api/nfe/dfe/documents/:id/danfe` responde 422 `DANFE_NFCE_NO_FE` (`services/DanfeService.ts:48`) | Falta a rota do cupom (F-BAL-1 a) |
| Montagem | `server/src/features/accounting/models/nfeMontagem.ts:59-65`, `:224`, `:323` | Só CRT 1, um pagamento, sem troco; recusa a partir de 01/03/2027 até a Fase 1 PR-C entrar |

### 2.1 O #1467 já fez boa parte do PR-A (V)

O PR **#1467** entrou em 05/12/2026 só na `integration/nfce-balcao` (28 arquivos, +1954/−22). `docs/plano/nos/X10a.md` e `docs/plano/FILA-ORDEM.md` (B1, item 3) o registram como pronto e parado. Simulei a junção com a main: conflito em 6 arquivos, 4 deles do cadastro de produto, que a main já tem em versão própria (simulação de 16/12/2026, não refeita).

| Parte | Destino |
|---|---|
| Certificado | Portar no **PR-A1** |
| Emitente e CSC | Portar no **PR-A2** |
| Cadastro de produto | Não portar. Conferir só se a lista de produtos da main passa de 200 itens |

Não juntar o ramo inteiro: passa do teto e traz uma segunda versão do cadastro de produto. O dono já mandou levar o que está parado à main "em recortes, um por vez" (FILA-ORDEM, B1).

## 3. Fluxo e telas

```mermaid
flowchart LR
  A[Configurar emitente, A1 e CSC] --> B[Cadastro do produto]
  B --> C{Código do produto}
  C -->|falta ou inválido| B
  C -->|sem aprovação: aviso vermelho| D[Finalizar e emitir]
  C -->|aprovado pelo contador| D
  D --> E{SEFAZ}
  E -->|autorizada| F[Cupom com QR]
  E -->|rejeitada| G[Corrigir e reenviar]
  E -->|sem comunicação| H[Cupom de contingência]
  H --> I[Transmitir até o 1º dia útil seguinte]
```

**3.1 Configuração** (aba "Perfil fiscal")

```
┌ Prontidão para emitir NFC-e ─────────────────────────────┐
│ ✓ Emitente        ✓ Certificado A1 (vence em 212 dias)   │
│ ✗ CSC de produção   ! 3 produtos sem aprovação (avisa)   │
├ Certificado A1 ──────────────────────────────────────────┤
│ CNPJ 00.000.000/0000-00   válido 01/08/26 a 01/08/27     │
│ Arquivo (.pfx ou .p12) [Escolher]   Senha [••••••]       │
│ [Substituir certificado]                    [Remover]    │
├ Emitente da NFC-e ───────────────────────────────────────┤
│ Razão social · IE · endereço · CEP · série da NFC-e      │
├ CSC ─ ambiente (•) homologação ( ) produção ─────────────┤
│ Identificador [      ]  Código [••••••••]   [Salvar]     │
└──────────────────────────────────────────────────────────┘
```

**3.2 Conferência antes de emitir**

```
┌ Finalizar venda ──────────────────── HOMOLOGAÇÃO ────────┐
│ Shampoo 300 ml   1 × 50,00   ✓ pronto                    │
│ Máscara          1 × 80,00   ! sem aprovação [ver]       │
│ CPF na nota (opcional) [             ]                   │
│ ┌ ! ATENÇÃO (vermelho) ────────────────────────────────┐ │
│ │ 1 produto com código fiscal sem aprovação do         │ │
│ │ contador: Máscara. A nota pode ser emitida.          │ │
│ └──────────────────────────────────────────────────────┘ │
│ [Só finalizar]              [Finalizar e emitir NFC-e]   │
└──────────────────────────────────────────────────────────┘
```

O botão fica ativo, sem caixa de "li e aceito" e sem segunda confirmação. Já um item com dado faltando, como "✗ falta NCM [corrigir]", não deixa emitir (BAL-11).

- **BAL-49 (PR-B).** O aviso aparece **antes do clique**, perto do botão, sempre que houver item `PESQUISADO` ou sem revisão registrada. Vermelho, com ícone e texto, nunca só cor; nomeia os produtos; lido pelo leitor de tela ao aparecer (`role="alert"`). Vale em produção e em homologação.
- **BAL-50 (PR-B).** Se a situação dos códigos não carregar, a tela diz em vermelho "Não foi possível conferir a aprovação dos códigos" e deixa emitir. Nunca mostra "aprovado" por falta de resposta.
- O preview da emissão roda depois de finalizar (BRIEF original, §6 item 6), tarde demais para este aviso. Por isso a tela lê a situação por uma rota própria, pelos produtos da venda (BAL-51).

**3.3 Depois de emitir**

```
┌ NFC-e 000123 série 1 ─ AUTORIZADA ───────────────────────┐
│ [Imprimir cupom] [Baixar XML]                            │
│ [Cancelar] 24 min restantes · só se o produto não saiu   │
└──────────────────────────────────────────────────────────┘
┌ NFC-e 000124 ─ REJEITADA ────────────────────────────────┐
│ Código e texto literal da SEFAZ                          │
│ O que fazer: abrir o cadastro do produto [Abrir]         │
│ [Reenviar depois de corrigir]                            │
└──────────────────────────────────────────────────────────┘
```

Se a venda finaliza e a emissão falha, a venda **permanece finalizada** e a nota fica pendente na lista. Clique repetido não pode gerar segunda nota.

## 4. Estados

| Estado | Texto | Ações |
|---|---|---|
| `SENT`, `PROCESSING` | Enviando à SEFAZ | Consultar; **sem** segundo "emitir" |
| `AUTHORIZED` | Autorizada | Imprimir, XML, cancelar no prazo |
| `AUTHORIZED_DIVERGENT` | Autorizada com divergência | Ver motivo; sem imprimir (F-BAL-11 a) |
| `REJECTED` | Rejeitada | Corrigir, reenviar |
| `DENIED` | Denegada | Ver motivo; orientar a falar com o contador |
| `CONTINGENCY` | Emitida em contingência, falta transmitir | Imprimir com aviso; mostrar prazo |
| `CANCELLED` | Cancelada | XML; sem imprimir |
| `PENDING_SIGNATURE` | Aguardando assinatura | Só no caminho A3/assinador; não ocorre no A1 do servidor |

Inutilização é de **faixa de números**, não de documento: `REQUESTED`, `HOMOLOGATED`, `REJECTED` (`schema.prisma`, `FiscalNumberVoid`). "Inutilizada" não deve virar status da nota.

Regras que limitam a tela:

- **Cancelar:** até 30 minutos, e só se a mercadoria não saiu ([Aj. SINIEF 19/16, cl. 15ª](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2016/AJ_019_16)). Sem botão de carta de correção: é vedada (cl. 8ª §1º). (V)
- **Contingência:** transmitir até o primeiro dia útil seguinte (cl. 11ª). (V)
- **Inutilização em SP:** desde 01/11/2026 a regra do pedido não se aplica ao estado; o dono ratificou E3-1 (c), "deixar a SEFAZ decidir". A tela não esconde a ação por conta própria. (V)

## 5. Certificado A1

- **BAL-35.** Cartão com CNPJ, validade e dias restantes, vindos de `FiscalCertificateView`. Nunca devolver arquivo ou senha.
- **BAL-36.** Envio multipart `.pfx`/`.p12` + senha (1 a 128). Campo `senha` no corpo (contrato do servidor), input com `autoComplete="new-password"`; limpar arquivo e senha ao terminar, **com sucesso ou erro**. Nada em URL, log, telemetria, `localStorage` ou estado global.
- **BAL-37.** Substituir e remover pedem confirmação. A remoção explica que a emissão para.
- **BAL-38.** Aviso em ≤30 dias; vencido ou ausente trava com `emissao_bloqueada` (EN-9). A regra é do servidor e chega com a Fase 1; até lá a tela só avisa.
- **BAL-39.** Erros distintos para senha errada, arquivo inválido, vencido e CNPJ diferente do emitente. O servidor já os distingue em 422: `certificado_senha_invalida`, `certificado_ilegivel`, `certificado_chave_nao_corresponde`, `certificado_sem_cnpj`, `certificado_cnpj_divergente`, `certificado_vencido`, `unidade_sem_cnpj`. Sem chaveiro no servidor: 503 `dfe_cert_key_missing`. A comparação é com o CNPJ da **unidade**. (V)
- **Operação:** quem envia o arquivo deve ser o titular ou alguém autorizado por ele. Certificado e senha nunca vão por chat ou e-mail.

## 6. Emitente, DANFE e permissões

- **BAL-40.** Prontidão única: emitente, A1, CSC e produtos, cada linha com link para o campo.
- **BAL-41.** CSC separado por ambiente e nunca reexibido. O QR v3 sem CSC não está confirmado em SP; por isso a tela de CSC continua necessária.
- **BAL-42.** Produção e homologação com rótulo em texto, não só cor. Trocar para produção não é feito por esta tela: segue o gate da Fase 3.
- **Cupom:** valem F-BAL-1, 3, 4, 5, 11 e 12. Papel ≥56 mm, QR ≥25 × 25 mm. O QR usa a URL que o servidor transmitiu; a tela não a monta.
- **BAL-43.** Contingência: imprimir o texto exigido e as vias da especificação. Conferir na NT e no Manual do DANFE antes do código. (A)
- **BAL-44.** IBS/CBS no cupom conforme a NT 2026.010, depois de o servidor fornecer os valores.

### 6.1 Permissões: o que falta para o F-BAL-14 (b)

**Hoje (V, 23/12/2026):** a fundação do acesso por funcionário (UT-1: #1684, #1687, #1688, #1690, #1693, #1772) está na main. O convite e o papel (UT-2) não estão, então ainda não há funcionário para separar. Se alguém usa a senha do dono, é o dono para o sistema, e nenhuma regra de tela resolve isso.

**O desenho já existe:** [`BE-INCR-USUARIOS-DO-TENANT-brief.md`](BE-INCR-USUARIOS-DO-TENANT-brief.md), forks `F-UT-1..12` ratificados em 12/12/2026. Não criar um segundo sistema de papéis.

| Fatia | O que entrega | Toca |
|---|---|---|
| UT-1.1, UT-1.2 | Membro, papel, convite; autenticação e bloqueio padrão | migração, `schema.prisma`, `factory.ts`, `auth.ts` |
| UT-2.1, UT-2.2 | Criar papel, convidar, aceitar, desligar, trilha | `factory.ts`, openapi |
| UT-3.1 | Configuração só do dono; demais ações por capacidade | resolver de escopo, `AccountingPolicy.ts` |
| **PR-PERM-NFCE (nova)** | O que o UT-3.1 não cobre na NFC-e | ver write_set |
| UT-3.2 | Abre vendas e notas para o funcionário | gate e testes |
| UT-5.1, UT-5.2 | Tela Equipe e menu por acesso; dependem também do UT-4.1 | `my-app`, traduções |

**Quem pode o quê:**

| Ação | Dono | Caixa (`sales.operate` + `fiscal.issue`) |
|---|:---:|:---:|
| Emitente, certificado, CSC, códigos do produto | ✓ | — |
| Finalizar venda, emitir, reenviar, contingência | ✓ | ✓ |
| Ver e imprimir | ✓ | ✓ |
| Baixar o XML | ✓ | — |
| Cancelar no prazo | ✓ | ✓ |
| Inutilizar numeração | ✓ | — |

**PR-PERM-NFCE, servidor, entre UT-3.1 e UT-3.2.** Conferida contra a UT-3.1 no ramo `dev/usuarios-do-tenant-ut3-1`, ponta `6fea0d1ed` (ainda fora da main, sem PR). As linhas abaixo são dessa ponta.

- **BAL-54. Aberto.** Inutilização ganha permissão própria, só do dono. `services/FiscalNumberVoidService.ts:54` usa `canCancelFiscalDocument`, que na UT-3.1 é `fiscal.issue`: sem este item, o caixa que cancela também inutiliza. Criar `canVoidFiscalNumber` com a régua `scopeIsNotMember`. O `inutilizarOrfa` (job da contingência, `NfceContingenciaService.ts:376`) não passa por essa checagem e deve continuar assim. (V)
- **BAL-55. Fechado pela UT-3.1 nas rotas que existem.** `canManageFiscalProfile` passa a ser `scopeIsNotMember` (só quem não é funcionário), e `canManageProductFiscalProfile` delega a ela. Ficam cobertos o perfil do emitente, o cadastro fiscal do produto, o destino do produto e o CSC; `policies/__tests__/memberCapabilities.test.ts` marca os dois como nunca liberados. A proposta de código ainda não tem serviço: o PR-COD-BE-1 deve usar a mesma régua. (V)
- **BAL-56. Aberto.** Emitir, reenviar, consultar e ligar a contingência usam `canEmitFiscalDocument`; cancelar usa `canCancelFiscalDocument`; as duas são `fiscal.issue`. (V) Isso não basta: emitir, listar e ver o detalhe leem o perfil fiscal por dentro (`services/FiscalDocumentEmissionService.ts:338, 364, 652, 808, 1063, 1304`), o do serviço (`:839`) e os dos produtos (`:1098`), e essas leituras exigem `canReadFiscalProfile`, que é `accounting.read`. O caixa leva 403. (V)
  - `FiscalProfileService`, `ServiceFiscalProfileService` e `ProductFiscalProfileService` ganham uma leitura interna sem essa checagem (`resolveForEmission`; no de produtos, a lista), no mesmo padrão de `NfceCscService.resolveForEmission`. O escopo continua sendo o da unidade.
  - Só `FiscalDocumentEmissionService` a chama, depois de `canEmitFiscalDocument` ou `canReadFiscalDocument`. Nenhum controller a expõe.
  - O caixa **não** recebe `accounting.read`: `get` e `list` dos três serviços seguem exigindo a permissão de hoje.
  - Contingência: o caixa vê o estado, liga e desliga. Decisão do dono em 23/12/2026, por questionário: "Pode (Recomendado)".
- **BAL-57. Aberto.** Provas em duas fatias. Até a UT-3.2, o gate responde 403 `MEMBER_ROUTE_NOT_ENABLED` ao funcionário em `/nfe` e `/accounting`, então teste por rota com o caixa não mede a permissão.
  - **Na PR-PERM-NFCE:** teste de integração no nível do serviço, com a policy e os serviços de perfil reais e o escopo do caixa: emite, lista, vê detalhe e ficha; 403 na configuração, na inutilização e na leitura direta dos perfis. Por rota, só o que não depende do funcionário: dono 200, outra unidade 404, nada muda para o dono.
  - **Na UT-3.2:** o caixa por rota, em `memberFamilies.integration.test.ts`, com o gate já aberto (casos no BAL-58).
  - A tela esconde o que não pode, mas quem recusa é o servidor.
- **BAL-58. Aberto.** Quem pode emitir nota também vê e imprime a nota. Decisão do dono em 23/12/2026, por questionário: "Só ver as notas (Recomendado)".
  - `canReadFiscalDocument` passa a aceitar `fiscal.read` **ou** `fiscal.issue`. O caixa **não** recebe `fiscal.read`.
  - Dois usos atuais desse método entregam mais que a nota e ficam fora da abertura (tabela abaixo). Eles passam a chamar um método novo, `canReadFiscalOperation`, que exige só `fiscal.read`.
  - O caixa vê e imprime a nota, mas não baixa o XML. Decisão do dono em 23/12/2026, por questionário: "Não, só ver e imprimir (Recomendado)". O servidor já recusa: o XML sai por `GET /api/accounting/attachments/:id`, que exige `accounting.read`. A resposta da nota ganha `podeBaixarXml` para a tela esconder o botão.
  - `getById` e `ficha` respondem hoje 400 para nota que não é da unidade (`ValidationError`, `services/FiscalDocumentEmissionService.ts:622` e `:631` na `main`). Passam a responder 404 (`NotFoundError`), como o `/danfe` já faz.
  - Testes, no serviço na PR-PERM-NFCE e por rota na UT-3.2 (BAL-57): caixa vê a nota da própria unidade (lista, detalhe e ficha); caixa passa pela permissão na impressão; caixa recebe 403 na apuração (`/accounting/tax-assessments`); nota de outra unidade responde 404; papel sem `fiscal.read` e sem `fiscal.issue` recebe 403; caixa recebe 403 nas duas rotas fora da abertura (pendências de numeração e exportação de ISS) e 200 na contingência da própria unidade.
  - Impressão: o `/danfe` é só da NF-e 55; com NFC-e o caixa recebe 422 `DANFE_NFCE_NO_FE`, o que já prova que passou pela permissão. A rota do cupom (F-BAL-1 a) ainda não existe: o PR que a criar usa `canReadFiscalDocument` e traz o teste do caixa.

Onde `canReadFiscalDocument` é usado (conferido em `6fea0d1ed` e na `origin/main`):

| Rota | Serviço | O que entrega | Fica |
|---|---|---|---|
| `GET /api/nfe/dfe/documents` | `FiscalDocumentEmissionService.list` | notas de uma venda ou de um status | abre |
| `GET /api/nfe/dfe/documents/:id` | `FiscalDocumentEmissionService.getById` | uma nota | abre |
| `GET /api/nfe/dfe/documents/:id/ficha` | `FiscalDocumentEmissionService.ficha` | dados enviados de uma nota, com os do tomador | abre |
| `GET /api/nfe/dfe/documents/:id/danfe` | `DanfeService.gerar` | DANFE de uma NF-e 55 | abre |
| `GET /api/nfe/dfe/inutilizacoes/pendentes` | `FiscalNumberVoidService.pendentes` | lacunas de numeração de todas as séries | **fora** |
| `GET /api/accounting/nfce-contingencia/:unitId` | `NfceContingenciaService.listar` | estado da contingência nos dois ambientes; o `PUT` da mesma rota, que o caixa já usa, devolve o mesmo `NfceContingenciaView` | abre |
| exportação `EXPORT_ISS_BY_COMPETENCE` | `DataExchangeExportService` | relatório de ISS por competência | **fora** |

A contingência abre porque o caixa liga e desliga (BAL-56, decisão do dono em 23/12/2026) e precisa saber se está ligada. Como a rota fica em `/accounting`, que o item 20 de `BE-INCR-USUARIOS-DO-TENANT` só abre à contabilidade, a tabela de lá ganha uma exceção para `GET` e `PUT` dessa rota com `fiscal.issue`, aplicada pela UT-3.2.


write_set, a partir de uma main que já tenha a UT-3.1, em `server/src/features/accounting/` (I):

| Arquivo | Por quê |
|---|---|
| `policies/AccountingPolicy.ts`, `policies/IAccountingPolicy.ts` | método novo do BAL-54; `canReadFiscalDocument` ampliado e `canReadFiscalOperation` (BAL-58) |
| `policies/__tests__/AccountingPolicy.nfce.test.ts` (novo) | teste do método |
| `policies/__tests__/memberCapabilities.test.ts` | linhas dos métodos novos |
| `services/FiscalNumberVoidService.ts` | trocar a checagem da linha 54 (BAL-54) e a de `pendentes` (BAL-58) |
| `services/DataExchangeExportService.ts` | usar `canReadFiscalOperation` (BAL-58) |
| `services/FiscalDocumentEmissionService.ts` | 404 em `getById` e `ficha` (BAL-58); usar a leitura interna dos perfis (BAL-56) |
| `services/FiscalProfileService.ts`, `services/ServiceFiscalProfileService.ts`, `services/ProductFiscalProfileService.ts` | leitura interna sem `canReadFiscalProfile` (BAL-56) |
| os 8 testes que constroem `FiscalDocumentEmissionService` (7 em `services/__tests__/`, 1 em `repositories/__tests__/`) | o perfil falso precisa do método novo |
| `services/__tests__/FiscalNumberVoidService.test.ts`, `repositories/__tests__/FiscalNumberVoid.integration.test.ts` | policy falsa precisa do método |
| `services/__tests__/ReceiptService.test.ts`, `services/__tests__/ReconcilePendingService.test.ts` | objeto tipado como `IAccountingPolicy` |
| um teste de integração (novo), de serviço e de rota | BAL-56, BAL-57 e BAL-58 |

Cerca de 23 arquivos, contando os 8 testes que só recebem o método novo. Passa de 15: explicar no campo Tamanho. Sem migração, `factory.ts`, openapi ou `accounting.json`.

**Trava de produção:** a separação é necessária antes de o primeiro funcionário emitir. Com só o dono no sistema, ela não segura a tela. (I)

## 7. Código pesquisado × aprovado

Contrato proposto para o satélite do Brasil, sem mexer no núcleo agnóstico de país:

| Campo | Uso |
|---|---|
| `status` | `FALTANTE`, `PESQUISADO`, `APROVADO`, `REPROVADO` |
| `codesHash` | Impressão digital de NCM, CEST, origem, CFOP, CSOSN, PIS/COFINS, IBS/CBS e cAtivSN |
| `fonteUrl`, `fonteData`, `grau`, `validade` | De onde saiu a pesquisa e até quando vale |
| `propostoPor`, `decididoPor`, `decididoEm`, `motivo` | Trilha de auditoria |
| `contadorNome`, `contadorCrc`, `decisaoData`, `documentoRef` | Só quando não há contador vinculado e o dono registra a decisão dele (F-BAL-16 b) |

Tabela do Brasil, só de inclusão (F-BAL-17 b): decisão nova é linha nova, nada é alterado ou apagado.

**O que cada situação faz na emissão (F-BAL-15 a):**

| Situação | Tela | Emite? |
|---|---|---|
| Dado faltando ou inválido | Erro com link para corrigir | **Não.** O dono dispensou a aprovação, não o dado obrigatório |
| Sem revisão registrada | Aviso vermelho | Sim |
| `PESQUISADO`, incluindo aprovação vencida ou derrubada | Aviso vermelho | Sim |
| `APROVADO` | "Pronto" | Sim |
| `REPROVADO` | Erro com o motivo do contador e link para corrigir | **Não em produção** (F-BAL-21 b). Em homologação, avisa e emite |

"Faltando ou inválido" é o que o servidor já recusa hoje (`faltantes`); esta emenda não cria regra nova de recusa. O dono falou de código "sem contador". Código que o contador olhou e recusou trava, por resposta separada dele. Corrigir o código volta a situação para `PESQUISADO` e libera com aviso.

- **BAL-45.** Mudar qualquer código do hash derruba a aprovação para `PESQUISADO`. Fim da `validade` faz o mesmo, porque norma nova não muda o hash.
- **BAL-46.** Importação ou pesquisa nunca grava `APROVADO`.
- **BAL-47.** Aprovar em lote mostra todos os códigos de cada produto; sem "aprovar tudo" às cegas.
- **BAL-48.** Guardar, por item da nota, a situação do código **no momento da emissão**: situação, `codesHash`, revisão usada (ou "nenhuma") e hora. Aprovar depois não muda o registro antigo. Reenvio grava situação nova, sem apagar a anterior.
- **BAL-51 (PR-COD-BE-1).** Rota que devolve a situação de vários produtos de uma vez, dentro da unidade.
- **BAL-52 (PR-COD-BE-2).** O servidor calcula a situação do BAL-48 na mesma transação que reserva o número, antes de enviar à SEFAZ. Não confia no que a tela mandou e não exige prova de que o aviso foi lido.
- **BAL-53 (PR-COD-BE-2).** Falta de aprovação nunca entra em `faltantes` nem vira recusa. Vai em campo separado de avisos. A exceção é `REPROVADO` em produção: o servidor recusa com erro próprio por produto, antes de reservar número, também no reenvio. Apagar o aviso na tela não contorna.

Este quadro prevalece sobre a pesquisa de códigos fiscais (fora do repositório), escrita antes da resposta do dono e que ainda fala em trava.

## 8. Contratos que faltam no servidor

| Falta | PR |
|---|---|
| `GET /api/nfe/dfe/documents/:id/cupom?unitId` e protocolo/data de autorização persistidos | PR-0, já ratificado |
| `consumidor?: { cpf }` na emissão, preservado no reenvio | PR-CPF, já ratificado |
| Revisão dos códigos: listar, propor, aprovar, reprovar, situação em lote | PR-COD-BE-1, novo |
| Situação do código gravada na emissão | PR-COD-BE-2, novo |
| Conferência por item no preview: `pointer`, `productRef`, avisos separados de `faltantes` | PR-COD-BE-2 |
| Inutilização só do dono; caixa por capacidade | PR-PERM-NFCE, depois do UT-3.1 |
| `gTribSN` e memória de cálculo | Fase 1 PR-C do BRIEF da emissão |

No `my-app` da main faltam as chamadas de cancelar, consultar, cupom, inutilizar, certificado, CSC e contingência. As de certificado e CSC estão no #1467. As rotas do servidor existem, menos a do cupom.

## 9. Textos pt/en

Chaves paritárias em `my-app/public/locales/{pt,en}/{accounting,finance_view}.json`.

| Chave sugerida | pt | en |
|---|---|---|
| `nfce.emit` | Finalizar e emitir NFC-e | Complete sale and issue NFC-e |
| `nfce.status.authorized` | Autorizada | Authorized |
| `nfce.status.rejected` | Rejeitada pela SEFAZ | Rejected by SEFAZ |
| `nfce.status.contingency` | Em contingência, falta transmitir | Contingency, not yet transmitted |
| `nfce.cancel.warning` | Cancele somente se o produto ainda não saiu | Cancel only if the goods have not left the store |
| `nfce.code.unapproved` | Código fiscal sem aprovação do contador | Tax code not approved by the accountant |
| `nfce.code.unapprovedWarning` | Atenção: produtos com código fiscal sem aprovação do contador: {{produtos}}. A nota pode ser emitida. | Warning: products with tax codes not approved by the accountant: {{produtos}}. The invoice can be issued. |
| `nfce.code.statusUnavailable` | Não foi possível conferir a aprovação dos códigos. | Could not check whether the codes were approved. |
| `nfce.homolog` | HOMOLOGAÇÃO, SEM VALOR FISCAL | TEST ENVIRONMENT, NO FISCAL VALUE |
| `nfce.void.sp` | SP não usa este pedido desde 01/11/2026. A SEFAZ pode rejeitar; fale com o contador. | SP has not used this request since 2026-11-01. SEFAZ may reject it; ask your accountant. |

O certificado usa as chaves que já vêm no #1467 (`fiscalProfile.certificate.*`), mais as de remover e confirmar. A mensagem literal da SEFAZ não é traduzida.

## 10. Forks

**Ratificados pelo dono em 16/12/2026.** F-BAL-1..13 seguem como estavam.

| Fork | Ratificado | Consequência |
|---|---|---|
| **F-BAL-14: quem configura, emite e cancela** | **(b)** separar dono/configura e caixa/emite | `USUARIOS-DO-TENANT` + PR-PERM-NFCE (§6.1) |
| **F-BAL-15: código sem aprovação em produção** | **(a)** avisar em vermelho e emitir. "codigo fiscal sem contador terá aviso vermelho, então acho que é suficiente". Substitui a resposta anterior, (c) | Sem trava e sem passo de aceite |
| **F-BAL-16: quem aprova** | **(b)** contador; sem vínculo, o dono registra nome, CRC, data e documento do contador | PR-COD-BE-1 |
| **F-BAL-17: onde guardar a revisão** | **(b)** tabela do Brasil só de inclusão | Uma migração |
| **F-BAL-18: inutilização em SP** | **(b)** dentro de "Ações avançadas", com aviso e resposta literal | PR-D |
| **F-BAL-19: ajuda na rejeição** | **(b)** texto da SEFAZ + orientação de lista própria com fonte e versão | PR-B; só códigos com fonte |
| **F-BAL-20: calculadora oficial** | **(b)** casos de teste, "só execução local isolada para casos de teste, quando chegar a vez" | Não instalar nem executar agora |
| **F-BAL-21: código que o contador REPROVOU** | **(b)** "trava": não emite em produção até corrigir; homologação avisa e emite, conforme a recomendação apresentada | PR-COD-BE-2 recusa no servidor; PR-B mostra o motivo |

## 11. Ordem de execução

Tetos: 15 arquivos e 800 linhas por PR, sem contar gerados. Contagens são estimativas minhas. (I)

### 11.1 PRs que cruzavam (V, 23/12/2026)

| PR | Situação | Tocava |
|---|---|---|
| #1658 | mergeado em 17/12 | `factory.ts`, openapi |
| #1661 | mergeado em 17/12 | `factory.ts`, openapi, `accounting.json`, `auditCanonical.ts` |
| #1663 | mergeado em 17/12 | `accounting.json`, `FiscalProfilePanel.tsx`, `fiscalProfileForm.ts`, `fiscalProfile.service.ts` |

As esperas por esses três na tabela abaixo já estão cumpridas. Os PRs abertos de hoje precisam ser conferidos no despacho de cada fatia.

### 11.2 Fatias

"Sim" = toca. Migração vai uma por vez na frota.

| Ordem | PR | Itens | Arq. | Migração | `factory.ts` | openapi | `accounting.json` | Espera |
|---:|---|---|---:|:---:|:---:|:---:|:---:|---|
| **1** | **PR-A1 certificado** | BAL-8, 35..39 | 9 a 10 | — | — | — | Sim | #1661, #1663 (só por tradução) |
| 2 | PR-A2 emitente, CSC, prontidão | BAL-6, 9, 40..42 | ~14 | — | — | — | Sim | **#1663**, PR-A1 |
| 3 | PR-CPF (servidor) | BAL-34 | ~8 | — | — | Sim | — | #1658, #1661 |
| 4 | PR-COD-BE-1 revisão | BAL-45, 46, 51 | ~14 | **Sim** | Sim | Sim | — | vez de migração; #1658, #1661 |
| 5 | PR-COD-FE | BAL-47 | ~10 | — | — | — | Sim | PR-COD-BE-1 |
| 6 | PR-0 cupom no servidor | BAL-1..5 | ~13 | **Sim** | — | Sim | — | Fase 1 PR-A (EN-11); vez de migração |
| 7 | PR-COD-BE-2 situação na nota | BAL-48, 52, 53 | ~8 | — | Sim | Sim | — | PR-COD-BE-1, PR-CPF |
| 8 | PR-B emissão, aviso, estados, cancelamento | BAL-10..16, 49, 50 | ~15 | — | — | — | Sim | PR-A2, PR-CPF, PR-COD-BE-1 |
| 9 | PR-C cupom e impressão | BAL-17..22, 26..33, 43 | ~14 | — | — | — | Sim | PR-0, PR-B |
| 10 | PR-D contingência, inutilização | BAL-23..25 | ~12 | — | — | — | Sim | PR-B |
| 11 | PR-IBSCBS no cupom | BAL-44 | ~7 | — | — | a conferir | Sim | Fase 1 PR-C, PR-C |
| 12 | PR-E logo | F-BAL-13 | a medir | a medir | a medir | a medir | a medir | PR-C |
| à parte | PR-PERM-NFCE | BAL-54..58 | ~23 | — | — | — | — | UT-3.1 |

- **A tabela do BAL-48 nasce na migração do PR-COD-BE-1**, vazia, para gastar uma vez só da fila. O PR-COD-BE-2 passa a gravá-la.
- **PR-CPF, PR-0, PR-COD-BE-2 e a Fase 1 mexem no mesmo serviço de emissão.** Um por vez, sem builders em paralelo nele.
- **Prontidão (PR-A2):** nasce com emitente, A1 e CSC. A linha "produtos sem aprovação" entra no PR-COD-FE, que já tem de onde ler.
- **PR-COD-BE-1, arquivos previstos (I):** `schema.prisma` + uma migração; em `server/src/features/accounting/paises/br/`, DTO, modelo, repositório com interface e serviço novos; controller, rota e `docs/*.paths.ts`; `factory.ts`; `auditCanonical.ts` se houver evento novo; `AccountingPolicy.ts` e interface (quem propõe e quem decide); testes; gerados.
- **PR-COD-BE-2, arquivos previstos (I):** `services/FiscalDocumentEmissionService.ts`, `services/FiscalDocumentLifecycleService.ts` (reenvio), `dtos/FiscalDocumentDto.ts`, repositório da tabela do BAL-48, `factory.ts`, `routes/docs/nfe.paths.ts`, testes e gerados.
- **Ramo:** o F-BAL-9 (a) previa `integration/nfce-balcao`, 273 commits atrás da main em 23/12/2026. Para PR-A1 e PR-A2 vale a ordem posterior do dono, de levar à main em recortes. De PR-B em diante, o F-BAL-9 (a) segue ratificado: se for usar ramo de integração, criar um novo a partir da main, sem reaproveitar nem forçar o antigo.
- **PR-B é o maior risco de teto.** Se passar, dividir em PR-B1 (emitir e aviso) e PR-B2 (estados e cancelamento).

### 11.3 Fila de migração

```mermaid
flowchart LR
  P1[Paternidade PR-1<br/>só dados] --> P2[Paternidade PR-2<br/>coluna]
  P2 --> C1[PR-COD-BE-1]
  C1 --> N0[Fase 1 PR-0]
  N0 --> NA[Fase 1 PR-A]
  NA --> C0[PR-0 cupom]
  C0 --> NC[Fase 1 PR-C]
  NC --> U1[UT-1.1]
```

É a proposta de 16/12/2026; a ordem se decide no despacho. A UT-1.1 do diagrama já entrou (#1684). O que é dependência real: Fase 1 PR-0 antes da PR-A, e PR-A antes do PR-0 do cupom, para não gravar o protocolo de autorização em dois lugares (EN-11). O resto é só fila. O PR-COD-BE-1 vem cedo porque não depende da Fase 1, mas cede a vez se ela já tiver `executa`.

- **Fase 1 nativa** (PR-0, PR-A, PR-B e PR-C de servidor, outro BRIEF) espera `executa` próprio. PR-0, PR-A e PR-C levam migração; a PR-B valida XSD.
- **Prazo duro:** a Fase 1 PR-C precisa entrar antes de **01/03/2027**, quando a montagem atual passa a recusar a venda do Simples. Se apertar, ela passa à frente do PR-0 do cupom e do PR-COD-BE-1.
- **UT-2** sobe na fila se funcionário for emitir já na estreia.

### 11.4 Qual pode ser a primeira

**PR-A1.** Não toca servidor, migração, `factory.ts` nem openapi, e o grosso já está escrito e testado no #1467. Os PRs que cruzavam os `accounting.json` já entraram.

### 11.5 write_set do PR-A1

Ramo novo a partir da main, PR contra a main, base `bcaa6a2f7` ou mais nova. Copiar do `origin/integration/nfce-balcao` só o que está marcado.

| Arquivo | Ação |
|---|---|
| `my-app/features/accounting/components/dfe/FiscalCertificateSection.tsx` | Novo; portar e completar |
| `my-app/features/accounting/components/__tests__/FiscalCertificateSection.test.tsx` | Novo; portar e completar |
| `my-app/lib/services/fiscalCertificate.service.ts` | Novo; portar e acrescentar `remove` |
| `my-app/lib/services/__tests__/fiscalCertificate.service.test.ts` | Novo; portar só o bloco do certificado, sem o `nfceCscService` |
| `my-app/lib/services/multipart.ts` | Editar: só `putMultipart` (+15 linhas) |
| `my-app/features/accounting/AccountingView.tsx` | Editar: import e montagem depois de `AssinadorLocalSection`; não trazer CSC nem produto |
| `my-app/features/accounting/__tests__/AccountingView.perfilFiscal.test.tsx` | Editar: mock da seção nova |
| `my-app/public/locales/pt/accounting.json` | Editar: só `fiscalProfile.certificate.*` |
| `my-app/public/locales/en/accounting.json` | Editar: idem |
| `docs/plano/nos/X10a.md` | Só se a regra do repositório pedir o registro no mesmo PR |

**Proibido:** `server/**`, `FiscalProfilePanel.tsx`, `NfceCscSection.tsx`, `ProductFiscalProfilesPanel.tsx`, contratos gerados, `package.json`. O contrato `FiscalCertificateDto.gen.ts` já está na main.

**O porte sozinho não basta.** Lido o componente do #1467, falta:

1. Remover o certificado (`DELETE`, com a tela voltando para "sem certificado"). Não existe no #1467.
2. Confirmar antes de substituir e de remover, com o `useConfirmModal` da main.
3. Limpar o arquivo também quando o envio falha. Hoje só a senha é apagada.
4. `autoComplete="new-password"` e limite de 128 caracteres na senha.
5. Testes: os quatro pontos acima; avisos em 31, 30, 0 e −1 dias; 422 de senha, de vencido e de CNPJ; 503.

Nada do porte foi compilado ou testado sobre a main.

## 12. Testes e prova

1. **Certificado:** senha e arquivo somem após sucesso e erro; resposta nunca traz segredo; avisos em 31, 30, 0 e −1 dias.
2. **Emissão:** duplo clique gera uma nota; falha depois da finalização não desfaz a venda; resposta atrasada de outra unidade é ignorada.
3. **Estados:** uma fixture por linha do §4, com ações permitidas e proibidas; estado desconhecido não mostra ação perigosa.
4. **Cancelamento:** limite em 29:59 e 30:01, com o servidor decidindo.
5. **Códigos:** trocar cada campo do hash derruba a aprovação; pesquisa não cria `APROVADO`; aprovação vencida volta a `PESQUISADO`.
   - **Aviso (F-BAL-15 a):** com item `PESQUISADO` ou sem revisão, o texto aparece antes do clique, o botão segue ativo e a nota sai, sem passo extra, em produção e homologação simuladas. O teste procura o texto e o papel `alert`, não a cor.
   - **Trava que fica:** dado faltando ou inválido não emite, mesmo com o código `APROVADO`.
   - **Registro:** emitir `PESQUISADO` e aprovar depois mantém `PESQUISADO` na nota; mudar o código entre abrir a tela e clicar grava a situação do servidor; reenvio não apaga a anterior; falha ao gravar a situação não envia à SEFAZ.
   - **`REPROVADO`:** em produção simulada não emite, não reserva número e mostra o motivo, inclusive no reenvio e chamando a rota direto; em homologação avisa e emite; corrigir o código libera com aviso.
6. **Cupom:** decodificar o QR impresso e comparar com a URL do servidor; papéis de 58 e 80 mm; sem corte.
7. **Tenancy:** certificado, revisão e cupom de outra unidade são recusados. Com `USUARIOS-DO-TENANT`, caixa emite e cancela no prazo, e recebe 403 ao configurar ou inutilizar; vê e imprime a nota da própria unidade, recebe 403 na apuração e 404 em nota de outra unidade (BAL-58).
8. **i18n, acessibilidade, `check:arch`:** paridade pt/en, teclado, foco e rótulos.
9. **Ponta a ponta:** SEFAZ-SP em homologação: autorizar, rejeitar, cancelar, entrar em contingência e transmitir.

Mocks não provam aceitação pela SEFAZ. Nada disto foi executado.

## Critérios de aceite (DoR)

Resumo do §12 e do §4 no formato do gate; o detalhe está lá. Nada disto foi executado.

- [ ] Certificado: senha e arquivo somem da tela após sucesso e após erro, e nenhuma resposta traz segredo. *Verificação:* `vitest`.
- [ ] Certificado: o aviso de validade aparece certo com 31, 30, 0 e −1 dias. *Verificação:* `vitest`.
- [ ] Emissão: duplo clique gera uma nota só, e falha depois da finalização não desfaz a venda. *Verificação:* `*.integration.test.ts`.
- [ ] Emissão: resposta atrasada de outra unidade é ignorada, e estado desconhecido não mostra ação perigosa. *Verificação:* `vitest`.
- [ ] Código `PESQUISADO` ou sem revisão: o aviso aparece antes do clique e a nota sai sem passo extra; `REPROVADO` não emite em produção. *Verificação:* `*.integration.test.ts` e `vitest`.
- [ ] Acesso: certificado, revisão e cupom de outra unidade são recusados; o caixa recebe 403 ao configurar ou inutilizar. *Verificação:* `*.integration.test.ts`.
- [ ] **Não funcional:** senha do certificado com no máximo 128 caracteres e cupom sem corte em papel de 58 e de 80 mm. *Verificação:* `vitest` e `runbook-tela`.

## Fora de escopo

- OK de merge, de produção ou de deploy: o `executa` não dá nenhum deles (§0).
- A Fase 1 nativa (`BE-INCR-EMISSAO-NATIVA-A1`), que é outro BRIEF e não tem `executa` (§0 e §11.3).
- Abrir a produção: os gates do `BE-INCR-EMISSAO-NATIVA-A1` continuam valendo (§0).
- Na primeira fatia (PR-A1): `server/**`, CSC, perfil fiscal, contratos gerados e `package.json` (§11.5).

## 13. Dependências e pendências

- **Fase 1 do servidor:** envio nativo, XSD, EN-9/EN-11 e NT 2026.005. A venda do Simples para em **01/03/2027** se a PR-C do servidor não entrar.
- **Decisão humana:** `executa` da Fase 1 nativa, contador, parecer do advogado, certificado real, CSC e credenciamento em SP.
- **Não confirmado:** aceitação do QR v3 em SP sem CSC; lista oficial das rejeições a orientar; textos e vias do cupom em contingência; impressora do cliente; compatibilidade de `bwip-js` com o navegador; preservação do CPF no reenvio.
- **Fora do corte:** pagamento múltiplo, troco, envio por e-mail ou WhatsApp, XML em lote.
- A pesquisa de códigos fiscais (fontes e risco) está fora do repositório; o que ela diz sobre trava foi superado pelo F-BAL-15 (a).

## 14. Perguntas respondidas pelo dono em 16/12/2026

| # | Pergunta | Resposta | Libera |
|---:|---|---|---|
| 1 | Código reprovado pelo contador: aviso ou trava? | "trava" | PR-COD-BE-2 e PR-B |
| 2 | Criar os logins de funcionário (`USUARIOS-DO-TENANT`)? | "autorizo criar login de funcionario" | UT-1 a UT-5 e PR-PERM-NFCE |
| 3 | O caixa cancela nota no prazo de 30 minutos? | "sim" | PR-PERM-NFCE. Inutilizar segue só com o dono |
| 4 | O `executa` da tela vale para os PRs de servidor que ela exige? | "também vale para os de servidor" | PR-CPF, PR-COD-BE-1, PR-COD-BE-2, PR-0 do cupom |

Liberado não é despachado: cada fatia espera o despacho, a vez de migração e as dependências do §11. **Falta do dono:** `executa` da Fase 1 nativa, que segura o PR-0 do cupom e a emissão real.

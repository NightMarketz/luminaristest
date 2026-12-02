# F-E8-1 reaberto: PAA de terceiro × assinatura de NF-e/NFC-e do salão. 2026-10-11

> 📎 **REGISTRO DE EVIDÊNCIA — NÃO É PLANO** (reclassificado em 2026-12-02; antes `BE-INCR-DFE-ASSINATURA-PLANEJAMENTO-2026-10-11.md`). Aqui: análise do fork F-E8-1 (PAA de terceiro × assinatura de NF-e/NFC-e), 11/10, com estado legal verificado em 17/10.
> Não define fila nem estado. O plano único é `docs/plano/` ([README](../plano/README.md)); o estado manda no frontmatter do nó.
> Os avisos "SUPERSEDIDO" abaixo são do texto original e foram mantidos como histórico.

> **ESTADO LEGAL VERIFICADO 2026-10-17** (verificação legal de 17/10; só referência, não muda item nem fork deste documento):
> - **PAA:** confere (Aj. 9/22 cl. 1ª §§1º–2º, red. Aj. 46/25 [V-D06]; o Aj. 21/26 só muda a cl. 2ª [V-D05]).
> - **ICP-Brasil:** MP 2.200-2/2001 vigente (art. 10 §1º e art. 11 [V-D01]).
> - **MOC:** de 01/11/2026 em diante deixa de ser Ato COTEPE; vale o "MOC da NF-e"/"MOC da NFC-e" em versão online mantida pelo Paraná (Aj. SINIEF 07/05 cl. 2ª-A §2º, pelo Aj. 40/26 [V-D07]; Aj. 19/16 cl. 3ª §2º, pelo Aj. 38/26 [V-D04]). As transcrições do MOC 7.0 seguem válidas como texto; conferir divergência com a versão online antes de citar regra nova.
> Fontes: `[V-Dnn]`/`[V-Pnn]` = dossiê `pesquisas-legais/verif-2026-10-17-nfe-nfce-dfe/relatorio.md` (PR #754); `[S-Dnn]` = dossiê [`pesquisas-legais/sp-inutilizacao-nfe-nfce-2026-11/relatorio.md`](../../pesquisas-legais/sp-inutilizacao-nfe-nfce-2026-11/relatorio.md). Detalhe e forks: [`BE-INCR-NFCE-EMENDA-3-brief.md`](BE-INCR-NFCE-EMENDA-3-brief.md).

> **Sessão:** `sessao-planejamento`. **Sem código.** Saída: este documento. Nenhum fork se ratifica aqui.
>
> **Autorização:** dono, chat, 2026-10-11, questionário (AskUserQuestion), opção "Aceito, reabrir". O texto da opção era:
> *"Faço uma sessão de planejamento para comparar PAAs homologados. Não altera o F-ADN-1 sem você ratificar."* Origem:
> `EMENDAS-BRIEF-2026-10-11.md` §8 (PR #629), F-E8-1 com recomendação (b), "PAA terceiro já homologado".
>
> **Em duas linhas:** fiz a comparação e **nenhum PAA homologado atende o salão**. O Ajuste SINIEF 9/22 limita o uso a
> PF, MEI, TAC, produtor primário e Simples. No Simples e no MEI, só vale para operação feita por **intermediador de
> comércio eletrônico** (cl. 1ª § 2º), e a venda de balcão do salão não é isso. Por isso a metade "NF-e/NFC-e pelo PAA"
> da decisão (a) de 11/10 **não tem caminho para o salão**, e o fork que reabre é outro: como o salão assina NF-e/NFC-e
> sem o Luminaris guardar o certificado (F-E8-1R).
>
> **Ratificação, 2026-10-11:** F-E8-1R = (a), certificado em nuvem no PSC para os três DF-e (dono, chat: *"Pode seguir a
> sua sugestao pra decisão nova"*). **F-E8-3 = (a)**: qualquer PSC da LPSC por um adaptador só na API v0 do ITI, habilitado
> por assinatura de teste e cota que cubra o volume (dono, chat: *"Qualquer PSC (Recomendado)"*). Substitui o (b) de `4554422d`
> (*"Pode ratificar e resolver"*), dado antes dos dados do §9.

---

## 1. O que a comparação encontrou

| # | Fato | Fonte | Grau |
|---|---|---|---|
| 1 | Quem pode **usar** o PAA: "a pessoa física, o Microempreendedor Individual - MEI, o Transportador Autônomo de Cargas - TAC, o produtor primário e o optante pelo Simples Nacional" (cl. 1ª § 1º) | [Ajuste SINIEF 9/22, compilado CONFAZ](https://www.confaz.fazenda.gov.br/legislacao/ajustes/2022/AJ009_22), redação do Ajuste SINIEF 46/25, efeitos desde 01/02/2026 | **Verificado** (texto lido em 11/10) |
| 2 | "No caso de contribuintes optantes pelo Simples Nacional e MEI, a utilização do provedor … está restrita às operações e prestações realizadas por intermediadores de serviços e negócios de comércio eletrônico" (cl. 1ª § 2º) | idem | **Verificado** |
| 3 | Quem pode **ser** PAA: entidades públicas ou privadas, confederações de categoria e intermediadores de comércio eletrônico, "desde que prestem os serviços … de forma gratuita" (cl. 2ª caput). Requisitos cumulativos do § 1º-A (Ajuste SINIEF 21/26, desde 01/09/2026): CNPJ, **representar categoria ou intermediar operações por plataforma digital**, aptidão a certificado ICP-Brasil e pré-cadastro no portal do PAA | idem | **Verificado** |
| 4 | Credenciados no Ato COTEPE/ICMS 111/22: (1) SEBRAE 00.330.845/0001-45; (2) CNTA 16.707.014/0001-80 (Ato 27/23); (3) Sindicato dos Produtores Rurais de Ibiá 26.042.036/0001-21 (Ato 86/24). Nenhum acréscimo em 2025 ou 2026 na página | [Ato COTEPE/ICMS 111/22](https://www.confaz.fazenda.gov.br/legislacao/atos/2022/ato-cotepe-icms-111-22) | **Verificado** (lido em 11/10) |
| 5 | O ENCAT abriu credenciamento de PAA e cadastro de usuárias no portal SVRS em 10/08/2026 (Ajuste SINIEF 21/2026), para "produtores rurais, transportadores autônomos de carga, MEI e optantes pelo Simples Nacional"; NF-e modelo 55 por PAA em produção na SVRS em 05/10/2026 | [SVRS, notícia 3003](https://dfe-portal.svrs.rs.gov.br/Pes/Noticias/3003) | **Verificado** |
| 6 | Não achei API do emissor SEBRAE para software de terceiro. Só há pergunta sem resposta em fórum | busca de 11/10 | **Não encontrado** (não é "não existe") |

**Leitura (inferido; o passo fica à mostra para discordar):**
- **Salão no Presumido ou Real** (regime-alvo do H1 e do Lucro Real): não está no rol do § 1º, então **não pode usar PAA**.
- **Salão no Simples ou MEI:** está no rol, mas o § 2º restringe o uso ao intermediador de comércio eletrônico. A NFC-e
  e a NF-e do balcão, emitidas pelo próprio estabelecimento, não passam por intermediador, então **não pode usar PAA**.
- **O Luminaris como PAA (F-E8-1 a):** teria de prestar o serviço de graça (cl. 2ª) e se enquadrar no § 1º-A II
  ("representar categoria ou intermediar operações por plataforma digital"). Um ERP não é nenhuma das duas coisas sem
  forçar o texto. E mesmo credenciado, esbarraria no § 2º para o cliente de balcão.
- **Novos PAAs comerciais** credenciados depois de 01/09 (marketplaces, plataformas) não mudam o resultado: a trava está
  em quem usa (§§ 1º e 2º), não em quem provê.

**Caso adversarial tentado:** "o § 2º só restringe o *provedor intermediador*, não o uso por qualquer PAA". O texto lido
começa com "No caso de contribuintes optantes pelo Simples Nacional e MEI, a utilização do provedor…", então o sujeito
é o contribuinte e a restrição é sobre o uso dele. A leitura adversarial não se sustenta na letra. A palavra final
continua com o advogado e a SEFAZ-SP (pendência 1).

## 2. Efeito nos documentos de 11/10

- A **decisão (a)** de 11/10, "PAA + PSC nuvem", tem duas metades. A do **PSC para NFS-e** fica de pé (DOC-ICP-04 v8.3
  6.1.1.8; pesquisa F-2 de 10/10). A do **PAA para NF-e/NFC-e** fica **sem caminho para o salão**, pelo §1. A decisão é
  do dono, e este documento não a altera. Ele leva o dado ao dono pelo F-E8-1R.
- O **F-E8-1** da §8 (PAA próprio × PAA de terceiro) perde o objeto pelos dois lados. Fica **superado se o dono aceitar o
  §1**.
- A **E8-3** da §8 (o X10a usa PAA no lugar do `SefazNfeEmissor` com certificado) não deve ir para "executa" enquanto o
  F-E8-1R estiver aberto.
- O **F-ADN-1** continua como a §8 deixou: superado para a NFS-e, porque o PSC não guarda o certificado no Luminaris.
  Este documento não muda isso.

## 3. Checklist (só vale depois do F-E8-1R ratificado)

1. **[cond: F-E8-1R]** Emenda do ADR-DFE §12: o caminho de assinatura de NF-e/NFC-e do salão é o escolhido no F-E8-1R,
   com a fonte da §1 deste documento. O PAA fica registrado como "fora do perfil do salão (cl. 1ª §§ 1º–2º)".
2. **[cond: F-E8-1R (a)]** Uma única porta de assinatura remota para NFS-e, NF-e e NFC-e (contrato na §4), em vez de
   uma porta por DF-e. Teste: o mesmo adaptador fake assina os três tipos de XML e recusa credencial vencida, revogada ou
   de escopo errado com um código próprio.
3. **[cond: F-E8-1R (a)]** A NFC-e assina por venda, então a latência do PSC entra no caminho do caixa. Teste: com
   timeout do assinador, a venda segue e a NFC-e fica em estado pendente, sem duplicar o número. Antes de ter número de
   latência real, este item depende de insumo (§7).
4. **[cond: F-E8-1R (b)]** Volta a escolha de emissor terceiro que guarda o certificado do cliente. Reabre a decisão
   "Focus = referência, não fornecedor" de 07/10, e o checklist sai de um BRIEF próprio de fornecedor.
5. **[direto]** Errata nas `EMENDAS-BRIEF-2026-10-11` §8: a recomendação (b) do F-E8-1 cita "PAA terceiro já
   homologado" sem o perfil de uso. Linha de errata apontando para cá. Exige pedido próprio (sessão de errata).

## 4. Contrato esboçado (para o F-E8-1R a)

```ts
// server/src/features/accounting/dfe/AssinadorRemotoPort.ts (esboço; ao lado de DfeEmissorPort)
export type TipoDfeAssinado = 'NFSE_DPS' | 'NFE' | 'NFCE';

export const CredencialPscSchema = z
  .object({
    pscId: z.string().min(1),                 // entrada da LPSC do ITI (OID/URL do PSC)
    credencialRef: z.string().min(1),         // referência opaca; o segredo fica no PSC ou no cofre, nunca no banco em claro
    titularCnpj: z.string().regex(/^[0-9A-Z]{12}[0-9]{2}$/), // CNPJ alfanumérico (NT 2026.004)
    escopo: z.array(z.enum(['NFSE_DPS', 'NFE', 'NFCE'])).min(1),
    validaAte: z.string().datetime(),
  })
  .strict();

export interface AssinadorRemotoPort {
  readonly name: string;
  assinar(xml: Buffer, tipo: TipoDfeAssinado, credencial: CredencialPsc): Promise<
    | { ok: true; xmlAssinado: Buffer; certificadoSerial: string; assinadoEm: string }
    | { ok: false; code: 'CREDENCIAL_EXPIRADA' | 'CREDENCIAL_REVOGADA' | 'FORA_DO_ESCOPO' | 'PSC_INDISPONIVEL'; message: string }
  >;
}
```

Gates que este contrato aciona quando virar código: snapshot de shape do DTO, um eventType de auditoria por assinatura
(`dfe.signature.remote`) na allowlist do `auditCanonical.ts`, e nenhum campo de segredo na trilha (allowlist PII).

## 5. Forks

**F-E8-1R: como o salão assina NF-e/NFC-e, já que o PAA não o alcança.** **12/10: REABERTO → (c) o Luminaris guarda o certificado (SE-S) do cliente**, para NFS-e, NF-e e NFC-e (dono, chat, 2026-10-12, questionário ([[D-2026-10-12-QUESTIONARIO-DONO]] §5ª rodada)), depois que a FAQ NFS-e 17.7 mostrou que o mTLS exige o certificado do próprio prestador. F-E8-2/F-E8-3 perdem o objeto. Histórico: **RATIFICADO (a)**: dono, chat, 2026-10-11,
*"Pode seguir a sua sugestao pra decisão nova"*, em resposta à recomendação (a) deste fork. A ratificação **não é
"executa"**: os itens 1–3 do §3 continuam precisando de pedido próprio, por PR. Efeito: a metade "NF-e/NFC-e pelo PAA"
da decisão (a) de 11/10 dá lugar ao PSC, e o F-E8-1 da `EMENDAS-BRIEF-2026-10-11` §8 fica **superado**.
- (a) **Certificado em nuvem num PSC**, o mesmo caminho da NFS-e. O cliente contrata o PSC e dá ao Luminaris uma
  credencial de assinatura com escopo (F-E8-2 (a) era a recomendação; **ratificado (b) em 12/10**: o Luminaris contrata o PSC e revende), e uma porta só assina os três DF-e. O Luminaris não guarda chave, e a
  decisão 2 de 26/09 continua valendo.
- (b) **Emissor terceiro que guarda o certificado do cliente** (o modelo dos emissores de nota por API). A guarda sai do
  Luminaris e vai para o fornecedor, mas a pergunta da MP 2.200-2 art. 6º p.ú. só muda de dono. Reabre a escolha de
  fornecedor.
- (c) **O Luminaris guarda o certificado (SE-S) do cliente.** Contraria a decisão 2 de 26/09 e o DOC-ICP-04 6.1.1.6 "c"
  e 6.1.1.8 (pesquisa F-1/F-2 de 10/10).

**Recomendação: (a).** É o único caminho regulado pela ICP-Brasil em que ninguém além do PSC custodia a chave (6.1.1.8),
reaproveita o F-E8-2 da NFS-e e deixa uma porta só para os três DF-e. Riscos: a latência do PSC na venda de balcão
(insumo ausente) e a pergunta F-3 sobre selo SE-S como "manifestação de vontade" (Res. CG 211/2024 art. 4º), que vale
para qualquer um dos três caminhos.

**F-E8-3: critério para escolher o PSC (F-E8-1R = a, ratificado).** **12/10: REABERTO → (b) lista curta homologada pelo Luminaris**, dono, chat, 2026-10-12, questionário ([[D-2026-10-12-QUESTIONARIO-DONO]]), por coerência com o F-E8-2 = (b) (o Luminaris contrata e revende). Histórico: **RATIFICADO (a)**: dono, chat, 2026-10-11 (depois das
22:23), questionário, *"Qualquer PSC (Recomendado)"*, com os dados do §9 em mãos. **Substitui** a ratificação (b) registrada
antes, no commit `4554422d` (dono, chat, 11/10: *"Pode ratificar e resolver"*), dada quando a recomendação ainda era (b) e
o §9 não existia. Não é "executa". Dados no §9.
- (a) **Qualquer PSC da LPSC, por um adaptador só, na API padrão do ITI (v0).** O cliente traz o PSC dele. O Luminaris
  só habilita o PSC depois de uma assinatura de teste real e de conferir que a cota contratada cobre o volume do salão.
- (b) **Lista curta homologada pelo Luminaris** (1–2 PSCs). O cliente escolhe entre eles.

**Recomendação: (a)**, revista em 11/10 com os dados do §9. A versão anterior recomendava (b) para ter "menos
adaptadores". Isso caiu: o DOC-ICP-17.01 obriga todo PSC a expor a mesma API OAuth 2.0, então são **um adaptador e N
PSCs**. O filtro que importa deixa de ser o fornecedor e passa a ser a **cota de assinaturas** e o **tempo de sessão**
(itens 4–6 do §9). Um PSC com cota baixa quebra a NFC-e do caixa no meio do ano.

## 6. Pendente de validação externa

1. **Advogado + SEFAZ-SP:** confirmar a leitura de que o salão (Simples com venda de balcão; Presumido/Real) não pode usar
   PAA pelo Ajuste SINIEF 9/22 cl. 1ª §§ 1º–2º.
2. **Advogado:** a pergunta F-3 de 10/10 (SE-S assina NF-e/NFC-e/DPS?) continua valendo para os três caminhos do F-E8-1R.
3. **Advogado (já no §10.3):** regresso contra o Luminaris pelo uso da credencial do PSC.

## 7. Insumos ausentes

- A LPSC vigente do ITI (versão textual e XML na AC Raiz): quais PSCs estão credenciados hoje e quais oferecem API de
  assinatura remota.
- Preço por assinatura e latência dos PSCs candidatos, porque decidem a NFC-e por venda.
- A NT 2026.001 v1.02b na íntegra: só importa se o dono quiser o PAA para um futuro cliente MEI de e-commerce, que está
  fora do salão.

## 8. Achados fora de escopo

- A pesquisa de 10/10 (`pesquisa-lei-2026-10-10/parceria-consumidor-a1.md` F-4) registrou o "foco declarado: MEI, produtor
  rural e Simples" como limite em aberto (3). A cl. 1ª § 2º fecha esse limite, e a pesquisa precisa de uma linha de errata.
- O `PERGUNTAS-DE-LEI-2026-10-10.md:449` diz que o PAA "assina NF-e e NFC-e sem guardar o certificado do cliente" sem o
  perfil. Mesma errata.

## Grau

- **Verificado:** §1 itens 1–5, com o texto do CONFAZ e do SVRS lido em 11/10 nesta sessão. O § 2º foi citado literal.
- **Inferido:** o enquadramento do salão no §1 ("Leitura") e os efeitos do §2. O passo está escrito para quem quiser
  discordar.
- **Indício:** os candidatos a PSC do F-E8-3 (diagrama do ITI de 2022).
- **Checagem que teria falhado se eu estivesse errado:** se o § 2º não existisse ou tivesse outro sujeito, a citação
  literal do CONFAZ teria mostrado. Ela mostrou o contribuinte como sujeito.

## 9. Dados para o F-E8-3 (levantados em 2026-10-11)

> **Reconferido em 27/10** (dossiê `pesquisas-legais/fila-2026-10-27-bloco6-terceiros`, fold 28/10): lista do ITI sem
> mudança; DOC-ICP-17.01 vigente = v3.0, com API e SLA iguais para todos; Certisign achada a R$ 324,40 (sem cota
> informada); a página de certificado da loja do Serpro dá 404; Valid e DigitalSign iguais às linhas abaixo. O pedido
> escrito no fim desta seção vai só a DigitalSign, Certisign e Safeweb.

| # | Fato | Fonte | Grau |
|---|---|---|---|
| 1 | **8 PSCs credenciados:** ACDIGITAL (23/10/2025), DIGITALSIGN (25/10/2023), SERPRO (13/04/2018), CERTISIGN (24/10/2018), SOLUTI (18/01/2019), SAFEWEB (26/03/2019), VALID (19/09/2019), SYNGULARID (22/07/2024). A página não diz o tipo de serviço de cada um | [ITI, Lista de PSC](https://www.gov.br/iti/pt-br/assuntos/icp-brasil/lista-de-prestadores-de-servico-de-confianca-psc), atualizada em 17/09/2026 | **Verificado** |
| 2 | **API obrigatória e igual para todos:** "Deverá ser utilizado o framework OAuth 2.0 (RFC 6749 e RFC 7636) para implementação da interface aos serviços de confiança dos PSC". Outra interface é só "adicionalmente". Serviços obrigatórios: código de autorização, token, assinatura, cadastro de aplicação com certificado, listagem e recuperação de certificado, localização de titular. Caminhos `<URI-base>/v0/oauth/authorize`, `/oauth/token` e `/oauth/signature` | [DOC-ICP-17.01 v2.3](https://www.gov.br/iti/pt-br/assuntos/legislacao/documentos-principais/DOCICP17.01verso2.3PROCEDIMENTOSOPERACIONAISMNIMOSPARAOSPRESTADORESDESERVIODECONFIANADAICPBRASIL.pdf) §§ 6.4.1–6.4.5 | **Verificado** (texto extraído do PDF). A pesquisa de 10/10 cita uma v3.0 (IN ITI 20/2020) que não li. Conferir se a API v0 mudou |
| 3 | **Sessão de assinatura:** o escopo `signature_session` permite "várias assinaturas em várias chamadas a API" enquanto o token valer ou não for revogado, e o `lifetime` é pedido em segundos. O titular autoriza no equipamento dele, e "as aplicações não deverão coletar fatores de autenticação do titular" (6.4.3.2). Uptime mínimo de 99,99% ao mês (6.3.2) | idem | **Verificado** |
| 4 | **Tempo de sessão na prática:** no Bird ID (Soluti), o titular escolhe de 1 a 12 h. Uma documentação de integrador mostra `lifetime=2592000` (30 dias), mas como exemplo, não como limite garantido | [VaultID/CESS](https://docs.vaultid.com.br/workspace/cess/api/autenticacao-e-autorizacao-1), suporte de terceiros | **Indício** (não é documentação do PSC) |
| 5 | **Cotas e preços (e-CNPJ em nuvem):** Valid (VIDaaS): 12 meses por R$ 208,00, com **6.000 assinaturas por ano** (4 meses: 1.000). DigitalSign: 12 meses por R$ 180,00 e 24 meses por R$ 220,00, "Sem Limite de Transações e Assinaturas", sem as condições escritas. Soluti (Bird ID): a página só traz o PF, 5.000 transações por ano e plano de R$ 34,90/mês ou R$ 149,90/ano; o PJ não aparece. SafeID (Safeweb): planos com volume, sem número na página. Serpro (NeoID), Certisign, SyngularID e ACDIGITAL: não achei cota nem preço | [Valid](https://validcertificadora.com.br/products/e-cnpj-a3-em-nuvem), [DigitalSign](https://www.digitalsigncertificadora.com.br/pt/ds-cloud), [Soluti](https://soluti.com.br/certificado-digital/bird-id/) | **Verificado** nas páginas (preço de loja muda); o resto **não encontrado** |
| 6 | **Conta de volume (inferida, com volume assumido):** 40 vendas por dia × 26 dias × 12 meses = **12.480 NFC-e por ano**, cada uma assinada uma vez, mais cancelamentos e eventos. Com a cota da Valid (6.000) ou do Bird ID PF (5.000), o caixa para por volta de junho. Com 20 vendas por dia, 6.240 por ano, a Valid já não cobre. O volume real do salão não está no repo | conta | **Inferido**. O volume é **assumido** |

**O que isso muda no produto (inferido):**
- Com `signature_session`, o titular aprova uma vez por sessão, não uma vez por nota. Se o PSC limitar a sessão a 12 h,
  o salão precisa de **uma aprovação por dia no celular**, na abertura do caixa. Isso entra no checklist como fluxo de
  "sessão vencida → NFC-e pendente → pedir reaprovação", e não como erro.
- A cota passa a ser um **dado do cadastro do PSC no Luminaris**, com um alerta quando o consumo projetado passar dela,
  porque o PSC pode recusar a assinatura no meio do expediente.

**Para fechar o F-E8-3, perguntar por escrito a 2–3 PSCs** (DigitalSign, Valid e Soluti têm preço público. Sugestão de
texto): *"Para e-CNPJ em nuvem usado por um sistema emissor de NFC-e via API OAuth (DOC-ICP-17.01, escopo
signature_session): (1) qual a cota de assinaturas por ano e o que acontece ao estourar? (2) qual o lifetime máximo do
token de signature_session? (3) há preço por volume acima da cota? (4) o certificado é SE-S ou e-CNPJ A3?"*

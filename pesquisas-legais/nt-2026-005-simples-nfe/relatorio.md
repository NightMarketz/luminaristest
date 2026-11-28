# Relatório de pesquisa legal — nt-2026-005-simples-nfe

**Pergunta:** O que a NT 2026.005 v1.00 exige da NF-e e NFC-e do Simples Nacional e do MEI, e a partir de quando?
**Aberto em:** 2026-11-28T19:20:04-03:00 · **Atualizado em:** 2026-11-28T19:21:07-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
A NT 2026.005 v1.00 (publicada em 30/10/2026, NF-e e NFC-e, modelos 55 e 65) [D01] é a nota com as orientações do
IBS/CBS para o Simples. No Simples **sem** regime regular de IBS/CBS (CRT 1): cada item leva `cAtivSN`, não leva
`gIBSCBS`, leva `gTribSN` com `gIBSSN` (`pIBSSN`, `vIBSSN`) e `gCBSSN` (`pCBSSN`, `vCBSSN`); o total leva
`total/IBSCBSTot/gTribSN`. MEI (CRT 4) não informa o grupo IBSCBS. Implantação dos campos: teste até 26/10/2026,
produção 16/11/2026 [D01 p. 3], adiada para 14/12 pelo aviso de 12/11 no portal da SVRS. O evento 412140 é do fisco e
tem implementação futura. O servidor não tem nenhum desses campos (`git grep` em `server/` e `my-app/`, 28/11).

## 2. Fundamentação
| Ponto | Onde na NT | Fonte |
|---|---|---|
| `tpRegimeIBSCBS` só para optante do regime regular ou com opção pendente | §2.1 e grupo C (C21a) | [D01] |
| `cAtivSN` por item para optante do Simples ("devem informar"); domínio 01, 02, 03, 04, 90 | §2.2 e I17d | [D01] |
| Tabela de preenchimento por regime | §2.3, p. 6 | [D01] |
| MEI não informa o grupo IBSCBS | §2.3, fim | [D01] |
| `gTribSN` dentro de UB12; `pCBSSN`/`vCBSSN` 1-1, `gIBSSN` 0-1 | UB115a a UB115g | [D01] |
| Rejeições 1275, 1276, 1277 e 1284 (coerência dos totais) | §4, W59h a W59j | [D01] |
| Devolução e retorno por recusa espelham o item referenciado | §2.4 | [D01] |

## 3. Vigência conferida
- Cronograma da própria NT: teste até 26/10/2026, produção 16/11/2026 [D01 p. 3].
- Adiamento para 14/12: aviso "Alteração em datas de implantação de Notas Técnicas", 12/11/2026, em
  <https://dfe-portal.svrs.rs.gov.br/Nfe/Avisos> (lido por subagente de leitura; o aviso não escreve o ano).
- Versão: só a v1.00 aparece na lista do Portal da NF-e em 28/11/2026.
- Obrigatoriedade do grupo IBSCBS para CRT 1 a partir de 04/01/2027: vem do nosso BRIEF-NFCE (`[RTC-SIMPLES]`, NT
  2025.002 v1.51); **não reconferida hoje**.

## 4. Ambiguidades
- Entre 14/12 e 04/01/2027: a NT diz "devem informar" `cAtivSN`, mas esta NT não traz regra de rejeição para a falta
  dele nem do `gTribSN`. Leitura segura: informar a partir da implantação. Não verificado se outra NT ou o XSD exige.
- O nosso BRIEF diz que o grupo IBSCBS é exigido para CRT 1/2/4 a partir de 04/01/2027; a NT 2026.005, mais nova,
  diz que o MEI não informa o grupo. Conferir a regra UB12-10 na NT 2025.002 vigente (não afeta a emissão atual: o MEI
  está fora do escopo da NF-e no código).
- A NT não diz de que período de apuração sai a alíquota efetiva de `pIBSSN`/`pCBSSN`.

## 5. Lacunas
- Pacote de esquemas XSD correspondente: não baixado.
- NT 2025.002 vigente (regra UB12-10): não relida.
- Acervo ctresb/leis: nota técnica não é norma do acervo; a fonte é o portal oficial.
- Proveniência de [D01]: `legal.py baixar` falhou (o portal exige cookie e entra em laço de redirecionamento). O PDF
  foi baixado com `curl` e cookie jar da mesma URL oficial, em 28/11, com ok do dono, e registrado pelo `cmd_baixar`
  com o `http_get` substituído pelos bytes locais. SHA-256 `5219882256663336301c0daa36e9d4bcece49b15f100025b39c9cf913055b85e`.
- As tabelas das p. 3 e 6 foram conferidas na tela (visualizador de PDF) e batem com o texto extraído.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** D01_exibirArquivo-aspx — Órgãos federais (Receita, ANPD, INSS, etc.)  
  Link oficial: <https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=HInG7WD5Sj8=>  
  Baixado em 2026-11-28T19:21:06-03:00 · arquivo local `docs/D01_exibirArquivo-aspx.pdf` · SHA-256 `5219882256663336301c0daa36e9d4bcece49b15f100025b39c9cf913055b85e`

## Registro de buscas
_Nenhuma busca registrada._

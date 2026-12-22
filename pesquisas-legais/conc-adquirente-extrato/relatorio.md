# Relatório de pesquisa legal — conc-adquirente-extrato

**Pergunta:** O extrato da adquirente traz dado do portador do cartao (numero mascarado, nome). O que a LGPD pede ao importar, e em que data a taxa da adquirente e despesa?
**Aberto em:** 2026-12-22T14:19:00-03:00 · **Atualizado em:** 2026-12-22T14:22:11-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
1. O extrato da adquirente pode trazer dado pessoal do portador (nome, número de cartão mascarado): é "informação relacionada a pessoa natural identificada ou identificável" [D01] art. 5º I. O tratamento se limita "ao mínimo necessário" [D01] art. 6º III. O salão não precisa desses campos para conciliar: bastam NSU, autorização, bandeira, parcela, datas e valores. **Conclusão de desenho:** o importador grava só as colunas mapeadas, não oferece campo para nome nem para número de cartão, e não guarda o arquivo.
2. A taxa da adquirente é despesa do período da venda: a escrituração registra as mutações "segundo o regime de competência" [D02] art. 177, caput. O desconto de antecipação nasce na data em que a adquirente antecipa, que é quando o salão contrata a antecipação.

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Dado pessoal | Lei 13.709/2018, art. 5º I | [D01] | "dado pessoal: informação relacionada a pessoa natural identificada ou identificável" |
| Mínimo necessário | Lei 13.709/2018, art. 6º III | [D01] | "necessidade: limitação do tratamento ao mínimo necessário para a realização de suas finalidades" |
| Competência | Lei 6.404/1976, art. 177 | [D02] | "registrar as mutações patrimoniais segundo o regime de competência" |

## 3. Vigência conferida
- Alertas do acervo e como foram resolvidos (fonte oficial conferida? [Dnn]): nenhum alerta em [D01] e [D02]; texto compilado, cópia de 13/10/2026.
- Redação atual / alterações posteriores: não procurei alteração posterior a 13/10/2026.
- Regulamentação pendente ou norma mais específica: não li as normas do Banco Central sobre registro de recebíveis de cartão nem o padrão PCI (que é contrato da bandeira, não lei).

## 4. Ambiguidades (só o que precisa de decisão humana)
Nenhuma que mude o desenho. Se NSU e código de autorização, sozinhos, são dado pessoal: tratados como se fossem (ficam no escopo do tenant e não vão a log).

## 5. Lacunas
- Não foi lida norma que classifique o desconto de antecipação como despesa financeira; é classificação do plano de contas, a confirmar com o contador (P-CA-1 do BRIEF).
- A Lei 6.404 rege sociedade por ações; a extensão da competência à pequena empresa por norma do CFC não foi lida (herdado: P-DN-3 do PRE-ADR-DINHEIRO).
<!-- /ANALISE -->

## Fontes consultadas
> As cópias locais citadas abaixo (`docs/D01_…`, `docs/D02_…`) **não são versionadas**. O texto está no link do acervo
> (com o commit) e na fonte oficial de cada norma: [D01] <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2018-08-14;13709> ·
> [D02] <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1976-12-15;6404>. O SHA-256 de cada cópia está na linha da fonte.

- **[D01]** Lei nº 13.709 de 14/08/2018 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/183a6accb5801eb88fe63d57acdd375ae6339401/federal/leis-ordinarias/2018/lei-13709-2018-08-14.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2018-08-14;13709> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T14:19:08-03:00 · arquivo local `docs/D01_lei-13709-2018-08-14.md` · SHA-256 `72d32431037ce85955c6f959f50f11d10971a8ec36f93cdae5ee3459ec66a4dd`
- **[D02]** Lei nº 6.404 de 15/12/1976 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/93b36bd206c427bbc1105b9d267654e75e7e6f56/federal/leis-ordinarias/1976/lei-6404-1976-12-15.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1976-12-15;6404> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-22T14:19:11-03:00 · arquivo local `docs/D02_lei-6404-1976-12-15.md` · SHA-256 `5d16d68dae24463ba09ac3b4557d4a2b4b2004d0abee18d0783446f79e6fcb27`

## Registro de buscas
_Nenhuma busca registrada._

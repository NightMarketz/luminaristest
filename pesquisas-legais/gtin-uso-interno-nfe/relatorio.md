# Relatório de pesquisa legal — gtin-uso-interno-nfe

**Pergunta:** a SEFAZ aceita, no `cEAN` da NF-e/NFC-e, um código de 13 dígitos de circulação restrita (prefixo 2)? O que
informar quando o produto não tem GTIN?
**Data:** 2026-12-23 · **Para:** CP-PR-4 do `BE-INCR-CADASTRO-PRODUTO` (CP-19)

## 1. Conclusão

1. **Aceita, no sentido de não rejeitar.** A regra I03-20 recusa prefixo fora da tabela (rej. 882) [D04], e as faixas
   020–029, 040–049 e 200–299 constam na tabela, marcadas como "números de circulação restrita" [D02].
2. **Mas não é o que a norma manda informar.** O Ajuste SINIEF 7/05, cláusula 3ª, § 6º, obriga o cEAN "quando o produto
   comercializado possuir código de barras com GTIN (Numeração Global de Item Comercial)" [D01]. O código que a loja ou a
   balança cria para uso próprio não é numeração global. O Ajuste SINIEF 19/16 (NFC-e), cláusula 4ª, VI, tem a mesma regra.
3. **Sem GTIN, a nota diz `SEM GTIN`** (regra I03-30 do MOC) [D04].

**Escolha adotada:** quando o código vem do **cadastro** e é de circulação restrita, a nota imprime `SEM GTIN`. O que o
contador digitou no **perfil fiscal** segue como está: a nota de quem já emite não muda.

## 2. Fundamentação

| Ponto | Norma | Fonte |
|---|---|---|
| Obrigatório informar o cEAN de quem tem GTIN (NF-e) | Ajuste SINIEF 7/05, cl. 3ª, § 6º | [D01] |
| Mesma regra na NFC-e | Ajuste SINIEF 19/16, cl. 4ª, VI | `pesquisas-legais/nfe-danfe-ibscbs-nt2026010`, D02 |
| Dígito verificador errado: rej. 611 | MOC 7.0, Anexo I, I03-10 | [D04] |
| Prefixo fora da tabela: rej. 882 | MOC 7.0, Anexo I, I03-20 | [D04] |
| Produto sem GTIN: literal "SEM GTIN" | MOC 7.0, Anexo I, I03-30 | [D04] |
| Faixas de circulação restrita | Tabela Prefixo GS1, `indEsp = 1` | [D02] |
| Consulta ao cadastro de GTIN (rej. 890 a 892): só prefixo 789 e 790 | NT 2021.003 v1.50, 9I03-10 a 9I03-30 | [D03] |

## 3. Vigência conferida

- [D01] é o texto compilado do CONFAZ, lido em 23/12/2026. O acervo ctresb/leis não cobre Ajuste SINIEF nem nota técnica.
- [D03] é a versão 1.50, de 25/09/2026. As regras do Grupo V dela entram em produção em 01/09/2027.
- [D02] é de 19/10/2017, a versão que o Portal servia em 23/12/2026.

## 4. O que não foi verificado

- Autorização real de uma nota com código de circulação restrita em homologação (a leitura é das regras publicadas).
- Se alguma SEFAZ estadual tem regra própria mais dura que a do MOC.

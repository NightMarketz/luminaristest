# Relatório de pesquisa legal — lgpd-pseudonimizacao-agente-externo

**Pergunta:** LGPD arts. 12 e 13: dado pseudonimizado continua dado pessoal? efeito para agente externo que recebe token em vez do dado
**Aberto em:** 2026-12-09T09:41:43-03:00 · **Atualizado em:** 2026-12-09T09:42:03-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->
## 1. Conclusão
O token que o Luminaris entrega ao agente externo no lugar do dado (ex.: `cliente_17`) **continua dado pessoal**.
A LGPD só exclui da lei o dado **anonimizado**, e só enquanto a anonimização não puder ser revertida "utilizando
exclusivamente meios próprios" ou "com esforços razoáveis" [D01 art. 12 caput; art. 5º III]. O Luminaris guarda a tabela
token → dado em nome do tenant e reverte o token sempre que executa uma ação: a reversão é por meio próprio e imediata.
É exatamente a pseudonimização descrita na lei: o dado só volta a se associar à pessoa "pelo uso de informação adicional
mantida separadamente pelo controlador" [D01 art. 13 §4º].

Efeito no nó VINCULO-AGENTE-EXTERNO: a pseudonimização é **minimização** [D01 art. 6º III], não saída da lei. Termo do
vínculo, finalidade, log por envio [D01 art. 37] e mecanismo de transferência internacional valem igual para o que sai
tokenizado. Confirma a regra 6 de `D-2026-12-09-VINCULO-AGENTE-EXTERNO`.

## 2. Fundamentação
| Ponto | Norma (art.) | Fonte | Trecho literal |
|---|---|---|---|
| Só o anonimizado sai da lei | LGPD art. 12 caput | [D01] | "Os dados anonimizados não serão considerados dados pessoais para os fins desta Lei, salvo quando o processo de anonimização ao qual foram submetidos for revertido, utilizando exclusivamente meios próprios, ou quando, com esforços razoáveis, puder ser revertido." |
| O que é razoável | LGPD art. 12 §1º | [D01] | "fatores objetivos, tais como custo e tempo necessários para reverter o processo de anonimização, de acordo com as tecnologias disponíveis, e a utilização exclusiva de meios próprios" |
| Anonimizado | LGPD art. 5º III | [D01] | "dado relativo a titular que não possa ser identificado, considerando a utilização de meios técnicos razoáveis e disponíveis na ocasião de seu tratamento" |
| Pseudonimização | LGPD art. 13 §4º | [D01] | "o tratamento por meio do qual um dado perde a possibilidade de associação, direta ou indireta, a um indivíduo, senão pelo uso de informação adicional mantida separadamente pelo controlador em ambiente controlado e seguro" |

## 3. Vigência conferida
- Alertas do acervo e como foram resolvidos: nenhum. Texto compilado (vigente), cópia de 2026-10-13 (57 dias), sem
  "(Redação dada por …)" nos trechos citados. Fonte oficial não consultada, por não haver evidência de texto mais novo.
- Redação atual / alterações posteriores: os arts. 5º III, 12 e 13 §4º estão com a redação original no acervo.
- Regulamentação pendente ou norma mais específica: o art. 12 §3º diz que a ANPD "poderá dispor sobre padrões e técnicas"
  de anonimização. Não procurei resolução da ANPD sobre isso (ver Lacunas).

## 4. Ambiguidades (só o que precisa de decisão humana)
- **De quem são os "meios próprios" do art. 12?** (a) Do agente que recebe o token: sem a tabela, ele não reverte
  sozinho, e o dado seria anonimizado **para ele**. (b) De quem trata o dado na cadeia (tenant e Luminaris), que reverte
  na hora. Efeito de (a): o envio ao agente sairia da LGPD (sem termo, sem log, sem art. 33). Efeito de (b): tudo vale.
  **Leitura mais segura: (b)**, por três motivos: o agente age em nome do controlador, que tem a tabela; o mesmo envio
  costuma levar valor, data e cidade, que permitem reidentificar "com esforços razoáveis" (art. 12 caput, 2ª parte); e o
  art. 13 §4º trata a pseudonimização como tratamento de dado que segue ligado ao controlador. O nó já adota (b).
  Pergunta ao advogado, se quiser fechar: "Um identificador opaco entregue a um operador que não tem a tabela de
  reversão, mas age em nome do controlador que a tem, é dado anonimizado para esse operador nos termos do art. 12?"
- **O art. 13 §4º define pseudonimização só "para os efeitos deste artigo"** (estudos em saúde pública). Fora dele, a lei
  não tem definição geral de pseudonimização; o que decide é o teste do art. 12. Não muda a conclusão.

## 5. Lacunas
- Não consultei regulamento, guia ou estudo técnico da ANPD sobre anonimização e pseudonimização (art. 12 §3º). Se
  existir, pode dar critério de "esforço razoável" mais preciso; não muda a leitura segura (b).
- Não consultei jurisprudência.
<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei nº 13.709 de 14/08/2018 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/183a6accb5801eb88fe63d57acdd375ae6339401/federal/leis-ordinarias/2018/lei-13709-2018-08-14.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:2018-08-14;13709> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-09T09:41:49-03:00 · arquivo local `docs/D01_lei-13709-2018-08-14.md` · SHA-256 `72d32431037ce85955c6f959f50f11d10971a8ec36f93cdae5ee3459ec66a4dd`

## Registro de buscas
_Nenhuma busca registrada._

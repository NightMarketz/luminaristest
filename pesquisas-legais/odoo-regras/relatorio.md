# Relatório de pesquisa legal — odoo-regras

**Pergunta:** Posso observar a estrutura do Odoo, traduzir para a nossa arquitetura e copiar todas as decisoes de negocio?
**Aberto em:** 2026-12-03T10:31:50-03:00 · **Atualizado em:** 2026-12-03T10:32:42-03:00
**Método:** acervo ctresb/leis como fonte primária (texto convertido de fonte oficial); fonte oficial
conferida quando há evidência de texto mais novo. Documentos salvos com hash para referência.

<!-- ANALISE -->

## Conclusão
Regra de negócio como ideia ou método pode ser observada e reimplementada (Lei 9.610/98 art. 8º, I, II e VII; Lei 9.609/98 art. 6º, III) [D01][D04]. Traduzir ou adaptar o código não é "só a regra": programa tem o regime das obras literárias (Lei 9.609 art. 2º) e tradução/adaptação dependem de autorização (Lei 9.610 art. 29, III e IV), que no Community é a LGPL-3, com as condições dela.

## Fundamentação
- Não protegidos: ideias, procedimentos normativos, sistemas, métodos; esquemas e regras de negócio; aproveitamento das ideias contidas nas obras (9.610 art. 8º I, II, VII).
- Protegidos: programa (art. 7º XII), traduções/adaptações (XI), compilações e bases pela seleção/organização, sem abranger os dados em si (XIII, §2º).
- Semelhança por característica funcional, norma ou limitação de forma não é ofensa (9.609 art. 6º III).
- Enterprise: licença proprietária; usar conhecimento confidencial obtido por contrato é concorrência desleal, excluído o público ou evidente (9.279 art. 195 XI) [D02].
- LGPL-3/GPL-3 (arquivo LICENSE do ramo 20.0): "modify" inclui adaptar parte da obra de modo que exija permissão; interação por rede sem entrega de cópia não é "convey".

## Ambiguidades
Onde a regra acaba e a expressão começa (estrutura detalhada de modelos, nomes, textos, dados XML) é questão de caso concreto. Leitura mais segura: especificação escrita em palavras próprias e implementação sem o código aberto ao lado. Pergunta para advogado, se for reaproveitar código ou dados: "reimplementação em TypeScript feita a partir do fonte LGPL-3 configura obra derivada no regime da Lei 9.609?"

## Alerta resolvido
O alerta de [D03] (cópia do acervo curta, republicação) está resolvido pelo texto oficial do Planalto [D04].

## Grau
Texto de lei conferido; "portar Python para TypeScript é obra derivada" é inferência.

## Lacunas
Não analisados: texto integral atual da licença Enterprise, AGPL-3 da OCA, marca e conjunto visual, patentes, jurisprudência.

<!-- /ANALISE -->

## Fontes consultadas
- **[D01]** Lei nº 9.610 de 19/02/1998 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/7521d5a91a6dee0f901111464d1d5a43f4ff6760/federal/leis-ordinarias/1998/lei-9610-1998-02-19.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1998-02-19;9610> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-03T10:31:52-03:00 · arquivo local `docs/D01_lei-9610-1998-02-19.md` · SHA-256 `4c4059fd013ef1df5b28315d6d2494817474224556cc3b599fa31830f3516957`
- **[D02]** Lei nº 9.279 de 14/05/1996 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/73be21d7953e8c1796f6daf314e56706a88eebc5/federal/leis-ordinarias/1996/lei-9279-1996-05-14.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1996-05-14;9279> · versao_texto: compilada (texto vigente) · cópia de 2026-10-13  
  Lido em 2026-12-03T10:31:54-03:00 · arquivo local `docs/D02_lei-9279-1996-05-14.md` · SHA-256 `232176eedbbd78c90d7dae06a7926d8e014169db80d5c079c873e3fa9fed716d`
- **[D03]** Lei nº 9.609 de 19/02/1998 — Acervo ctresb/leis (espelho de fonte oficial)  
  Acervo: <https://github.com/ctresb/leis/blob/1936b8afecf9a3a5dda07fcc0ce135ba04e99db8/federal/leis-ordinarias/1998/lei-9609-1998-02-19.md>  
  Fonte oficial declarada: <https://normas.leg.br/?urn=urn:lex:br:federal:lei:1998-02-19;9609> · versao_texto: republicação/retificação · cópia de 2026-10-13  
  Lido em 2026-12-03T10:31:57-03:00 · arquivo local `docs/D03_lei-9609-1998-02-19.md` · SHA-256 `44cec95a5bab2aa35ac65ca69762f97482d53cb770e600d7bbcc854724f31d84`  
  ⚠ versao_texto = 'republicação/retificação' (não é texto compilado: alterações posteriores não aparecem)  
  ⚠ corpo curto ou com aviso (texto integral pode faltar)
- **[D04]** L9609 — Presidência - legislação federal  
  Link oficial: <https://www.planalto.gov.br/ccivil_03/leis/l9609.htm>  
  Baixado em 2026-12-03T10:32:02-03:00 · arquivo local `docs/D04_l9609-htm.html` · SHA-256 `09f5711977d1a6e34a84cfd714f981c516ee0c44ef4fb3ed1bb71009c60ff364`

## Registro de buscas
_Nenhuma busca registrada._

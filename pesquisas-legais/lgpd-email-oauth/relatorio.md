# Relatório de pesquisa legal — lgpd-email-oauth

**Pergunta:** O Luminaris enviar, e talvez ler, e-mail pela caixa do cliente (OAuth com Google, Microsoft e outros, um
aplicativo por cliente): papéis na LGPD, transferência internacional, e o que o produto precisa entregar.  
**Feito em:** 2026-12-19, para o nó `EMAIL-CONECTORES`.  
**Método:** a lei e as resoluções já estão salvas com hash em `pesquisas-legais/lgpd-teammates-ia-mcp/docs` (D01 a D10);
as citações `[Dxx]` são desse dossiê. D01, D03, D05 e D10 foram conferidas de novo hoje; D09 e D19 valem como o dossiê as
leu em 29/10/2026. Novo aqui: os contratos e páginas de fornecedor (§6), lidos em
19/12/2026. Sem `manifest.json`: as páginas novas não foram salvas no repositório.

Graus: **verificado** = li o texto; **inferido** = aplicação minha; **fato de fornecedor** = não é norma.
Não substitui o parecer do advogado (§5).

## 1. Conclusão

**Em duas linhas:** enviar pela caixa do cliente é o caminho com menos exigências, porque o e-mail sai por um serviço que
o cliente já contratou. Ler a caixa é permitido, mas traz dado de terceiros e pode trazer dado sensível; pede filtro,
prazo de guarda e termo próprio.

| Caminho | Situação | Motivo |
|---|---|---|
| Enviar por Google Workspace | pode | contrato do Google traz cláusulas-padrão para o Brasil |
| Enviar por Microsoft 365 | pode, com uma dúvida para o advogado | o contrato lido não cita Brasil, LGPD nem ANPD |
| Ler a caixa | só com as travas do §4 | terceiros, possível dado sensível, caixa de funcionário |
| IA lendo a caixa | só com provedor que tenha mecanismo de transferência | dossiê `lgpd-teammates-ia-mcp` §6 |
| Resend, como está hoje | não recomendado | recusa as cláusulas da ANPD; dossiê `landing-resend-transferencia-internacional` |

## 2. Papéis

- **Cliente = controlador:** decide para quem escreve e por quê [D01 art. 5º VI]. *Inferido.*
- **Luminaris = operador:** trata "segundo as instruções fornecidas pelo controlador" [D01 art. 39]. Se usar o conteúdo
  para fim próprio, como treinar IA, deixa de ser só operador. *Inferido.*
- **Google ou Microsoft = operador contratado pelo cliente**, não pelo Luminaris: a conta e o contrato são dele. Um
  aplicativo por cliente reforça essa separação. *Inferido.*
- O operador responde junto quando descumpre a lei ou não segue as instruções lícitas [D01 art. 42 §1º I]. *Verificado.*
- Os dois mantêm registro das operações [D01 art. 37] e adotam medidas de segurança [D01 art. 46]. *Verificado.*

## 3. Base legal e transferência internacional

- **Base legal:** é a da finalidade do e-mail, e quem a define é o cliente. Proposta e cobrança: execução de contrato ou
  procedimento preliminar [D01 art. 7º V]. Histórico do lead: legítimo interesse [art. 7º IX], que só admite os dados
  "estritamente necessários" e exige transparência [art. 10 §§1º e 2º]. *Inferido.*
- **Dado sensível** (saúde, por exemplo, numa clínica) não aceita legítimo interesse: segue o art. 11. *Inferido.*
- **Transferência:** exige base legal e um mecanismo válido [D03 Anexo I art. 9º]. Só a União Europeia (com Islândia,
  Liechtenstein e Noruega) tem adequação reconhecida [D09]. Quem verifica o mecanismo é o controlador; o operador presta
  auxílio [D03 Anexo I art. 4º]. *Verificado.*
- **Google Workspace:** o adendo de dados cobre Workspace e tem a seção "Brazil", com as BR SCCs [F1]. O dossiê dos
  Teammates já conferiu que o texto é o da ANPD [D19]. *Fato de fornecedor.*
- **Microsoft 365:** o adendo de 01/11/2026 não tem nenhuma ocorrência de Brasil, LGPD, ANPD ou 13.709 no texto [F2]. O
  que existe é o compromisso de guardar o conteúdo da caixa, em repouso, só no Brasil quando o ambiente foi criado no
  Brasil [F3]. Isso não exclui acesso ou processamento fora. Os Termos de Produto não foram lidos. *Fato de fornecedor.*
- **Conta gratuita (@gmail.com, @outlook.com):** o adendo do Google define conta como a de Workspace ou Cloud Identity
  [F1]. Não achei contrato de operador para conta gratuita. *Inferido:* não aceitar no começo.
- **Servidor do Luminaris fora do Brasil ou da UE** criaria outra transferência. Vale a regra já escrita no dossiê dos
  Teammates (§5, L2).

## 4. O que o produto precisa entregar

**Para enviar:**
1. Registro de quem enviou, quando, para qual contato, com que finalidade e resultado. Sem o corpo da mensagem no log.
2. Chave de acesso cifrada, com a menor permissão. Desligar a caixa apaga a chave. Vazamento de "dados de autenticação em
   sistemas" é um dos critérios de risco relevante em incidente [D10 art. 5º IV].
3. Termo de tratamento de dados com o cliente. A LGPD não o exige expressamente; a ANPD o chama de boa prática [D05 §55].
4. Prazo, nesse termo, para o Luminaris avisar o cliente de incidente. O cliente tem três dias úteis para comunicar à
   ANPD e aos titulares, em dobro se for de pequeno porte, e guarda o registro por cinco anos [D10 arts. 6º, 9º e 10].

**A mais, para ler:**
5. Ligação por pessoa, com aviso claro do que será copiado.
6. Só conversas com contatos já cadastrados no CRM. Nunca a caixa inteira [D01 art. 6º III].
7. Anexo não entra sozinho; a pessoa escolhe.
8. Botão para tirar uma conversa do histórico, e prazo de guarda configurável: o dado é eliminado após o término do
   tratamento, salvo as exceções da lei [D01 arts. 15 e 16].
9. Busca e exportação por pessoa, para o cliente atender aos pedidos dos titulares [D01 art. 18].
10. IA desligada por padrão; ligada, só lê as conversas já filtradas e nunca envia sozinha.

## 5. Perguntas ao advogado

- **L-EMAIL-1:** o cliente usa Microsoft 365 com a caixa guardada no Brasil, e o contrato da Microsoft não cita as
  cláusulas da ANPD. Há transferência internacional sem mecanismo? Quem responde: o cliente, que contratou, ou também nós?
- **L-EMAIL-2:** a empresa pode copiar ao CRM conversas da caixa profissional do funcionário? Com que aviso, e o que fazer
  com mensagem pessoal? (Parte trabalhista não pesquisada.)
- **L-EMAIL-3:** para clínica, que base do art. 11 permite guardar e-mail de paciente no histórico?

L-EMAIL-1 vale desde o envio pela Microsoft. L-EMAIL-2 e L-EMAIL-3 só travam a leitura da caixa.

## 6. Fontes de fornecedor (19/12/2026)

- **[F1]** [Google — adendo de tratamento de dados](https://cloud.google.com/terms/data-processing-addendum)
- **[F2]** [Microsoft — página do adendo de proteção de dados](https://www.microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA),
  arquivo em inglês de 01/11/2026, SHA-256 `f324f04afcb9763324411da705e6df6d79b704c74dab04f0a6e62bc2404425aa`
- **[F3]** [Microsoft — residência de dados do Exchange Online](https://learn.microsoft.com/en-us/microsoft-365/data-residency/m365-dr-service-exo?view=o365-worldwide)

## 7. Lacunas

- Contrato de dados da Zoho, Termos de Produto da Microsoft e termos das contas gratuitas: não lidos.
- Regras de e-mail de campanha: fora do escopo do nó.

# BE-INCR-PAIS-NA-BORDA-F4 — formato de documento do motor de tabelas por registro

- **Data:** 23/12/2026 · **Nó:** [[PAIS-NA-BORDA]], fatia **F4** (`docs/adr/ADR-PAIS-NA-BORDA.md` §5) · **Prazo:** 24/12/2026 (dono, 23/12;
  era 26/02/2027). Dia de cada PR: calendário na nota do nó.
- **Autorização:** ADR Accepted em 24/11 (§5, F4) e dono, chat, 23/12/2026: *"Vamos brifar todos os que estão faltando do país na
  borda"*. Autorizou o **BRIEF**. **Código:** dono, chat, 23/12/2026, *"Executa as seis"*
  (fork do §7 ratificado no mesmo dia).
- **Base medida:** `origin/main` `b8b776199`. Graus: **V** verificado · **I** inferido · **L** localizado por busca.

```
RESUMO PARA O DONO
O QUE MUDA:     as tabelas que o usuário monta deixam de ter "CPF" e "CNPJ" cravados no motor; o Brasil passa a
                fornecer essas regras de fora, e outro país poderá fornecer as dele.
POR QUÊ:        1. hoje, para aceitar o documento de outro país, seria preciso mexer no coração das tabelas;
                2. um formato desconhecido passa sem conferência nenhuma, e ninguém é avisado;
                3. a mensagem do CNPJ diz "14 dígitos numéricos", mas o sistema já aceita CNPJ com letras.
VALE PARA:      campos de texto com formato (CPF, CNPJ, telefone). Tabelas que já existem continuam iguais.
COMO FICA:      antes:  motor de tabelas [e-mail, link, CPF, CNPJ, telefone]
                depois: motor de tabelas [e-mail, link] ◄── Brasil [CPF, CNPJ, telefone]
CUSTO E RISCO:  1 PR, 1 revisão. O risco é um campo de CPF que hoje grava passar a recusar: testado com as
                tabelas prontas do sistema.
VOCÊ DECIDIU:   telefone vai junto com CPF e CNPJ? → sim.
```

## Contexto

Nó [`PAIS-NA-BORDA`](../plano/nos/PAIS-NA-BORDA.md). Fecha `L-20261115-013846-5722`. O motor continua sem conhecer módulo Prisma (regra `B1`).

## 1. Fatos medidos

1. O formato é um conjunto fechado em dois lugares: `DynamicTable.model.ts:29` e `DynamicTable.dto.ts:34` (V).
2. `SchemaValidator.ts:82-115` decide por `switch` **sem `default`**: formato que não está na lista não valida nada (V). O mesmo
   arquivo já recusa **tipo** de campo desconhecido (linha 171): a F4 estende essa regra ao formato.
3. `DynamicTableService` já recebe o validador pelo construtor (linha 101) e chama `buildZodSchema` ao criar (159) e ao alterar (270) a
   definição (V). Basta o validador lançar para a definição inválida virar 400; **`DynamicTableService.ts` não é editado** (regra STOP).
4. Há uma segunda instância solta em `services/proposalDataCheck.ts:5`, usada pelo chat e pelos funcionários de IA via
   `public/proposalData.ts` (V). Sem o registro, ela passaria a recusar toda proposta com CPF.
5. `isValidPhone` conta 10 ou 11 dígitos: é a regra do Brasil (V). `isValidCpfOrCnpj` não tem uso em produção (L).
6. A mensagem do CNPJ diz "14 dígitos numéricos", e `isValidCnpj` aceita letras (IN RFB 2.229/2024, citada em `ValidationUtils.ts`) (V).
7. O contrato gerado do front (`DynamicTable.dto.gen.ts:21`) é uma união de textos; passa a `string`. Quem compara no front:
   `InputField.tsx` e `DynamicForm.tsx` (L).

## 2. Checklist (PR-F4-1)

1. Porta `dynamicTables/ports/DocumentFormatRegistry.ts` (contrato no §4).
2. `dynamicTables/paises/br/models/documentFormats.ts` declara `cpf`, `cnpj` e `phone` (F-PBF4-1), sobre `lib/cpf` e `lib/cnpj`.
3. O motor fica só com `email`, `url` e `custom`; o resto vem do registro recebido no construtor do `SchemaValidator`.
4. Formato que nem o motor nem o registro conhecem **lança** `ValidationError` com código `UNKNOWN_FIELD_FORMAT`, na definição e na gravação.
5. O DTO troca o conjunto fechado por `string` com `^[a-z][a-z0-9_]{0,31}$` (molde do F-F3-1 a).
6. `lib/factory.ts` compõe o registro e o entrega ao `DynamicTableService` e ao `proposalDataCheck`, que deixa de criar instância própria.
7. Mensagens de CPF e telefone iguais às de hoje; a do CNPJ passa a "CNPJ inválido. Deve conter 14 posições: 12 letras ou números e 2 dígitos".
8. `isValidCpf`, `isValidCnpj` e `isValidPhone` saem de `domain/ValidationUtils.ts`; `isValidCpfOrCnpj` é apagada.
9. Contrato do front regenerado; `tsc` do `my-app` verde.

## Critérios de aceite (DoR)

1. **Dado** uma tabela criada antes da mudança com campo `format: 'cpf'`, **quando** grava CPF com dígito errado, **então** 400 com a mesma mensagem de hoje; e com CPF válido grava — *Verificação:* integration
2. **Dado** uma definição de tabela com `format: 'rut'`, sem ninguém registrado para ele, **quando** o usuário tenta criar a tabela, **então** 400 `UNKNOWN_FIELD_FORMAT` com o nome do campo e nada é gravado — *Verificação:* integration
3. **Dado** um registro de teste que declara `rut`, **quando** o `SchemaValidator` valida um valor, **então** usa a regra e a mensagem do registro sem editar o motor — *Verificação:* unit
4. **Dado** uma proposta do chat com CNPJ válido com letras, **quando** `proposalDataCheck` confere, **então** aceita; com dígito errado, recusa — *Verificação:* unit
5. **Dado** todos os presets do sistema, **quando** cada definição passa por `buildZodSchema` com o registro da factory, **então** nenhuma lança — *Verificação:* unit (varredura dos presets)
- [ ] `git grep -nE "cpf|cnpj" -- server/src/features/dynamicTables/{services,models,dtos,ports} ':!*__tests__*' ':!*CreateDashboard.dto.ts'` volta
  vazio; o DTO excluído está fora de escopo (`L-20261223-200603-8e34`) — *Verificação:* unit (guarda no teste do validador, com a mesma exclusão)
- [ ] Campo com `format` ausente segue sem validação de formato — *Verificação:* unit
- [ ] **Não funcional:** dois ids iguais no registro derrubam a subida do servidor, com 0 formatos sobrescritos em silêncio — *Verificação:* unit

## Fora de escopo

- Presets com campo brasileiro (`UnitsModule:20`, `EmployeesModule`, `TextPresets:49,57`) e `CreateDashboard.dto.ts:15` (`cnpj` até 18): o
  preset é conteúdo, não motor; o ADR não os lista na F4. Vão à caixa (§9).
- Máscara e rótulo no front (`InputField`, `DynamicForm`): o país do front é incremento próprio.
- Mover `lib/cpf` e `lib/cnpj` (F8).

## 4. Contratos (esboço)

```ts
// dynamicTables/ports/DocumentFormatRegistry.ts
export interface DocumentFormat { id: string; isValid(value: string): boolean; message: string }
export interface DocumentFormatRegistry { get(id: string): DocumentFormat | undefined }
export function createDocumentFormatRegistry(formats: readonly DocumentFormat[]): DocumentFormatRegistry; // lança em id repetido ou reservado
// SchemaValidator
constructor(formats: DocumentFormatRegistry = createDocumentFormatRegistry([]))
```

| Borda | Resposta |
|---|---|
| Dado antigo | ids iguais (`cpf`, `cnpj`, `phone`); nenhuma definição gravada muda. Valor já gravado só é conferido quando a linha é regravada, como hoje |
| Repetição | criar a mesma tabela duas vezes: comportamento de hoje |
| Concorrência | o registro é montado na subida e não muda depois |
| Uso errado | id desconhecido → 400 `UNKNOWN_FIELD_FORMAT`; id fora do padrão → 400 do DTO; valor vazio continua aceito (`required` decide) |
| Quem pode | mesma policy da tabela |
| Contagem e limite | id até 32 caracteres; recusa |
| Efeito ao lado | a IA que monta tabela recebe o 400 com o nome do campo e pode corrigir |
| Formato gravado | `schema.fields[].format` continua texto simples |

## 5. Fases

Um PR só (itens 1–9): separar a porta do motor deixaria, no meio do caminho, um validador que não conhece CPF. A revisão prova o critério 5
(nenhum preset quebra) e o critério 2 (falha fechada). Fecha com handoff no merge.

## 6. Escolhas tomadas (rotina)

- A conferência fica no `SchemaValidator`, e não no controller: ele já é chamado nas duas rotas de definição e na gravação (fato 3).
- O valor padrão do construtor é o registro vazio, não o brasileiro: teste que esquece o registro falha alto, em vez de esconder a dependência.
- Texto novo da mensagem do CNPJ (item 7): corrige frase que contradiz a regra do próprio código (fato 6).
- Fork de produto: nenhum, por isso a `consulta-odoo` não se aplica.

## 7. Fork — RATIFICADO em 23/12/2026 (em (a))

Dono, chat, 23/12/2026: *"Ratificar os 14"*, em resposta à lista dos 14 forks com a recomendação de cada um. Vale o caminho **(a)**;
o (b) fica como registro.

- **F-PBF4-1 — telefone.** (a) `phone` entra no registro junto com CPF e CNPJ; (b) só CPF e CNPJ, e o motor continua com telefone de 10 ou
  11 dígitos. O ADR cita só `cpf`/`cnpj`. **Recomendo (a):** a regra dos 10 ou 11 dígitos é do Brasil, o id continua o mesmo, e
  deixar para depois custaria um segundo PR no mesmo arquivo.

## 8. Pendente de validação externa e insumos ausentes

Nada legal novo: o CNPJ com letras já está em `lib/cnpj.ts` com a norma citada. `DynamicTableService` é criado em 39 pontos, quase
todos de teste (V). Insumo ausente: quais deles usam CPF ou CNPJ; esses passam a precisar do registro (o `tsc` não acusa, o teste sim).

## 9. Achados fora de escopo

- `L-20261223-200603-8e34`: presets e `CreateDashboard.dto` com campo brasileiro no centro.

## 10. Dependências de merge

- nenhuma dura · a F4 pode entrar antes ou depois da F2 · `lib/cpf` e `lib/cnpj` ainda estão em `lib/` nas duas ordens.
- F8 (PR-F8-5, `cpf`/`cnpj`) · **depois** da F4 · antes dela, `domain/ValidationUtils.ts` do motor importaria a borda e a `P1` reprovaria.

## 11. Ficha

| Campo | PR-F4-1 |
|---|---|
| Branch | `dev/pnb-f4-1-document-formats` |
| Destino | main |
| Sobreposição | conferir na abertura (`lib/factory.ts` é disputado) |
| Dependências | nenhuma |
| Tamanho | ~14 arquivos, 450 linhas |
| Aprovação | revisor (toca `lib/factory.ts`; a pasta nova sozinha daria verde) |
| Depois de pronto | mensagem do CNPJ corrigida; formato desconhecido passa a ser recusado |
| Se der errado | `git revert`; nenhum dado gravado muda de forma |

## 12. Write-set

`server/src/features/dynamicTables/{ports,paises/br,models,dtos,services,domain,public}/**` (menos `DynamicTableService.ts`) ·
`my-app/types/contracts/dynamicTables/**`. **Choke points (PAR-001):** `server/src/lib/factory.ts`,
`server/src/features/dynamicTables/dtos/__tests__/__dto-shapes__.json`.

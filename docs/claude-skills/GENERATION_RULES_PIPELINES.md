# Regras de geração: pipelines (chat, documentos, entrevista)

> Regras de gate que as skills `*-generator` cobravam até serem arquivadas em 29/11/2026 (`.claude/skills-archive/`) e que
> não tinham outra casa ativa. O texto de cada regra é a linha-resumo literal do `governance.md` da skill, com o ID
> original; "caso `<id>`" cita o eval da skill, em `.claude/skills-archive/<skill>/evals/`.
> Paths e nomes por camada: `GENERATION_CONTRACTS.md`. **Em conflito, prevalece `.claude/skills/_ARCHITECTURE-CONTRACT.md`.**
> O que não veio, e por quê: `.claude/skills-archive/README.md`.

## Chat (agente e RAG)

Origem: `.claude/skills-archive/chat-domain-generator/governance.md`.

- `CHAT-002` — ação de LEITURA retorna `{ status: 'OK', result }` direto; nunca `ACTION_PROPOSAL`.
- `CHAT-003` — toda tool tem entry em `getTools()` (snake_case) **e** case em `handleToolCall()`.
- `CHAT-006` — não confundir modos: RAG só quando `documentIds.length > 0`; AGENT é o default.
- `CHAT-007` — loop de tool calls limitado a 5 (`while (iterations < 5)`); não aumentar.
- `CHAT-008` — nova dep de service injetada via factory no construtor do `LuminarisAgentService`; nunca `new Service()` dentro do agente.
- `CHAT-009` — ação que toca módulo Prisma first-class (contábil/folha/fiscal) vai pela API própria do módulo; nunca `prisma.*`/`PostingService` cravado no handler (§2.1-B).
- `CHAT-010` — DOMAIN-BOUNDARY: serviços de chat são camada de servidor pura — sem React/JSX/hooks (apresentação) e sem `Request`/`Response`/`res.json` (transporte); pedido puramente visual não é esta skill.

## Document Processing

Origem: `.claude/skills-archive/document-processing-generator/governance.md`.

- `DOCPROC-001` — extractor devolve `{ text: string }` (assinatura `extract<Type>(buffer): Promise<{ text: string }>`), erros via throw tipado.
- `DOCPROC-003` — status flow em todos os branches (`PENDING→PROCESSING→COMPLETED|ERROR`), sem documento preso em `PROCESSING`; `processingDate`/`processingError` atualizados.
- `DOCPROC-006` — pipeline é camada de serviço pura: async, sem React/JSX, sem Express/HTTP no extractor/pipeline/service; buffer fora do banco.

### Isolamento por tenant na busca (reescrita de 01/12/2026)

> Não é texto da skill. A `DOCPROC-004` e a `CHAT-005` cobravam o isolamento citando o Qdrant e `vectorRepository.search`,
> que saíram no BE-INCR-RAG-DOCUMENTOS. As duas regras abaixo dizem a mesma exigência contra o código atual
> (`DocumentSearchService.ts`, `ChunkVectorRepository.ts`); o texto original segue no `governance.md` arquivado.

- `DOCPROC-004` (reescrita) — toda busca nos documentos passa por `DocumentSearchService.search(user, query, { documentIds?, limit })`;
  nenhum outro service, controller ou tool chama `IChunkVectorRepository.search`. A posse vem antes do embedding: `documentId`
  que não existe ou não é do usuário → `NotFoundError` (não revela existência). A `vec0` filtra por `user_id` e o resultado é
  conferido de novo contra o dono do `Chunk`.
- `CHAT-005` (reescrita) — o chat em modo RAG e a ferramenta `search_documents` do agente passam ao `documentSearch.search` o
  `user` do request; nunca um `userId` vindo do payload ou de argumento do modelo.

## Interview Setup

Origem: `.claude/skills-archive/interview-setup-generator/governance.md`.

- `INTV-002` — novo estágio entra na enum `InterviewStage`; se usa AI com history, **também** em `ProcessableStage`.
- `INTV-003` — config do estágio em `stageConfig: Record<ProcessableStage, IStageConfig>` (`systemPrompt`/`completionCheckPrompt`/`nextStage`),
  com um **marcador de conclusão** detectável no texto (`SUMMARY:`, `INDUSTRY_CONFIRMED:`); nunca `STAGE_PROMPTS: Record<…,string>` (shape obsoleto).
- `INTV-004` — handler no switch de `processTurn` lê `stageConfig[stage]`, chama `this.stageHandlers.getAiResponseWithHistory(config.systemPrompt, messages)`
  (ordem dos args), detecta o marcador e roteia `nextStage` (loop no próprio estágio vs. avança).
- `INTV-007` — DOMAIN-BOUNDARY: o backend da máquina de estados é camada de servidor pura (zero React/JSX/hooks); a UI do wizard consome via service layer.

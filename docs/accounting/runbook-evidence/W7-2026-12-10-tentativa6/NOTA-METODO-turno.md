# NOTA-METODO: turno com o modelo (etapa A) — tentativa 6

**Desfecho do agente:** BLOQUEADO (defeito de produto, não de setup). Desfecho oficial do runbook: dono.

## O que aconteceu
- Login com `w7-u1-rb`: 200.
- Abertura "AI Interview": `POST /dashboard/ai/ChatInterview` 200; saudação veio do modelo.
- Resposta R1 enviada: 200, mas o texto é o fallback de erro ("Desculpe, estou com problemas para processar sua solicitação no momento. Vamos tentar novamente.").

## Causa (verificada no log e no código)
- Log da API (`w7-back-4150.log`, Temp): `404 The model gpt-3.5-turbo has been deprecated`, tipo `invalid_request_error`, origem `InterviewService.processTurn` → `StageHandlers.getAiResponseWithHistory` → `OpenAIService.getChatCompletionWithHistory`.
- Código: `server/src/lib/openai/OpenAIService.ts` linha 27, `CHAT: 'gpt-3.5-turbo'`. O modelo está fixo no código, não vem de configuração.
- A chave não foi a causa do erro: a OpenAI respondeu sobre o modelo, não sobre autenticação (inferido; não testei a chave isoladamente).

## Desvios de método desta tentativa
- Porta do front 3150 e API 4150, no lugar de 3000/3001 do runbook (ambiente isolado).
- Identificador de login `w7-u1-rb` (o runbook cita `w7-u1`).
- Texto do botão da entrevista: `AI Interview` (o runbook cita `Entrevista com IA`). A tela mostra o rótulo em português depois de abrir a entrevista (mistura de idiomas na UI).

## Não executado
- Etapa B (passos 1 a 3). Bloqueada até a resposta da IA ser contextual.
- Passo 4 (duas abas): BLOQUEADO pelo método (o runner tem uma única página).

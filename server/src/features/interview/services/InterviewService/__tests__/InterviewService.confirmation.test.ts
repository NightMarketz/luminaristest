/**
 * BE-INCR-W3-SUMMARY-CONFIRM — itens 1–7 de `docs/accounting/WIZARD-W3-CONFIRMACAO-RESUMO-brief.md`.
 * A confirmação do resumo sai de classificação estruturada ou do botão, nunca de texto livre comparado a 'true'.
 * `OpenAIService` falso: nenhuma chamada real.
 */
import type { Request, Response } from 'express';
import { InterviewService } from '../InterviewService';
import { postChatInterview } from '../../../../../controllers/interviewController';
import { PresetMatcher } from '../PresetMatcher';
import type { OpenAIService } from '../../../../../lib/openai/OpenAIService';
import type { CustomizationService } from '../../CustomizationService/CustomizationService';
import type { PresetService } from '../../../../dynamicTables/public/presetService';
import type { IMessage } from '../../../models/InterviewTypes';
import { logger } from '../../../../../lib/logger';

const chat = jest.fn();
const classify = jest.fn();
const openai = { getChatCompletionWithHistory: chat, classifyIntoEnum: classify } as unknown as OpenAIService;
const service = () => new InterviewService({} as CustomizationService, {} as PresetService, openai);

jest.mock('../../../../../lib/factory', () => ({
  getFactory: () => ({ getInterviewService: () => mockControllerService() }),
}));
function mockControllerService() {
  return service();
}

const QUESTION = 'Entendi. Então, em resumo, seu negócio é: um salão de beleza. Isso está correto?';
const history = (answer: string): IMessage[] => [
  { role: 'user', content: 'tenho um salão de beleza' },
  { role: 'assistant', content: QUESTION },
  { role: 'user', content: answer },
];
const NEXT_PRESET = 'Este é o fallback do casamento';

beforeEach(() => {
  jest.clearAllMocks();
  chat.mockReset();
  classify.mockReset();
  chat.mockResolvedValue('Obrigado');
  // MATCHING_PRESET sem suíte casada: basta para provar que o estágio avançou.
  jest.spyOn(PresetMatcher.prototype, 'findMatchingPreset').mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

const confirm = (answer: string, button?: 'confirm' | 'correct') =>
  service().processTurn('CONFIRMING_BUSINESS', history(answer), 'u1', undefined, undefined, undefined, undefined, 'pt', button);

describe('item 1 — classificação estruturada do texto', () => {
  it("'confirmed' avança para o casamento do preset, sem comparar texto livre a 'true'", async () => {
    classify.mockResolvedValue('confirmed');

    const result = await confirm('isso mesmo');

    expect(PresetMatcher.prototype.findMatchingPreset).toHaveBeenCalledTimes(1);
    expect(result.nextStage).toBe('IDENTIFYING_ENTITIES');
    expect(classify).toHaveBeenCalledWith(expect.any(String), expect.any(String), ['confirmed', 'rejected', 'unclear']);
    // A entrada leva o resumo como contexto e a última resposta do usuário.
    expect(classify.mock.calls[0][0]).toContain('um salão de beleza');
    expect(classify.mock.calls[0][0]).toContain('isso mesmo');
    // Só o reconhecimento; a segunda chamada de texto livre não existe mais.
    expect(chat).toHaveBeenCalledTimes(1);
  });
});

describe('item 2 — resposta que não decide repete a pergunta', () => {
  it.each([['unclear'], [null]])('classificador %s → não avança', async (answer) => {
    classify.mockResolvedValue(answer);

    const result = await confirm('talvez');

    expect(result).toEqual({
      response: QUESTION,
      nextStage: 'CONFIRMING_BUSINESS',
      choicePrompt: { kind: 'business_summary', reason: 'unclear' },
    });
    expect(PresetMatcher.prototype.findMatchingPreset).not.toHaveBeenCalled();
  });

  it('sem mensagem do usuário → unclear, sem chamar o classificador', async () => {
    const result = await service().processTurn('CONFIRMING_BUSINESS', [], 'u1');

    expect(result.nextStage).toBe('CONFIRMING_BUSINESS');
    expect(result.choicePrompt).toEqual({ kind: 'business_summary', reason: 'unclear' });
    expect(classify).not.toHaveBeenCalled();
  });
});

describe('item 3 — negar refaz o resumo', () => {
  it("'rejected' volta à descoberta e devolve a confirmação do resumo novo", async () => {
    classify.mockResolvedValue('rejected');
    chat.mockResolvedValueOnce('Obrigado').mockResolvedValueOnce('SUMMARY: Uma barbearia.');

    const result = await confirm('não, é uma barbearia');

    expect(result.nextStage).toBe('CONFIRMING_BUSINESS');
    expect(result.response).toContain('Uma barbearia');
    expect(result.choicePrompt).toEqual({ kind: 'business_summary', reason: 'initial' });
  });

  it("'rejected' e a IA ainda pergunta → fica na descoberta", async () => {
    classify.mockResolvedValue('rejected');
    chat.mockResolvedValueOnce('Obrigado').mockResolvedValueOnce('O que vocês vendem?');

    const result = await confirm('não');

    expect(result).toEqual({ response: 'O que vocês vendem?', nextStage: 'DISCOVERING_BUSINESS' });
  });
});

describe('item 4 — o botão decide sem IA', () => {
  it("'confirm' vence um texto que nega; 0 chamadas ao classificador e ao reconhecimento", async () => {
    const result = await confirm('não', 'confirm');

    expect(result.nextStage).toBe('IDENTIFYING_ENTITIES');
    expect(PresetMatcher.prototype.findMatchingPreset).toHaveBeenCalledTimes(1);
    expect(classify).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled();
  });

  it("'correct' pergunta o que está diferente, sem chamar a IA", async () => {
    const result = await confirm('sim', 'correct');

    expect(result).toEqual({ response: 'O que está diferente no seu negócio?', nextStage: 'DISCOVERING_BUSINESS' });
    expect(classify).not.toHaveBeenCalled();
    expect(chat).not.toHaveBeenCalled();
  });

  it('o controller repassa summaryChoice ao serviço', async () => {
    const json = jest.fn();
    const res = { status: jest.fn().mockReturnValue({ json }) } as unknown as Response;
    const req = {
      headers: { 'x-user-id': 'u1', 'x-user-username': 'u1', 'x-user-role': 'USER' },
      body: { stage: 'CONFIRMING_BUSINESS', messages: [{ sender: 'user', text: 'x' }], summaryChoice: 'correct' },
    } as unknown as Request;

    await postChatInterview(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ nextStage: 'DISCOVERING_BUSINESS' }));
    expect(classify).not.toHaveBeenCalled();
  });
});

describe('item 5 — toda pergunta de confirmação traz os botões', () => {
  it("reason 'initial' no turno que resume", async () => {
    chat.mockResolvedValue('SUMMARY: Um salão de beleza.');

    const result = await service().processTurn('DISCOVERING_BUSINESS', [{ role: 'user', content: 'salão' }], 'u1');

    expect(result.nextStage).toBe('CONFIRMING_BUSINESS');
    expect(result.choicePrompt).toEqual({ kind: 'business_summary', reason: 'initial' });
  });

  it("reason 'error' quando a IA do reconhecimento não responde", async () => {
    chat.mockResolvedValue(null);

    const result = await confirm('sim');

    expect(result.nextStage).toBe('CONFIRMING_BUSINESS');
    expect(result.choicePrompt).toEqual({ kind: 'business_summary', reason: 'error' });
  });
});

describe('item 6 — falha do classificador (F-W3-C2 a)', () => {
  it('não avança, não encerra a entrevista e repete a pergunta', async () => {
    classify.mockRejectedValue(new Error('API fora'));

    const result = await confirm('sim');

    expect(result).toEqual({
      response: QUESTION,
      nextStage: 'CONFIRMING_BUSINESS',
      choicePrompt: { kind: 'business_summary', reason: 'error' },
    });
    expect(PresetMatcher.prototype.findMatchingPreset).not.toHaveBeenCalled();
  });
});

describe('item 2 / critério 6 — a queda da IA no reconhecimento não troca o resumo pela desculpa', () => {
  const askedAgain = { response: QUESTION, nextStage: 'CONFIRMING_BUSINESS', choicePrompt: { kind: 'business_summary', reason: 'error' } };

  it('duas quedas seguidas repetem a pergunta, e o turno seguinte classifica contra o resumo', async () => {
    const messages = history('sim');
    chat.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    classify.mockResolvedValue('unclear');
    const turn = () => service().processTurn('CONFIRMING_BUSINESS', [...messages], 'u1');

    for (let fall = 0; fall < 2; fall++) {
      const result = await turn();
      expect(result).toEqual(askedAgain);
      // Como a tela faz: a resposta vira a última fala da IA.
      messages.push({ role: 'assistant', content: result.response }, { role: 'user', content: 'sim' });
    }
    const after = await turn();

    expect(classify).toHaveBeenCalledTimes(1);
    expect(classify.mock.calls[0][0]).toContain(`Resumo apresentado: ${QUESTION}`);
    expect(after.response).toBe(QUESTION);
  });
});

describe('item 4 — o botão só vale em CONFIRMING_BUSINESS', () => {
  it.each([['confirm' as const], ['correct' as const]])("'%s' em outra etapa é ignorado", async (button) => {
    chat.mockResolvedValue('O que vocês vendem?');

    const result = await service().processTurn(
      'DISCOVERING_BUSINESS', history('sim'), 'u1', undefined, undefined, undefined, undefined, 'pt', button,
    );

    expect(result).toEqual({ response: 'O que vocês vendem?', nextStage: 'DISCOVERING_BUSINESS' });
    expect(PresetMatcher.prototype.findMatchingPreset).not.toHaveBeenCalled();
  });
});

describe('OBS-R2 — log da falha do classificador', () => {
  it('mensagem literal, com o erro no contexto', async () => {
    const log = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    const error = new Error('API fora');
    classify.mockRejectedValue(error);

    await confirm('sim');

    expect(log).toHaveBeenCalledWith('[InterviewService] Classificação da entrevista falhou', { error });
  });
});

describe('item 7 — entidades identificadas, sem texto livre como gate', () => {
  const entities = () =>
    service().processTurn('IDENTIFYING_ENTITIES', [{ role: 'user', content: 'clientes e agendamentos' }], 'u1');

  beforeEach(() => chat.mockResolvedValue('Liste o que você precisa controlar.'));

  it("'enough' conclui", async () => {
    classify.mockResolvedValue('enough');

    const result = await entities();

    expect(result.nextStage).toBe('COMPLETED');
    expect(classify).toHaveBeenCalledWith(expect.stringContaining('clientes e agendamentos'), expect.any(String), ['enough', 'not_enough']);
  });

  it.each([['not_enough'], [null]])('%s → continua perguntando, sem botões', async (answer) => {
    classify.mockResolvedValue(answer);

    const result = await entities();

    expect(result).toEqual({ response: 'Liste o que você precisa controlar.', nextStage: 'IDENTIFYING_ENTITIES' });
  });

  it('falha do classificador → continua perguntando', async () => {
    classify.mockRejectedValue(new Error('API fora'));

    const result = await entities();

    expect(result.nextStage).toBe('IDENTIFYING_ENTITIES');
  });
});

describe('o resumo é a fala que começa como a confirmação, não a última da IA', () => {
  const ERRO = "Sorry, I'm having trouble processing your request right now. Let's try again.";
  const QUESTION_EN = 'Got it. So, in short, your business is: a beauty salon. Is that correct?';
  const comErro = (summary: string): IMessage[] => [
    { role: 'user', content: 'tenho um salão de beleza' },
    { role: 'assistant', content: summary },
    { role: 'user', content: 'hmm' },
    { role: 'assistant', content: ERRO },
    { role: 'user', content: 'isso' },
  ];
  const turn = (summary: string) => service().processTurn('CONFIRMING_BUSINESS', comErro(summary), 'u1');

  it.each([['pt', QUESTION], ['en', QUESTION_EN]])('repetir a pergunta devolve o resumo (%s)', async (_locale, summary) => {
    classify.mockResolvedValue('unclear');

    expect((await turn(summary)).response).toBe(summary);
  });

  it.each([['pt', QUESTION], ['en', QUESTION_EN]])('o classificador recebe o resumo (%s)', async (_locale, summary) => {
    classify.mockResolvedValue('unclear');

    await turn(summary);

    expect(classify.mock.calls[0][0]).toBe(`Resumo apresentado: ${summary}\nResposta do usuário: isso`);
  });

  it('com dois resumos vale o último, e fala do usuário com o mesmo começo não conta', async () => {
    classify.mockResolvedValue('unclear');
    const corrigido = QUESTION.replace('um salão de beleza', 'uma barbearia');
    const messages: IMessage[] = [
      { role: 'assistant', content: QUESTION },
      { role: 'user', content: 'na verdade é uma barbearia' },
      { role: 'assistant', content: corrigido },
      { role: 'assistant', content: ERRO },
      { role: 'user', content: QUESTION.replace('um salão de beleza', 'outra coisa') },
    ];

    const result = await service().processTurn('CONFIRMING_BUSINESS', messages, 'u1');

    expect(result.response).toBe(corrigido);
    expect(classify.mock.calls[0][0]).toContain(`Resumo apresentado: ${corrigido}\n`);
  });
});

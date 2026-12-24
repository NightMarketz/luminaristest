/**
 * BE-INCR-W3-CHOICE — itens 1–3 de `docs/accounting/WIZARD-W3-ESCOLHA-CRIACAO-brief.md`.
 * `choice` (botão) decide sem ler o texto; todo turno que volta a AWAITING_CREATION_TYPE_CONFIRMATION
 * traz `choicePrompt.reason` para o front escolher botões/modal.
 */
import type { Request, Response } from 'express';
import { StageHandlers } from '../StageHandlers';
import { InterviewService } from '../InterviewService';
import { PresetMatcher } from '../PresetMatcher';
import { ModuleSuggester } from '../ModuleSuggester';
import { presetKnowledgeBase } from '../../../../dynamicTables/domain/presets/ai/PresetKnowledgeBase';
import { postChatInterview } from '../../../../../controllers/interviewController';
import type { OpenAIService } from '../../../../../lib/openai/OpenAIService';
import type { CustomizationService } from '../../CustomizationService/CustomizationService';
import type { IMessage } from '../../../models/InterviewTypes';
import { presetService } from '../../../../dynamicTables/public/presetService';

// O singleton constrói OpenAIService, que exige a chave; o CI injeta esta mesma (ci.yml), o shell local não.
process.env.OPENAI_API_KEY ??= 'ci-dummy-openai-key';

// W4: o controller resolve o serviço pelo factory; aqui o factory devolve um InterviewService sem sessão real.
jest.mock('../../../../../lib/factory', () => {
  const { InterviewService: Svc } = jest.requireActual('../InterviewService');
  const svc = new Svc({}, {});
  return { getFactory: () => ({ getInterviewService: () => svc }) };
});

// Contrato §5 (testes): beforeEach(() => jest.clearAllMocks()) sempre.
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

const handlersWith = (overrides: Partial<Record<keyof CustomizationService, jest.Mock>> = {}) =>
  new StageHandlers({} as OpenAIService, {
      createCustomizationSession: jest.fn().mockResolvedValue({ id: 'sess-1', state: { tables: [] } }),
    generateTablesPresentation: jest.fn().mockResolvedValue('tabelas'),
    ...overrides,
  } as unknown as CustomizationService);

const said = (content: string): IMessage[] => [{ role: 'user', content }];

describe('item 2 — choice decide sem ler o texto', () => {
  it("choice 'create' vence um texto que pede customizar", async () => {
    const result = await handlersWith().handleCreationTypeConfirmation(said('quero customizar'), 'beautySalon', 'u1', 'create');

    expect(result.nextStage).toBe('COMPLETED');
    expect(result.choicePrompt).toBeUndefined();
  });

  it("choice 'customize' abre a customização mesmo sem mensagem do usuário", async () => {
    const createCustomizationSession = jest.fn().mockResolvedValue({ id: 'sess-1', state: { tables: [] } });
    const result = await handlersWith({ createCustomizationSession }).handleCreationTypeConfirmation([], 'beautySalon', 'u1', 'customize');

    expect(result.nextStage).toBe('CUSTOMIZATION_IN_PROGRESS');
    expect(result.sessionId).toBe('sess-1');
    // W4 item 6: a sessão nasce do usuário autenticado — o id é o da linha, não vem do cliente.
    // W1 (F-W1-6 a): o 3º argumento são os módulos do turno (ausentes aqui).
    expect(createCustomizationSession).toHaveBeenCalledWith('beautySalon', 'u1', undefined, 'pt');
  });
});

describe('item 3 — choicePrompt.reason em todo turno que pede a escolha de novo', () => {
  it.each([
    ['hmm, não sei', 'unclear'],
    ['não quero customizar', 'declined_customize'],
  ])('texto "%s" → reason %s', async (content, reason) => {
    const result = await handlersWith().handleCreationTypeConfirmation(said(content), 'beautySalon', 'u1');

    expect(result.nextStage).toBe('AWAITING_CREATION_TYPE_CONFIRMATION');
    expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason });
  });

  it('sem mensagem do usuário e sem choice → reason unclear', async () => {
    const result = await handlersWith().handleCreationTypeConfirmation([], 'beautySalon', 'u1');

    expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason: 'unclear' });
  });

  it.each([
    ['sessão nula', { createCustomizationSession: jest.fn().mockResolvedValue(null) }],
    ['exceção', { generateTablesPresentation: jest.fn().mockRejectedValue(new Error('boom')) }],
  ])('erro ao customizar (%s) → reason error', async (_caso, overrides) => {
    const result = await handlersWith(overrides).handleCreationTypeConfirmation([], 'beautySalon', 'u1', 'customize');

    expect(result.nextStage).toBe('AWAITING_CREATION_TYPE_CONFIRMATION');
    expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason: 'error' });
  });

  it('MATCHING_PRESET com preset encontrado → reason initial', async () => {
    jest.spyOn(PresetMatcher.prototype, 'findMatchingPreset').mockResolvedValue(presetKnowledgeBase[0]);
    jest.spyOn(StageHandlers.prototype, 'getAiResponseWithHistory').mockResolvedValue('Encontrei um sistema.');
    // W5 item 12: a sugestão de módulos chamaria a IA; aqui só interessa o choicePrompt.
    jest.spyOn(ModuleSuggester.prototype, 'suggest').mockResolvedValue([]);

    const result = await new InterviewService({} as CustomizationService, presetService, {} as OpenAIService).processTurn('MATCHING_PRESET', said('tenho um salão'), 'u1');

    expect(result.nextStage).toBe('AWAITING_CREATION_TYPE_CONFIRMATION');
    expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason: 'initial' });
  });
});

describe('item 1 — contrato do corpo em POST /api/dashboard/ai/ChatInterview', () => {
  const call = async (body: Record<string, unknown>) => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() } as unknown as Response;
    const req = { headers: { 'x-user-id': 'u1', 'x-user-username': 'u1', 'x-user-role': 'USER' }, body } as unknown as Request;
    await postChatInterview(req, res);
    return res;
  };

  it("choice fora do enum → 400, sem processar o turno", async () => {
    const processTurn = jest.spyOn(InterviewService.prototype, 'processTurn');

    const res = await call({ stage: 'AWAITING_CREATION_TYPE_CONFIRMATION', presetKey: 'beautySalon', choice: 'delete' });

    expect(res.status).toHaveBeenCalledWith(400);
    expect(processTurn).not.toHaveBeenCalled();
  });

  it("choice válido chega ao processTurn", async () => {
    const processTurn = jest
      .spyOn(InterviewService.prototype, 'processTurn')
      .mockResolvedValue({ response: 'ok', nextStage: 'COMPLETED' });

    const res = await call({ stage: 'AWAITING_CREATION_TYPE_CONFIRMATION', presetKey: 'beautySalon', choice: 'create' });

    expect(res.status).toHaveBeenCalledWith(200);
    expect(processTurn).toHaveBeenCalledWith('AWAITING_CREATION_TYPE_CONFIRMATION', [], 'u1', 'beautySalon', undefined, 'create', undefined, undefined, undefined);
  });

  it('W1 (F-W1-6 a): modules do corpo chega ao processTurn', async () => {
    const processTurn = jest
      .spyOn(InterviewService.prototype, 'processTurn')
      .mockResolvedValue({ response: 'ok', nextStage: 'CUSTOMIZATION_IN_PROGRESS' });

    const res = await call({ stage: 'AWAITING_CREATION_TYPE_CONFIRMATION', presetKey: 'beautySalon', choice: 'customize', modules: ['CRM-3'] });

    expect(res.status).toHaveBeenCalledWith(200);
    expect(processTurn).toHaveBeenCalledWith('AWAITING_CREATION_TYPE_CONFIRMATION', [], 'u1', 'beautySalon', undefined, 'customize', ['CRM-3'], undefined, undefined);
  });

  it('W1: módulo fora do registro em modules → 400 sem chamar o processTurn', async () => {
    const processTurn = jest.spyOn(InterviewService.prototype, 'processTurn');
    const res = await call({ stage: 'AWAITING_CREATION_TYPE_CONFIRMATION', presetKey: 'beautySalon', choice: 'customize', modules: ['CRM-9'] });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(processTurn).not.toHaveBeenCalled();
  });

  it('idioma da UI (dono, 06/11): locale do corpo chega ao processTurn', async () => {
    const processTurn = jest
      .spyOn(InterviewService.prototype, 'processTurn')
      .mockResolvedValue({ response: 'ok', nextStage: 'DISCOVERING_BUSINESS' });
    const res = await call({ stage: 'GREETING', locale: 'en' });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(processTurn).toHaveBeenCalledWith('GREETING', [], 'u1', undefined, undefined, undefined, undefined, 'en', undefined);
  });

  it('idioma da UI: locale fora de pt/en → 400 sem chamar o processTurn', async () => {
    const processTurn = jest.spyOn(InterviewService.prototype, 'processTurn');
    const res = await call({ stage: 'GREETING', locale: 'fr' });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(processTurn).not.toHaveBeenCalled();
  });
});

describe('idioma da UI (dono, chat, 2026-11-06: "Seguir o idioma da UI")', () => {
  it('GREETING em inglês com locale en; sem locale segue em português', async () => {
    const svc = new InterviewService({} as CustomizationService, presetService, {} as OpenAIService);
    expect((await svc.processTurn('GREETING', [], 'u1', undefined, undefined, undefined, undefined, 'en')).response).toMatch(/^Hi! To get started/);
    expect((await svc.processTurn('GREETING', [], 'u1')).response).toMatch(/^Olá! Para começarmos/);
  });

  it('resumo do DISCOVERING_BUSINESS no idioma da UI e sem ponto duplicado', async () => {
    jest.spyOn(StageHandlers.prototype, 'getAiResponseWithHistory').mockResolvedValue('SUMMARY: A beauty salon that uses spreadsheets.');
    const svc = new InterviewService({} as CustomizationService, presetService, {} as OpenAIService);
    const en = await svc.processTurn('DISCOVERING_BUSINESS', said('salon'), 'u1', undefined, undefined, undefined, undefined, 'en');
    expect(en.response).toBe('Got it. So, in short, your business is: A beauty salon that uses spreadsheets. Is that correct?');
    const pt = await svc.processTurn('DISCOVERING_BUSINESS', said('salão'), 'u1');
    expect(pt.response).toBe('Entendi. Então, em resumo, seu negócio é: A beauty salon that uses spreadsheets. Isso está correto?');
  });

  it('ambíguo em inglês → texto fixo em inglês, mesmo reason unclear', async () => {
    const result = await handlersWith().handleCreationTypeConfirmation(said('hmm'), 'beautySalon', 'u1', undefined, undefined, 'en');
    expect(result.response).toBe("I didn't get your choice. Would you rather **create the system now** or **customize** it first?");
    expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason: 'unclear' });
  });

  it.each([
    ["I don't want to customize", 'declined_customize'],
    ['create it now', undefined],
  ])('texto livre em inglês "%s" → reason %s', async (content, reason) => {
    const result = await handlersWith().handleCreationTypeConfirmation(said(content), 'beautySalon', 'u1', undefined, undefined, 'en');
    if (reason) expect(result.choicePrompt).toEqual({ kind: 'creation_type', reason });
    else expect(result.nextStage).toBe('COMPLETED');
  });

  it('o prompt do MATCHING_PRESET pede a resposta em inglês e cita os módulos pelo nome em inglês', async () => {
    jest.spyOn(PresetMatcher.prototype, 'findMatchingPreset').mockResolvedValue(presetKnowledgeBase[0]);
    const ai = jest.spyOn(StageHandlers.prototype, 'getAiResponseWithHistory').mockResolvedValue('Found it.');
    jest.spyOn(ModuleSuggester.prototype, 'suggest').mockResolvedValue([
      { key: 'CRM-3', name: { pt: 'Oportunidades', en: 'Opportunities' }, dependsOn: [], locked: false, suggested: true },
    ]);
    await new InterviewService({} as CustomizationService, presetService, {} as OpenAIService)
      .processTurn('MATCHING_PRESET', said('I run a salon'), 'u1', undefined, undefined, undefined, undefined, 'en');
    const prompt = ai.mock.calls[0][0];
    expect(prompt).toContain('Responda SEMPRE em inglês');
    expect(prompt).toContain('Opportunities');
    expect(prompt).not.toContain('Oportunidades');
  });
});

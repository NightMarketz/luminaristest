/** J23: os services da entrevista usam o PresetService recebido por construtor, não o singleton do módulo. */
import { CustomizationService } from '../CustomizationService';
import { StateManager } from '../StateManager';
import { FakeInterviewSessionRepository } from './fakeInterviewSessionRepository';
import type { OpenAIService } from '../../../../../lib/openai/OpenAIService';
import type { PresetService } from '../../../../dynamicTables/public/presetService';

jest.mock('../../../../../lib/openai/OpenAIService', () => ({ OpenAIService: { getInstance: () => ({}) } }));

it('CustomizationService resolve a suíte pela instância injetada', async () => {
  const getPresetByKey = jest.fn().mockReturnValue(null);
  const presets = { getPresetByKey } as unknown as PresetService;
  const sm = new StateManager(new FakeInterviewSessionRepository(), presets);
  const svc = new CustomizationService(sm, presets, {} as OpenAIService);

  await svc.createCustomizationSession('beautySalon', 'u1');

  expect(getPresetByKey).toHaveBeenCalledWith('beautySalon');
});

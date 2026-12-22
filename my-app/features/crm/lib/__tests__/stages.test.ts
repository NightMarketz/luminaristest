import { describe, expect, it } from 'vitest';
import { stageAtOffset } from '../stages';

const stage = (id: string, order: number, pipelineId = 'p1') => ({ id, data: { order, pipelineId } });
const stages = [stage('b', 2), stage('x', 2, 'p2'), stage('a', 1), stage('c', 3)];

describe('stageAtOffset', () => {
  it('segue a ordem só dentro do pipeline, sem alterar a lista recebida', () => {
    expect(stageAtOffset(stages, 'p1', 'a', 1)?.id).toBe('b');
    expect(stageAtOffset(stages, 'p1', 'b', -1)?.id).toBe('a');
    expect(stages.map((s) => s.id)).toEqual(['b', 'x', 'a', 'c']);
  });

  it('devolve undefined nas pontas e para etapa desconhecida', () => {
    expect(stageAtOffset(stages, 'p1', 'c', 1)).toBeUndefined();
    expect(stageAtOffset(stages, 'p1', 'a', -1)).toBeUndefined();
    expect(stageAtOffset(stages, 'p1', undefined, 1)).toBeUndefined();
  });
});

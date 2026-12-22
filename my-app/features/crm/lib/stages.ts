import type { CrmRecord } from '../hooks/useCrmData';

/** Etapa a `offset` posições da atual, na ordem do pipeline; `undefined` se não houver. */
export function stageAtOffset(
  stages: CrmRecord[],
  pipelineId: unknown,
  stageId: unknown,
  offset: number,
): CrmRecord | undefined {
  const ordered = stages
    .filter((s) => String(s.data?.pipelineId ?? '') === String(pipelineId ?? ''))
    .sort((a, b) => Number(a.data?.order ?? 0) - Number(b.data?.order ?? 0));
  const current = ordered.findIndex((s) => s.id === String(stageId ?? ''));
  return current >= 0 ? ordered[current + offset] : undefined;
}

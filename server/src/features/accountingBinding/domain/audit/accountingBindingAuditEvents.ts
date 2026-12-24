import type { AuditEventCatalog } from '../../../platform/public/audit.types';

/** Eventos da trilha emitidos pela ligação do vertical com a contabilidade. */
export const ACCOUNTING_BINDING_AUDIT_EVENTS: AuditEventCatalog = {
  // BE-INCR-BINDING-PRESS (item 15 do BRIEF) — A Prensa: compilação/ativação/reprovação de
  // binding vertical→contabilidade. Emitido por `BindingCompileService` (features/accountingBinding,
  // fora desta árvore — chega aqui via `IBindingAuditPort`, adaptado em `lib/factory.ts`). Só
  // ids/versão/sectorKey/status/contagem — NUNCA nome/label (a compilação em si não carrega PII de
  // terceiro, mas a disciplina do módulo é a mesma dos outros eventos: nada além do que está aqui).
  'binding.compiled':          { keys: ['bindingId', 'sectorKey', 'bindingVersion', 'status'] },
  'binding.activated':         { keys: ['bindingId', 'sectorKey', 'bindingVersion'] },
  'binding.validation_failed': { keys: ['bindingId', 'sectorKey', 'bindingVersion', 'blockingCount'] },
};

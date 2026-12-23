/**
 * USUARIOS-DO-TENANT UT-1.1 (item 2; BRIEF §4.UT-1) — leitura do catálogo de capacidades (`models/TenantAccess.model.ts`).
 */
import { CAPABILITIES, type Capability } from '../models/TenantAccess.model';

const CATALOG: ReadonlySet<string> = new Set(CAPABILITIES);

/** Capacidade do catálogo. Texto fora dele (papel gravado por versão futura ou à mão) nunca concede nada. */
export function isCapability(value: unknown): value is Capability {
  return typeof value === 'string' && CATALOG.has(value);
}

/** `isActive` ausente vale ativo: linha gravada antes de o campo existir continua valendo (CP-1). */
export function isActiveRecord(data: Record<string, unknown> | null | undefined): boolean {
  return data?.isActive !== false;
}

import type { PutNfceCscInput } from '@/types/contracts/accounting/NfceCscDto.gen';

/**
 * Formulário do CSC da NFC-e (FE-INCR-NFCE PR-A, BAL-9). O ambiente NÃO tem valor sugerido: quem grava escolhe.
 * Erro de formulário só para o que impede montar o corpo (campo vazio); formato do ID (1 a 6 dígitos) e do CSC
 * (16 a 36 alfanuméricos) é do servidor e aparece como veio.
 */
export const NFCE_AMBIENTES = ['homologacao', 'producao'] as const satisfies readonly PutNfceCscInput['ambiente'][];
type Ambiente = (typeof NFCE_AMBIENTES)[number];
export const isNfceAmbiente = (s: string): s is Ambiente => (NFCE_AMBIENTES as readonly string[]).includes(s);

export interface NfceCscForm {
  ambiente: string;
  cscId: string;
  csc: string;
}

export type NfceCscFormError = 'ambienteRequired' | 'cscIdRequired' | 'cscRequired';

export type NfceCscBuild = { ok: true; body: PutNfceCscInput } | { ok: false; error: NfceCscFormError };

export const emptyNfceCscForm = (): NfceCscForm => ({ ambiente: '', cscId: '', csc: '' });

export function toPutNfceCsc(f: NfceCscForm): NfceCscBuild {
  const ambiente = f.ambiente.trim();
  if (!isNfceAmbiente(ambiente)) return { ok: false, error: 'ambienteRequired' };
  const cscId = f.cscId.trim();
  if (cscId === '') return { ok: false, error: 'cscIdRequired' };
  const csc = f.csc.trim();
  if (csc === '') return { ok: false, error: 'cscRequired' };
  return { ok: true, body: { ambiente, cscId, csc } satisfies PutNfceCscInput };
}

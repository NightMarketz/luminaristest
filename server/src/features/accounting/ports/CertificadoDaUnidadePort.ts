import type { AppError } from '../../../lib/errors';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { DfeCallContext, DfeTransporte } from './DfeEmissorPort';

/** EN-9 — o que falta para a unidade assinar e transmitir. `indisponivel`: a falha é da instância (ex.: sem chaveiro ⇒ 503), não do cadastro. */
export type CertificadoDaUnidade =
  | { ok: true; assinatura: NonNullable<DfeCallContext['assinatura']> & { transporte: DfeTransporte }; avisos: string[] }
  | { ok: false; faltantes: string[]; indisponivel?: AppError };

/**
 * CertificadoDaUnidadePort — EMISSAO-NATIVA-A1 (EN-5, EN-7, EN-9): abre o certificado guardado da unidade do escopo e
 * devolve com o que assinar e com o que transmitir. O formato do certificado e as regras dele são do país: quem implementa
 * mora em `paises/` e chega pelo `lib/factory.ts`. O segredo nunca sai em propriedade legível.
 */
export interface CertificadoDaUnidadePort {
  resolver(scope: AccountingScope): Promise<CertificadoDaUnidade>;
}

import { X509Certificate } from 'node:crypto';
import { ValidationError, type AppError } from '../../../lib/errors';
import logger from '../../../lib/logger';
import type { AccountingScope } from '../../platform/public/accountingScope.types';
import type { AssinadorRemotoPort, CredencialPscResolvida } from '../ports/AssinadorRemotoPort';
import type { CscDaUnidade, DfeAmbiente, DfeCallContext, DfeEmissorPort } from '../ports/DfeEmissorPort';
import type { CertificadoDaUnidade, CertificadoDaUnidadePort } from '../ports/CertificadoDaUnidadePort';
import type { PscCredentialService, ResolveForEmissionResult } from './PscCredentialService';
import type { NfceCscService } from './NfceCscService';

/** E-6 (F-PSC-5 a) — o faltante nomeado do pré-voo da assinatura. */
export const FALTANTE_SESSAO_PSC = 'sessão do PSC';

export type MotivoSemAssinatura = Extract<ResolveForEmissionResult, { ok: false }>['motivo'];

export type AssinaturaDaUnidade =
  | { ok: true; assinatura?: NonNullable<DfeCallContext['assinatura']>; avisos?: string[] }
  | { ok: false; motivo: MotivoSemAssinatura }
  | ({ motivo: 'CERTIFICADO_A1' } & Extract<CertificadoDaUnidade, { ok: false }>);

/**
 * DfeAssinaturaResolver — X10a PR-7 (EMENDA-PSC E-6 e E-12; F-PSC-5 a): resolve, pela unidade do DOCUMENTO (o escopo
 * de quem chama — no job, o escopo reconstruído de `doc.unitId`), o `ctx.assinatura` do adaptador que assina pelo PSC.
 * Adaptador sem `capabilities.assinaturaRemota` não precisa de nada (`ok` sem assinatura). Cada assinatura aceita pelo
 * PSC sai no evento `dfe.certificate_used` (EN-3, F-NE-7 a) e soma 1 no contador da credencial (E-9, F-PSC-4 a) —
 * inclusive a re-assinatura da consulta que remonta o `nfeProc`.
 *
 * EMISSAO-NATIVA-A1 (EN-5, EN-7, EN-9): com `capabilities.certificadoDaUnidade`, assinatura e transporte saem do certificado
 * guardado da unidade, pela `CertificadoDaUnidadePort`. O evento de uso sai na assinatura e na transmissão; não há cota a somar.
 */
export class DfeAssinaturaResolver {
  constructor(
    private readonly psc: Pick<PscCredentialService, 'resolveForEmission' | 'registrarConsumo'>,
    private readonly assinador: { paraCredencial(cred: CredencialPscResolvida): AssinadorRemotoPort },
    /** X10a PR-8 (E-3, decisão 3): o CSC da unidade para o QR Code v2. */
    private readonly cscs?: Pick<NfceCscService, 'resolveForEmission'>,
    /** EN-5: a implementação do país, ligada pelo factory. */
    private readonly certificados?: CertificadoDaUnidadePort,
  ) {}

  /** X10a PR-8 — o CSC vivo da unidade no ambiente, só para a NFC-e do emissor próprio; sem cadastro ⇒ `undefined`. */
  async cscDaUnidade(scope: AccountingScope, port: Pick<DfeEmissorPort, 'capabilities'>, kind: string, ambiente: DfeAmbiente): Promise<CscDaUnidade | undefined> {
    if (kind !== 'NFCE' || !port.capabilities.assinaturaRemota || !this.cscs) return undefined;
    return (await this.cscs.resolveForEmission(scope, ambiente)) ?? undefined;
  }

  async paraUnidade(scope: AccountingScope, port: Pick<DfeEmissorPort, 'capabilities'>): Promise<AssinaturaDaUnidade> {
    if (port.capabilities.certificadoDaUnidade) return this.comCertificado(scope);
    if (!port.capabilities.assinaturaRemota) return { ok: true };
    const r = await this.psc.resolveForEmission(scope);
    if (!r.ok) return { ok: false, motivo: r.motivo };
    // EN-4: só a parte pública segue no contexto; o token fica no fechamento do assinador.
    const { titularCnpj, certificadoPem, escopo } = r.credencial;
    return { ok: true, assinatura: { assinador: this.comConsumo(scope, this.assinador.paraCredencial(r.credencial)), credencial: { titularCnpj, certificadoPem, escopo } } };
  }

  /** Para quem não tem estado de espera (cancelar, inutilizar, reenviar): sem assinatura viva ⇒ 400 com o faltante. */
  async exigir(scope: AccountingScope, port: Pick<DfeEmissorPort, 'capabilities'>): Promise<NonNullable<DfeCallContext['assinatura']> | undefined> {
    const r = await this.paraUnidade(scope, port);
    if (!r.ok) throw bloqueioDaAssinatura(r);
    return r.assinatura;
  }

  private async comCertificado(scope: AccountingScope): Promise<AssinaturaDaUnidade> {
    const r: CertificadoDaUnidade = this.certificados ? await this.certificados.resolver(scope) : { ok: false, faltantes: ['certificado digital da unidade: leitor não ligado nesta instância'] };
    if (!r.ok) return { ...r, motivo: 'CERTIFICADO_A1' };
    const { assinador, credencial, transporte } = r.assinatura;
    return {
      ok: true,
      avisos: r.avisos,
      assinatura: {
        credencial,
        assinador: {
          name: assinador.name,
          async assinarHash(digestB64, algoritmo, tipo, cred) {
            const a = await assinador.assinarHash(digestB64, algoritmo, tipo, cred);
            if (a.ok) registrarUso(scope, cred.certificadoPem, { finalidade: 'assinatura', tipo });
            return a;
          },
        },
        transporte: {
          call(url, servico, xml) {
            registrarUso(scope, credencial.certificadoPem, { finalidade: 'transmissao', servico });
            return transporte.call(url, servico, xml);
          },
        },
      },
    };
  }

  private comConsumo(scope: AccountingScope, assinador: AssinadorRemotoPort): AssinadorRemotoPort {
    const { psc } = this;
    return {
      name: assinador.name,
      async assinarHash(digestB64, algoritmo, tipo, cred) {
        const r = await assinador.assinarHash(digestB64, algoritmo, tipo, cred);
        if (r.ok) {
          registrarUso(scope, cred.certificadoPem, { finalidade: 'assinatura', tipo });
          // A contagem é aviso de cota (F-PSC-4 a), não gate: falha aqui não derruba a assinatura já feita.
          await psc.registrarConsumo(scope, 1).catch((error: unknown) => {
            logger.warn('psc_consumo: falha ao somar a assinatura no contador', {
              unitId: scope.unitId,
              errorName: error instanceof Error ? error.name : 'UnknownError',
            });
          });
        }
        return r;
      },
    };
  }
}

/** EN-3 (F-NE-7 a) — rastro de cada uso, sem segredo nem dado pessoal. */
function registrarUso(scope: AccountingScope, certificadoPem: string, uso: { finalidade: 'assinatura'; tipo: string } | { finalidade: 'transmissao'; servico: string }): void {
  logger.event('info', 'dfe.certificate_used', 'dfe_certificado: certificado da unidade usado', {
    unitId: scope.unitId,
    fingerprintSha256: impressaoDigital(certificadoPem),
    ...uso,
  });
}

/** sha256 do DER, hex minúsculo: a mesma conta de `FiscalCertificate.fingerprintSha256`. */
function impressaoDigital(certificadoPem: string): string | null {
  try {
    return new X509Certificate(certificadoPem).fingerprint256.replace(/:/g, '').toLowerCase();
  } catch {
    return null; // certificado ilegível reprova na assinatura, com o erro dela; o rastro não derruba a venda antes
  }
}

/** EN-3 (F-NE-7 a) — o que a tentativa grava; `null` quando o adaptador não assina com o certificado da unidade. */
export function impressaoDigitalDaAssinatura(assinatura: DfeCallContext['assinatura']): string | null {
  return assinatura ? impressaoDigital(assinatura.credencial.certificadoPem) : null;
}

/** EN-9 — o 400 do pré-voo, pelo motivo: sessão do PSC, ou o que falta no certificado guardado. Falha da instância (sem chaveiro) sobe como 503. */
export function bloqueioDaAssinatura(r: Extract<AssinaturaDaUnidade, { ok: false }>): AppError {
  if (r.motivo !== 'CERTIFICADO_A1') return bloqueioSessaoPsc(r.motivo);
  return r.indisponivel ?? new ValidationError(`emissao_bloqueada: ${r.faltantes.length} pendência(s) — ver 'faltantes'.`, { faltantes: r.faltantes });
}

/** E-6 — 400 `emissao_bloqueada` com `faltantes: ['sessão do PSC']` e o caminho da reautorização da unidade. */
export function bloqueioSessaoPsc(motivo: MotivoSemAssinatura | 'CREDENCIAL_EXPIRADA' | 'CREDENCIAL_REVOGADA'): ValidationError {
  return new ValidationError(`emissao_bloqueada: ${FALTANTE_SESSAO_PSC} (${motivo}) — reautorize no PSC.`, {
    faltantes: [FALTANTE_SESSAO_PSC],
    motivo,
    reautorizar: 'POST /api/accounting/psc-credentials/:unitId/authorize',
  });
}

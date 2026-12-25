import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AppError, NotFoundError } from '../../../../../lib/errors';
import { SefazSoapClient } from '../../../adapters/dfe/sefaz/SefazSoapClient';
import { CERTIFICADO_VENCIDO } from '../../../models/FiscalCertificate.model';
import type { AccountingScope } from '../../../../platform/public/accountingScope.types';
import type { CertificadoDaUnidade, CertificadoDaUnidadePort } from '../../../ports/CertificadoDaUnidadePort';
import type { FiscalCertificateService, UnitCnpjResolver } from '../../../services/FiscalCertificateService';
import { A1Assinador } from './A1Assinador';

/** Extended Key Usage "Autenticação Cliente", exigido no certificado de transmissão (MOC 7.0 §4.2.3). */
const EKU_AUTENTICACAO_DE_CLIENTE = '1.3.6.1.5.5.7.3.2';
const DIAS_DO_AVISO = 30;
const DIA_MS = 86_400_000;

/**
 * CertificadoA1DaUnidade — EMISSAO-NATIVA-A1 (EN-5, EN-7, EN-9): do A1 guardado da unidade sai quem assina
 * (`A1Assinador`) e quem transmite (`SefazSoapClient` com o mesmo certificado). `abrirParaUso` é o único leitor do segredo.
 * O que falta volta nomeado, sem lançar: quem emite responde 400 antes do número; o job de consulta só adia.
 */
export class CertificadoA1DaUnidade implements CertificadoDaUnidadePort {
  constructor(
    private readonly certificados: Pick<FiscalCertificateService, 'abrirParaUso'>,
    private readonly resolveUnitCnpj: UnitCnpjResolver,
    private readonly now: () => Date = () => new Date(),
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  async resolver(scope: AccountingScope): Promise<CertificadoDaUnidade> {
    let a1: Awaited<ReturnType<FiscalCertificateService['abrirParaUso']>>;
    try {
      a1 = await this.certificados.abrirParaUso(scope);
    } catch (error) {
      if (error instanceof NotFoundError) return { ok: false, faltantes: ['certificado digital A1 da unidade: não cadastrado'] };
      if (error instanceof AppError && error.errorCode === CERTIFICADO_VENCIDO) return { ok: false, faltantes: [`certificado digital A1 da unidade: ${error.message}`] };
      if (error instanceof AppError && error.statusCode === 503) return { ok: false, faltantes: ['chaveiro dos certificados não configurado no servidor'], indisponivel: error };
      throw error;
    }
    const faltantes: string[] = [];
    const cnpj = await this.resolveUnitCnpj(scope);
    if (cnpj !== a1.cnpj) faltantes.push('certificado digital A1 da unidade: o CNPJ do certificado é diferente do CNPJ do emitente');
    if (!new X509Certificate(a1.certificadoPem).keyUsage?.includes(EKU_AUTENTICACAO_DE_CLIENTE)) {
      faltantes.push('certificado digital A1 da unidade: sem o uso "autenticação de cliente", exigido pela SEFAZ');
    }
    const ca = this.cadeiaDaSefaz();
    if (ca === null) faltantes.push('cadeia de certificados da SEFAZ: o arquivo de DFE_SEFAZ_CA_FILE não pôde ser lido');
    if (faltantes.length) return { ok: false, faltantes };

    const { chavePrivadaPem, certificadoPem, cadeiaPem } = a1;
    return {
      ok: true,
      assinatura: {
        assinador: new A1Assinador(chavePrivadaPem),
        credencial: { titularCnpj: a1.cnpj, certificadoPem, escopo: ['NFE', 'NFCE'] },
        transporte: new SefazSoapClient({ transporte: { chavePrivadaPem, certificadoPem, cadeiaPem, ...(ca ? { ca } : {}) } }),
      },
      avisos: this.avisos(a1.notAfter),
    };
  }

  private avisos(notAfter: string): string[] {
    const dias = Math.ceil((Date.parse(notAfter) - this.now().getTime()) / DIA_MS);
    return dias <= DIAS_DO_AVISO ? [`O certificado digital A1 da unidade vence em ${notAfter}. Envie o novo antes disso para não parar a emissão.`] : [];
  }

  /** EN-8 — a cadeia ICP-Brasil (insumo D4) entra por arquivo, somada às CAs do Node. Sem a variável valem só as do Node; `null` = ilegível. */
  private cadeiaDaSefaz(): string | null | undefined {
    const arquivo = this.env.DFE_SEFAZ_CA_FILE?.trim();
    if (!arquivo) return undefined;
    try {
      return readFileSync(arquivo, 'utf8');
    } catch {
      return null;
    }
  }
}

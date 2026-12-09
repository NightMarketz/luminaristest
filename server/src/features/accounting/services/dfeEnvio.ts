import type { FiscalDocument } from 'generated/prisma';
import logger from '../../../lib/logger';
import type { AccountingScope } from '../scope/AccountingScope';
import type { IFiscalDocumentRepository } from '../repositories/IFiscalDocumentRepository';
import { isFalhaDeComunicacao, type DfeEmissorPort, type EmissaoResult, type EmitirInput } from '../dfe/DfeEmissorPort';
import { isAssinaturaPendente, type AssinaturaRemotaError } from '../dfe/AssinadorRemotoPort';

/** F-ADN-5 a — quem aplica o resultado síncrono do envio (o `applyResult` do ciclo). */
export type DfeResultApplier = (scope: AccountingScope, doc: FiscalDocument, result: EmissaoResult) => Promise<void>;

/** X10a PR-9 (decisão 4) — quem re-emite a NFC-e em contingência off-line quando o envio normal falha por comunicação. */
export type DfeContingenciaHandler = (scope: AccountingScope, doc: FiscalDocument, port: DfeEmissorPort, input: EmitirInput) => Promise<void>;

/** `tpEmis` (B22) do payload de NF-e/NFC-e; `null` na DPS. */
function tpEmisDe(payload: unknown): number | null {
  const tpEmis = (payload as { infNFe?: { ide?: { tpEmis?: unknown } } } | null)?.infNFe?.ide?.tpEmis;
  return typeof tpEmis === 'number' ? tpEmis : null;
}

/**
 * Envio pós-commit de UMA tentativa — criação (`FiscalDocumentEmissionService.createAndSend`) e reenvio
 * (`FiscalDocumentLifecycleService`). `doc` é o documento já em `SENT` na tentativa que sai.
 *
 * - Falha de rede ⇒ fica `SENT` com `errorsJson` (`failCode`), sem tentativa automática (item 20).
 *   Onda 4 / 4.1: a falha de COMUNICAÇÃO (5xx, timeout, TLS — `DfeTransporteError`) NÃO diz se o fisco recebeu a nota: a
 *   única retentativa segura é CONSULTAR pela chave (o polling faz, `consultarEAplicar`; no 217 repetido vira `REJECTED`
 *   `dfe_nao_recebida`, que só então libera o `reenviar`). Reenviar às cegas pode duplicar a NF-e — nunca é feito aqui.
 *   Sem resposta do fisco o documento não fica preso: o polling agora tem teto e backoff (`POLL_MAX_ATTEMPTS`).
 * - O PSC recusou por sessão vencida (CREDENCIAL_EXPIRADA/REVOGADA) ⇒ `PENDING_SIGNATURE` mantendo o número
 *   (E-13, F-PSC-6 a); nada foi ao fisco.
 * - Adaptador com `resultadoSincrono` ⇒ o retorno é aplicado por `applier` (F-ADN-5 a). Sem ele, o resultado imediato
 *   fica para o polling, como antes. Falha ao aplicar não propaga: o documento fica `SENT` e o polling reconsulta.
 * - X10a PR-9 (E-9; decisão 4 de D-2026-10-29-X10A-PR7-9-FORKS): falha de COMUNICAÇÃO (`DfeTransporteError`, nunca
 *   rejeição) no envio de uma NFC-e normal por adaptador com `contingenciaOffline` ⇒ `contingencia` re-emite a venda
 *   off-line. A NFC-e que JÁ é de contingência (reenvio da rejeitada) volta a `CONTINGENCY`: o job a transmite.
 */
export async function enviarTentativa(
  repo: Pick<IFiscalDocumentRepository, 'transition'>,
  applier: DfeResultApplier | null,
  scope: AccountingScope,
  doc: FiscalDocument,
  port: DfeEmissorPort,
  input: EmitirInput,
  failCode: string,
  contingencia: DfeContingenciaHandler | null = null,
): Promise<void> {
  let result: EmissaoResult;
  try {
    result = await port.emitir(input);
  } catch (emitError) {
    const message = emitError instanceof Error ? emitError.message : String(emitError);
    // EMENDA-4 (F-AL-6 a): o assinador local fora do ar no meio do envio também deixa a nota esperando — sem contingência.
    if (isAssinaturaPendente(emitError)) {
      logger.warn('DfeEmissorPort.emitir: assinatura indisponível (sessão do PSC ou assinador local) — documento fica PENDING_SIGNATURE', { documentId: doc.id });
      await repo.transition(scope, doc.id, {
        status: 'PENDING_SIGNATURE',
        errorsJson: JSON.stringify([{ code: (emitError as AssinaturaRemotaError).code === 'ASSINADOR_INDISPONIVEL' ? 'assinador_indisponivel' : 'psc_sessao_vencida', message }]),
        whenStatusIn: ['SENT'],
      });
      return;
    }
    if (isFalhaDeComunicacao(emitError) && input.kind === 'NFCE' && port.capabilities.contingenciaOffline) {
      const tpEmis = tpEmisDe(input.payload);
      if (tpEmis === 9) {
        await repo.transition(scope, doc.id, {
          status: 'CONTINGENCY',
          errorsJson: JSON.stringify([{ code: failCode, message }]),
          contingenciaSuplJson: null, // o tick gera o QR da chave desta tentativa antes de transmitir
          whenStatusIn: ['SENT'],
        });
        return;
      }
      // F-AL-6 (dono, chat, 2026-11-24): o TIMEOUT é ambíguo — a SEFAZ pode ter autorizado a nota. Não contingencia na hora (a
      // mesma venda sairia duas vezes): a nota fica `SENT` na MESMA chave e o poll consulta; só a consulta que diz que a SEFAZ não
      // a conhece (217, `FiscalDocumentLifecycleService.consultarEAplicar`) contingencia. As demais falhas de comunicação (TLS,
      // HTTP, rede fora do ar) continuam contingenciando na hora: a requisição não chegou a ser processada.
      if (tpEmis === 1 && contingencia && emitError.code === 'sefaz_timeout') {
        logger.warn('dfe_contingencia: timeout na transmissão da NFC-e — a nota fica SENT; o poll consulta a chave antes de contingenciar', { documentId: doc.id });
      } else if (tpEmis === 1 && contingencia) {
        try {
          await contingencia(scope, doc, port, input);
          return;
        } catch (contError) {
          logger.error('dfe_contingencia: a entrada em contingência falhou — documento fica SENT', {
            documentId: doc.id,
            error: contError instanceof Error ? contError.message : String(contError),
          });
        }
      }
    }
    if (isFalhaDeComunicacao(emitError)) {
      logger.warn('DfeEmissorPort.emitir: falha de comunicação — documento fica SENT; o polling reconsulta pela chave antes de qualquer reenvio', {
        documentId: doc.id,
        code: emitError.code,
        error: message,
      });
    } else {
      logger.error('DfeEmissorPort.emitir falhou — documento fica SENT, sem tentativa automática', { documentId: doc.id, error: message });
    }
    await repo.transition(scope, doc.id, { status: 'SENT', errorsJson: JSON.stringify([{ code: failCode, message }]) });
    return;
  }
  if (!port.capabilities.resultadoSincrono || !applier) return;
  try {
    await applier(scope, { ...doc, status: 'SENT' }, result);
  } catch (applyError) {
    logger.error('dfe_resultado_sincrono: falha ao aplicar o retorno do envio — o polling reconsulta', {
      documentId: doc.id,
      error: applyError instanceof Error ? applyError.message : String(applyError),
    });
  }
}

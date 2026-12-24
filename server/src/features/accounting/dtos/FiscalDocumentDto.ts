import { z } from 'zod';
import { queryBoolean } from './queryPrimitives';
import { SUBST_MOTIVOS, refineSubstMotivo } from './DpsPayloadDto';

/**
 * BE-INCR-DFE (nó X10b, BRIEF §3 "Zod — entradas HTTP" + item 39) — DTOs `.strict()` das rotas de
 * documento fiscal. Fase B+C (PR-2): Emit/Preview/List/Scope/Params. Fase D (PR-3): Cancel +
 * `pendencias` no filtro de lista (item 30, campo derivado agora existe em `FiscalDocumentView`).
 */

/**
 * RETENCOES-FONTE item 25 (P2, dono 24/12/2026) — libera a nota com ISS retido em alíquota diferente da calculada para o
 * Simples. O motivo escrito vai para a trilha de auditoria: sem dado pessoal.
 */
export const LiberacaoAliquotaIssSchema = z.object({ motivo: z.string().trim().min(15).max(255) }).strict();

export const EmitFiscalDocumentSchema = z
  .object({
    unitId: z.string().min(1),
    saleId: z.string().min(1),
    kind: z.enum(['NFSE', 'NFE', 'NFCE']), // NFCE: BE-INCR-NFCE item 3
    liberacaoAliquotaIss: LiberacaoAliquotaIssSchema.optional(),
  })
  .strict();
export type EmitFiscalDocumentInput = z.infer<typeof EmitFiscalDocumentSchema>;

export const PreviewFiscalDocumentSchema = z
  .object({
    unitId: z.string().min(1),
    saleId: z.string().min(1),
    kind: z.enum(['NFSE', 'NFE', 'NFCE']), // NFCE: BE-INCR-NFCE item 3
  })
  .strict();
export type PreviewFiscalDocumentInput = z.infer<typeof PreviewFiscalDocumentSchema>;

export const FiscalDocumentListQuerySchema = z
  .object({
    unitId: z.string().min(1),
    saleId: z.string().optional(),
    status: z
      .enum(['SENT', 'PROCESSING', 'AUTHORIZED', 'AUTHORIZED_DIVERGENT', 'REJECTED', 'CANCELLED', 'PENDING_SIGNATURE', 'CONTINGENCY', 'CANCEL_ANALYSIS', 'DENIED'])
      .optional(), // AUTHORIZED_DIVERGENT: F-MAN-2 (c); PENDING_SIGNATURE: F-PSC-6 a; CANCEL_ANALYSIS: X11 PR-3 (F-EVT-4 b)
    // item 30 (PR-3): true = só documentos com pendências (sale_cancelled_with_live_document |
    // cancelled_without_replacement). `queryBoolean()`, nunca `z.coerce.boolean()` (memória
    // zod-coerce-boolean-inverte-query-string) — ausente = false = sem filtro.
    pendencias: queryBoolean(),
  })
  .strict();
export type FiscalDocumentListQuery = z.infer<typeof FiscalDocumentListQuerySchema>;

export const FiscalDocumentScopeQuerySchema = z.object({ unitId: z.string().min(1) }).strict();

export const FiscalDocumentParamsSchema = z.object({ id: z.string().min(1) }).strict();

/** BE-INCR-DFE (item 29) — Anexo II e101101: cMotivo 1|2|9, xMotivo 15-255 caracteres. Cancelamento de NFS-e. */
const cancelNfseCampos = {
  unitId: z.string().min(1),
  cMotivo: z.union([z.literal(1), z.literal(2), z.literal(9)]),
  xMotivo: z.string().min(15).max(255),
};

/**
 * BE-INCR-DFE-EVENTOS (nó X11, PR-3, item 20; F-EVT-4 b; dono 07/11, pergunta "Porta e101103"): `analiseFiscal: true` =
 * o operador confirmou, depois do 409 `DFE_CANCEL_OUT_OF_WINDOW`, que o pedido vira Solicitação de Análise Fiscal para
 * Cancelamento (e101103, Anexo II [4]) — espelho do Guia do Emissor Web v1.2 §5.3. O e101103 leva o mesmo cMotivo
 * (`TSCodJustAnaliseFiscalCanc` 1|2|9, XSD 1.01) e xMotivo do e101101. Só `true`: ausente = cancelamento direto.
 */
export const CancelNfseSchema = z.object({ ...cancelNfseCampos, analiseFiscal: z.literal(true).optional() }).strict();

/** BE-INCR-NFCE (nó X10a, item 27) — evento 110111 da NF-e/NFC-e: `xJust` de 15 a 255 caracteres (MOC 7.0 VG Tabela 5-37). */
export const CancelNfeSchema = z
  .object({
    unitId: z.string().min(1),
    xJust: z.string().min(15).max(255),
  })
  .strict();

/**
 * POST …/documents/:id/cancelar — a forma do corpo segue o tipo do documento (item 27, contrato `CancelInput` da porta):
 * NFS-e = `cMotivo`/`xMotivo`; NF-e/NFC-e = `xJust`. O corpo não traz o tipo (vem do documento): o serviço recusa com
 * 400 o corpo da outra forma (`dfe_cancel_corpo_do_tipo`).
 */
export const CancelFiscalDocumentSchema = z.union([CancelNfseSchema, CancelNfeSchema]);
export type CancelFiscalDocumentInput = z.infer<typeof CancelFiscalDocumentSchema>;

/** BE-INCR-DFE (item 28) — :partner na rota pública do webhook. */
export const WebhookParamsSchema = z.object({ partner: z.string().min(1) }).strict();

/** BE-INCR-DFE (itens 26/27) — corpo mínimo de /consultar e /reenviar: só o escopo (o :id já
 *  identifica o documento). */
export const FiscalDocumentActionBodySchema = z.object({ unitId: z.string().min(1) }).strict();

/** Corpo de /reenviar: o escopo e, se a alíquota do ISS retido divergir, o motivo que a libera (item 25, P2). */
export const ReenviarFiscalDocumentSchema = z.object({ unitId: z.string().min(1), liberacaoAliquotaIss: LiberacaoAliquotaIssSchema.optional() }).strict();

/**
 * BE-INCR-DFE-MANUAL (itens 11–13) — retorno manual. O arquivo (XML da NFS-e autorizada / XML do evento de
 * cancelamento) chega pelo multer; o corpo só carrega o escopo e, na rejeição, os erros que o portal mostrou.
 */
export const RetornoManualBodySchema = z.object({ unitId: z.string().min(1) }).strict();

export const RejeicaoManualSchema = z
  .object({
    unitId: z.string().min(1),
    errors: z
      .array(z.object({ code: z.string().min(1).max(20), message: z.string().min(1).max(500) }).strict())
      .min(1)
      .max(20),
  })
  .strict();
export type RejeicaoManualInput = z.infer<typeof RejeicaoManualSchema>;

/**
 * F-MAN-5 (a) — cancelamento manual: o corpo reusa o ramo NFS-e de `CancelFiscalDocumentSchema` (item 13) e o XML do evento
 * `e101101` chega pelo multer. O `cMotivo` do corpo tem de ser o do XML (senão 422 — parâmetro aceito e ignorado é
 * bug); o texto gravado é o `xMotivo` do XML (transcrição §7). X11 PR-3 (item 20): o XML também pode ser de e101103 /
 * e105104 / e105105 — nesses dois últimos o `cMotivo` do corpo é o do pedido de análise gravado (o do XML é a resposta).
 */
// X11 PR-3: sem `analiseFiscal` — no manual quem diz o evento é o XML (e101101 | e101103 | e105104 | e105105).
export const CancelamentoManualSchema = z.object(cancelNfseCampos).strict(); // o modo manual só emite NFS-e (capabilities.kinds)

/**
 * BE-INCR-DFE-EVENTOS (nó X11, itens 11 e 17) — POST …/documents/:id/substituir. `cMotivo` é o `TSCodJustSubst` do
 * XSD 1.01 (string de 2, nunca número — Anexo I [115]); `xMotivo` 15–255 ([116]), obrigatório com 99 (RN E0078).
 */
export const SubstituirFiscalDocumentSchema = z
  .object({
    unitId: z.string().min(1),
    cMotivo: z.enum(SUBST_MOTIVOS),
    xMotivo: z.string().min(15).max(255).optional(),
    liberacaoAliquotaIss: LiberacaoAliquotaIssSchema.optional(),
  })
  .strict()
  .superRefine(refineSubstMotivo);
export type SubstituirFiscalDocumentInput = z.infer<typeof SubstituirFiscalDocumentSchema>;

/**
 * BE-INCR-DFE-EVENTOS (nó X11, itens 3–4) — contrato de SAÍDA da janela de eventos na `FiscalDocumentView`.
 * ISO 8601 com fuso ou `null`. `substituirTeto` = base + 2 anos (Anexo I [114], único limite nacional);
 * `cancelarAte`/`substituirAte` só existem com o prazo do município configurado no perfil (F-EVT-1 a).
 */
export const JanelaEventosSchema = z
  .object({
    cancelarAte: z.string().datetime({ offset: true }).nullable(),
    substituirAte: z.string().datetime({ offset: true }).nullable(),
    substituirTeto: z.string().datetime({ offset: true }).nullable(),
    fonte: z.enum(['perfil', 'desconhecida', 'nacional']), // 'nacional': 55/65 sem prazo no perfil (BE-INCR-NFCE item 27)
  })
  .strict();
export type JanelaEventos = z.infer<typeof JanelaEventosSchema>;

/**
 * BE-INCR-NFCE (nó X10a, itens 24 e 31) — `POST /api/nfe/dfe/inutilizacoes`. Campos do `inutNFe` (MOC 7.0 VG §5.3.1,
 * Tabela 5-9): série 0–889 (`[NFE-SERIE]`), nNFIni/nNFFin 1–999.999.999 (9 dígitos), xJust 15–255. O `ano` sai do relógio
 * do escopo (não é entrada); as guardas da Tabela 5-12 ficam no serviço.
 */
export const VoidNumberRangeSchema = z
  .object({
    unitId: z.string().min(1),
    kind: z.enum(['NFE', 'NFCE']),
    serie: z.number().int().min(0).max(889),
    nIni: z.number().int().min(1).max(999_999_999),
    nFin: z.number().int().min(1).max(999_999_999),
    xJust: z.string().trim().min(15).max(255),
  })
  .strict();
export type VoidNumberRangeInput = z.infer<typeof VoidNumberRangeSchema>;

/** BE-INCR-NFCE item 25 — `GET /api/nfe/dfe/inutilizacoes/pendentes?unitId&kind`. */
export const PendingVoidsQuerySchema = z.object({ unitId: z.string().min(1), kind: z.enum(['NFE', 'NFCE']) }).strict();
export type PendingVoidsQueryInput = z.infer<typeof PendingVoidsQuerySchema>;

/** Contrato de SAÍDA do pedido de inutilização (números como string: BigInt-safe). */
export const FiscalNumberVoidViewSchema = z
  .object({
    id: z.string(),
    kind: z.enum(['NFE', 'NFCE']),
    ambiente: z.enum(['producao', 'homologacao']),
    serie: z.number().int(),
    nIni: z.string().regex(/^\d+$/),
    nFin: z.string().regex(/^\d+$/),
    ano: z.number().int(),
    status: z.enum(['REQUESTED', 'HOMOLOGATED', 'REJECTED']),
    partner: z.string(),
    nProt: z.string().nullable(),
    errors: z.array(z.object({ code: z.string(), message: z.string() }).strict()),
  })
  .strict();
export type FiscalNumberVoidView = z.infer<typeof FiscalNumberVoidViewSchema>;

/** Contrato de SAÍDA de uma lacuna (item 25 + EMENDA-3 E3-2 a: aviso da UF e, na NFC-e, o texto da presunção). */
export const LacunaDeNumeracaoSchema = z
  .object({
    ambiente: z.string(),
    serie: z.number().int(),
    numero: z.string().regex(/^\d+$/),
    documentId: z.string().nullable(),
    status: z.enum(['SENT', 'PROCESSING', 'AUTHORIZED', 'AUTHORIZED_DIVERGENT', 'REJECTED', 'CANCELLED', 'PENDING_SIGNATURE', 'CONTINGENCY', 'DENIED']).nullable(),
    avisos: z.array(z.string()),
    presuncao: z.string().optional(),
  })
  .strict();
export type LacunaDeNumeracaoView = z.infer<typeof LacunaDeNumeracaoSchema>;

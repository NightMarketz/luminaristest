// React default import: tsconfig uses jsx:"preserve", so vitest/esbuild transforms JSX with the
// classic runtime and needs React in scope (same pattern as ImportExportPanel, the tested precedent).
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { FiDownload, FiRefreshCw, FiPlus, FiTrash2 } from 'react-icons/fi';
import {
  spedService,
  type EcdDeclarantDraft,
  type EcdBookDraft,
  type EcdSignerDraft,
  type EcfDeclarantDraft,
  type EcfSignerDraft,
  type GenerateEcdPayload,
  type GenerateEcfPayload,
  type QualifAssinante,
} from '../../../lib/services/sped.service';
import { accountingContactsService, type AccountingContact } from '../../../lib/services/accountingContacts.service';
import { nonEmpty } from '../../../lib/utils/nonEmpty';
import { QualifAssinanteSelect } from './QualifAssinanteSelect';
import { resolveError, resolveErrorWithCode } from '../lib/resolveError';
import { EcfY600Editor, y600Message } from './EcfY600Editor';
import { isEcfYear, useY600Vigencias } from '../hooks/useY600Vigencias';
import {
  Y600_RELOAD_CODES,
  Y600_SERVER_CODES,
  emptyY600Draft,
  toY600Payload,
  validateY600Draft,
  type Y600Draft,
} from '../lib/ecfY600';
import { SpedEcfRealPanel } from './SpedEcfRealPanel';
import { Field, inputClass } from './spedFormParts';

/**
 * Tabela de UF (0000 campo 07) — reference data mirrored from server SpedEcdDto.UF_CODES.
 * Exported (FE-INCR-COMPLIANCE-2, Fork F-COMP2-1 → (b)) for `SpedEcfRealPanel.tsx`, which
 * reuses the identical declarant shape (same `DeclarantSchema` on the server) — never
 * redeclare this table there.
 */
export const UF_CODES = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT',
  'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
];

// `inputClass`/`Field` moram em `./spedFormParts` (o `EcfY600Editor` os usa sem importar este painel — U7-no-circular);
// reexportados aqui para `SpedEcfRealPanel.tsx` (Fork F-COMP2-1 → (b)), que segue importando deste arquivo.
export { Field, inputClass } from './spedFormParts';


/**
 * Pure: mirror the ECD J930 superRefine (SpedEcdDto) so the owner gets an inline
 * error before the round-trip. Returns an i18n key suffix under `sped.error.*`, or
 * null when the signer set is valid. Exactly one legal responsible; at least one
 * contador (COD_ASSIN='900') and one non-contador. `contadorDoCadastro`: um contato
 * escolhido no select vira, NO SERVIDOR, um signatário 900 não responsável legal
 * (`contactToJ930Signer`) — conta como o contador; os dados dele são do cadastro.
 */
export function validateEcdSigners(signers: EcdSignerDraft[], contadorDoCadastro = false): string | null {
  if (signers.length < 1) return 'signersRequired';
  if (signers.some((s) => !s.identNom.trim() || !s.identCpfCnpj.trim() || !s.codAssin.trim()))
    return 'signersIncomplete';
  const respLegal = signers.filter((s) => s.indRespLegal === 'S');
  if (respLegal.length !== 1) return 'ecdRespLegal';
  const hasContador = contadorDoCadastro || signers.some((s) => s.codAssin.trim() === '900');
  const hasNonContador = signers.some((s) => s.codAssin.trim() !== '900');
  if (!hasContador || !hasNonContador) return 'ecdContador';
  const contadores = signers.filter((s) => s.codAssin.trim() === '900');
  if (
    contadores.some(
      (c) =>
        c.identCpfCnpj.trim().length !== 11 ||
        !c.indCrc?.trim() || !c.email?.trim() || !c.fone?.trim() || !c.ufCrc?.trim(),
    )
  )
    return 'ecdContadorCrc';
  return null;
}

// ── Rascunho → payload (contrato gerado; regra do mapper em my-app/CLAUDE.md) ────────
// Retorno declarado em toda função: é o que faz o `tsc` recusar chave fora do DTO (G10).
// `as` só em folha string → união, e o servidor valida o enum de qualquer forma.
type EcdSignerInput = GenerateEcdPayload['signers'][number];
type EcfSignerInput = GenerateEcfPayload['signers'][number];

/** Pure: one J930 row → the exact SignerSchema keys, trimmed; blank optional keys are omitted
 * (the server rejects '' for indCrc/ufCrc). Never send the editor state as-is. */
export function toEcdSignerPayload(s: EcdSignerDraft): EcdSignerInput {
  const out: EcdSignerInput = {
    identNom: s.identNom.trim(),
    identCpfCnpj: s.identCpfCnpj.trim(),
    // atalho: folha string → união; o input é livre até o FE-INCR-SPED-SIGNERS (combobox).
    codAssin: s.codAssin.trim() as EcdSignerInput['codAssin'],
    indRespLegal: s.indRespLegal,
  };
  const indCrc = s.indCrc?.trim();
  if (indCrc) out.indCrc = indCrc;
  const email = s.email?.trim();
  if (email) out.email = email;
  const fone = s.fone?.trim();
  if (fone) out.fone = fone;
  // atalho: folha string → união (o <select> só oferece UF_CODES).
  const ufCrc = s.ufCrc?.trim();
  if (ufCrc) out.ufCrc = ufCrc as EcdSignerInput['ufCrc'];
  return out;
}

export function toEcdDeclarantPayload(d: EcdDeclarantDraft): GenerateEcdPayload['declarant'] {
  return {
    nome: d.nome,
    cnpj: d.cnpj,
    uf: d.uf as GenerateEcdPayload['declarant']['uf'], // atalho: folha string → união (<select> de UF_CODES)
    codMun: d.codMun,
    indNire: d.indNire,
    indGrandePorte: d.indGrandePorte,
    ...(d.codPlanRef ? { codPlanRef: d.codPlanRef } : {}),
  };
}

export function toEcdBookPayload(b: EcdBookDraft): GenerateEcdPayload['book'] {
  return { numOrd: b.numOrd, natLivr: b.natLivr, dtExSocial: b.dtExSocial };
}

/** Exported for `SpedEcfRealPanel.tsx` — same 0930 SignerSchema on the server. A blank
 * `indCrc` is OMITTED and a filled one trimmed: `indCrc` is optional, and the CFC mask of the
 * CRC-CFC work makes `''` a 400 (the contador row is already forced to carry one by
 * `validateEcfSigners`). */
export function toEcfSignerPayload(s: EcfSignerDraft): EcfSignerInput {
  const out: EcfSignerInput = {
    identNom: s.identNom.trim(),
    identCpfCnpj: s.identCpfCnpj.trim(),
    // atalho: folha string → união; input livre até o FE-INCR-SPED-SIGNERS (combobox).
    identQualif: s.identQualif.trim() as EcfSignerInput['identQualif'],
    email: s.email.trim(),
    fone: s.fone.trim(),
  };
  const indCrc = s.indCrc?.trim();
  if (indCrc) out.indCrc = indCrc;
  return out;
}

/** Exported for `SpedEcfRealPanel.tsx` — same DeclarantSchema on the server. */
export function toEcfDeclarantPayload(d: EcfDeclarantDraft): GenerateEcfPayload['declarant'] {
  return {
    cnpj: d.cnpj,
    nome: d.nome,
    codNat: d.codNat,
    cnaeFiscal: d.cnaeFiscal,
    endereco: d.endereco,
    bairro: d.bairro,
    uf: d.uf as GenerateEcfPayload['declarant']['uf'], // atalho: folha string → união (<select> de UF_CODES)
    codMun: d.codMun,
    cep: d.cep,
    email: d.email,
  };
}

/**
 * Pure: mirror the ECF 0930 superRefine (SpedEcfDto). At least one contador
 * (IDENT_QUALIF='900' with CPF 11 digits + IND_CRC) and one non-contador; max 2.
 */
export function validateEcfSigners(signers: EcfSignerDraft[], contadorDoCadastro = false): string | null {
  // O contato do cadastro ocupa uma das 2 vagas do 0930 (o servidor o ANEXA a `signers`).
  const total = signers.length + (contadorDoCadastro ? 1 : 0);
  if (signers.length < 1 || total > 2) return 'ecfSignerCount';
  if (signers.some((s) => !s.identNom.trim() || !s.identCpfCnpj.trim() || !s.identQualif.trim()))
    return 'signersIncomplete';
  const contadores = signers.filter((s) => s.identQualif.trim() === '900');
  const hasNonContador = signers.some((s) => s.identQualif.trim() !== '900');
  if ((contadores.length < 1 && !contadorDoCadastro) || !hasNonContador) return 'ecfContador';
  if (contadores.some((c) => c.identCpfCnpj.trim().length !== 11 || !c.indCrc?.trim()))
    return 'ecfContadorCrc';
  return null;
}

const emptyEcdSigner = (): EcdSignerDraft => ({
  identNom: '',
  identCpfCnpj: '',
  codAssin: '',
  indRespLegal: 'N',
  indCrc: '',
  email: '',
  fone: '',
  ufCrc: '',
});
/** Exported for `SpedEcfRealPanel.tsx` (Fork F-COMP2-1 → (b)) — same 0930 signer shape. */
export const emptyEcfSigner = (): EcfSignerDraft => ({
  identNom: '',
  identCpfCnpj: '',
  identQualif: '',
  indCrc: '',
  email: '',
  fone: '',
});

/**
 * "Contador do cadastro" (FE-INCR-SPED-SIGNERS item 5, F-FE-SG-2 → d) — opcional: o id escolhido vai em
 * `signerContactIds` e o SERVIDOR monta o signatário 900 a partir do cadastro (uma máscara só, a do BE).
 * A linha manual continua para quem não cadastrou o contador. Some quando não há contato cadastrado.
 */
export function ContadorDoCadastroSelect({
  t,
  contacts,
  value,
  onChange,
}: {
  t: TFn;
  contacts: AccountingContact[];
  value: string;
  onChange: (id: string) => void;
}) {
  if (contacts.length === 0) return null;
  return (
    <div className="mt-5 max-w-md">
      <Field label={t('sped.qualif.contadorCadastro', 'Contador do cadastro (opcional)')}>
        <select value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
          <option value="">{t('sped.qualif.contadorManual', '— preencher o contador à mão —')}</option>
          {contacts.map((c) => (
            <option key={c.id} value={c.id}>{c.name} — CRC {c.crcNumber}</option>
          ))}
        </select>
        {value && (
          <span className="text-neutral-500">{t('sped.qualif.contadorHint', 'Os dados do contador vêm do cadastro; não é preciso uma linha 900 abaixo.')}</span>
        )}
      </Field>
    </div>
  );
}

/**
 * SPED generation panel (A1b) — owner-facing forms to generate & download the ECD
 * and ECF `.txt` files over the existing generation endpoints. Only the required DTO
 * fields are collected; the backend defaults the rest. The ECD's referential mapping is
 * authored in the CompliancePanel above; an unmapped leaf account does not block the ECD
 * (Manual da ECD 1.17 — C2): the file downloads and the server's `avisos` are shown here.
 */
export function SpedGenerationPanel({
  unitId,
  onIrCadastroSocios,
}: {
  unitId: string;
  /** FE-INCR-ECF-Y600 item 7 — o aviso "sem sócio no ano" do Y600 leva ao cadastro (aba Perfil fiscal). */
  onIrCadastroSocios?: () => void;
}) {
  const { t } = useTranslation('accounting');
  const currentYear = new Date().getFullYear();

  // ── ECD state ──────────────────────────────────────────────────────────────
  const [ecdYear, setEcdYear] = useState(String(currentYear - 1));
  const [ecdVersion, setEcdVersion] = useState('');
  const [ecdDeclarant, setEcdDeclarant] = useState<EcdDeclarantDraft>({
    nome: '', cnpj: '', uf: 'SP', codMun: '', indNire: '0', indGrandePorte: '0', codPlanRef: '',
  });
  const [ecdBook, setEcdBook] = useState<EcdBookDraft>({ numOrd: '', natLivr: '', dtExSocial: '' });
  const [ecdSigners, setEcdSigners] = useState<EcdSignerDraft[]>([emptyEcdSigner()]);
  const [ecdBusy, setEcdBusy] = useState(false);
  const [ecdError, setEcdError] = useState<string | null>(null);
  const [ecdAvisos, setEcdAvisos] = useState<string[]>([]);

  // ── ECF state ──────────────────────────────────────────────────────────────
  const [ecfYear, setEcfYear] = useState(String(currentYear - 1));
  const [ecfDeclarant, setEcfDeclarant] = useState<EcfDeclarantDraft>({
    cnpj: '', nome: '', codNat: '', cnaeFiscal: '', endereco: '', bairro: '',
    uf: 'SP', codMun: '', cep: '', email: '',
  });
  const [ecfCsll, setEcfCsll] = useState<'1' | '4'>('1');
  const [ecfSigners, setEcfSigners] = useState<EcfSignerDraft[]>([emptyEcfSigner()]);
  const [ecfBusy, setEcfBusy] = useState(false);
  const [ecfError, setEcfError] = useState<string | null>(null);
  // Y600 (FE-INCR-ECF-Y600 itens 6 e 9): vigências do ano pela rota de leitura e o complemento só na tela (F-FE-Y600-6 → a).
  const ecfYearNum = Number(ecfYear);
  const ecfY600Year = isEcfYear(ecfYearNum) ? ecfYearNum : null;
  const ecfY600 = useY600Vigencias(unitId, ecfY600Year);
  const [ecfY600Draft, setEcfY600Draft] = useState<Y600Draft>(emptyY600Draft);

  // ── Tabelas de qualificação (BE, F-FE-SG-1 → a) e contadores do cadastro (F-FE-SG-2 → d) ──
  const [qualif, setQualif] = useState<{ ECD: QualifAssinante[]; ECF: QualifAssinante[] }>({ ECD: [], ECF: [] });
  const [qualifLoading, setQualifLoading] = useState(true);
  const [qualifError, setQualifError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<AccountingContact[]>([]);
  const [ecdContactId, setEcdContactId] = useState('');
  const [ecfContactId, setEcfContactId] = useState('');

  // Troca de unidade: liga "carregando" já no render; o effect só busca.
  const [qualifUnidade, setQualifUnidade] = useState<string | null>(null);
  if (qualifUnidade !== unitId) {
    setQualifUnidade(unitId);
    if (unitId) setQualifLoading(true);
  }

  useEffect(() => {
    if (!unitId) return;
    let cancelled = false;
    Promise.all([spedService.getQualifAssinante(unitId, 'ECD'), spedService.getQualifAssinante(unitId, 'ECF')])
      .then(([ECD, ECF]) => { if (!cancelled) { setQualif({ ECD, ECF }); setQualifError(null); } })
      .catch((err: unknown) => { if (!cancelled) setQualifError(resolveError(err, t('sped.qualif.loadError', 'Erro ao carregar a tabela de qualificação do assinante.'))); })
      .finally(() => { if (!cancelled) setQualifLoading(false); });
    accountingContactsService
      .listContacts(unitId)
      .then((cs) => { if (!cancelled) setContacts(cs.filter((c) => c.deletedAt === null)); })
      .catch(() => { if (!cancelled) setContacts([]); }); // sem permissão ou sem cadastro: o select some, a linha manual segue
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` identity is unstable without an i18n instance (see useAccountingT)
  }, [unitId]);

  const genericError = () => t('sped.error.generic', 'Ocorreu um erro. Verifique os campos e tente novamente.');
  /** Item 11 — `ECF_Y600_*` com mensagem própria; complemento faltando/fora do ano relê as vigências. */
  const ecfServerError = (err: unknown): string => {
    const { message, code } = resolveErrorWithCode(err, genericError());
    if (!code || !Y600_SERVER_CODES.includes(code)) return message;
    if (Y600_RELOAD_CODES.includes(code)) ecfY600.reload();
    return y600Message(t, `error.${code}`);
  };
  const signerError = (code: string) =>
    t(`sped.error.${code}`, t('sped.error.signersInvalid', 'Signatários inválidos.'));

  function setEcdD<K extends keyof EcdDeclarantDraft>(k: K, v: EcdDeclarantDraft[K]) {
    setEcdDeclarant((p) => ({ ...p, [k]: v }));
  }
  function setEcdB<K extends keyof EcdBookDraft>(k: K, v: EcdBookDraft[K]) {
    setEcdBook((p) => ({ ...p, [k]: v }));
  }
  function setEcfD<K extends keyof EcfDeclarantDraft>(k: K, v: EcfDeclarantDraft[K]) {
    setEcfDeclarant((p) => ({ ...p, [k]: v }));
  }

  async function handleGenerateEcd() {
    setEcdError(null);
    setEcdAvisos([]);
    const year = Number(ecdYear);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      setEcdError(t('sped.error.year', 'Informe um ano válido.'));
      return;
    }
    if (!ecdVersion.trim()) {
      setEcdError(t('sped.error.versionRequired', 'Informe a versão do mapeamento referencial.'));
      return;
    }
    const signerIssue = validateEcdSigners(ecdSigners, !!ecdContactId);
    if (signerIssue) {
      setEcdError(signerError(signerIssue));
      return;
    }
    const signers = nonEmpty(ecdSigners.map(toEcdSignerPayload));
    if (!signers) {
      setEcdError(signerError('signersRequired'));
      return;
    }
    const body: GenerateEcdPayload = {
      unitId,
      mappingVersion: ecdVersion.trim(),
      year,
      declarant: toEcdDeclarantPayload(ecdDeclarant),
      book: toEcdBookPayload(ecdBook),
      signers,
    };
    if (ecdContactId) body.signerContactIds = [ecdContactId];
    setEcdBusy(true);
    try {
      const { avisos } = await spedService.generateAndDownloadEcd(body);
      setEcdAvisos(avisos);
    } catch (err) {
      setEcdError(resolveError(err, genericError()));
    } finally {
      setEcdBusy(false);
    }
  }

  async function handleGenerateEcf() {
    setEcfError(null);
    const year = Number(ecfYear);
    if (!Number.isInteger(year) || year < 2015 || year > 2100) {
      setEcfError(t('sped.error.yearEcf', 'Informe um ano válido (≥ 2015).'));
      return;
    }
    const signerIssue = validateEcfSigners(ecfSigners, !!ecfContactId);
    if (signerIssue) {
      setEcfError(signerError(signerIssue));
      return;
    }
    const signers = nonEmpty(ecfSigners.map(toEcfSignerPayload));
    if (!signers) {
      setEcfError(signerError('ecfSignerCount'));
      return;
    }
    if (ecfY600.loading || ecfY600.error !== null) {
      setEcfError(t('sped.y600.naoCarregado', 'Os sócios do ano ainda não carregaram — aguarde ou tente de novo.'));
      return;
    }
    const y600Issue = validateY600Draft(ecfY600.vigencias, ecfY600Draft, year);
    if (y600Issue) {
      setEcfError(y600Message(t, y600Issue));
      return;
    }
    const y600 = toY600Payload(ecfY600.vigencias, ecfY600Draft);
    const body: GenerateEcfPayload = {
      unitId,
      year,
      declarant: toEcfDeclarantPayload(ecfDeclarant),
      fiscal: { indAliqCsll: ecfCsll, indRecReceita: '2' },
      signers,
      socios: y600.socios,
      dirigentes: y600.dirigentes,
    };
    if (ecfContactId) body.signerContactIds = [ecfContactId];
    setEcfBusy(true);
    try {
      await spedService.generateAndDownloadEcf(body);
    } catch (err) {
      setEcfError(ecfServerError(err));
    } finally {
      setEcfBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {qualifError && (
        <div role="alert" className="rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{qualifError}</div>
      )}
      {/* ── ECD ─────────────────────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
        <h2 className="mb-1 text-lg font-semibold text-neutral-200">{t('sped.ecd.title', 'Gerar SPED ECD')}</h2>
        <p className="mb-4 text-sm text-neutral-500">
          {t('sped.ecd.description', 'Escrituração Contábil Digital. Conta sem código referencial não bloqueia: sai sem I051, com aviso (o mapeamento é facultativo na ECD; a ECF exige).')}
        </p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t('sped.field.year', 'Ano')}>
            <input type="number" value={ecdYear} onChange={(e) => setEcdYear(e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.version', 'Versão mapeamento')}>
            <input type="text" value={ecdVersion} onChange={(e) => setEcdVersion(e.target.value)} placeholder="2026" className={inputClass} />
          </Field>
          <Field label={t('sped.field.cnpj', 'CNPJ')}>
            <input type="text" value={ecdDeclarant.cnpj} onChange={(e) => setEcdD('cnpj', e.target.value)} placeholder="14 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.nome', 'Nome empresarial')}>
            <input type="text" value={ecdDeclarant.nome} onChange={(e) => setEcdD('nome', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.uf', 'UF')}>
            <select value={ecdDeclarant.uf} onChange={(e) => setEcdD('uf', e.target.value)} className={inputClass}>
              {UF_CODES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </Field>
          <Field label={t('sped.field.codMun', 'Cód. município (IBGE)')}>
            <input type="text" value={ecdDeclarant.codMun} onChange={(e) => setEcdD('codMun', e.target.value)} placeholder="7 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.indNire', 'Possui NIRE')}>
            <select value={ecdDeclarant.indNire} onChange={(e) => setEcdD('indNire', e.target.value as '0' | '1')} className={inputClass}>
              <option value="0">{t('sped.opt.no', 'Não')}</option>
              <option value="1">{t('sped.opt.yes', 'Sim')}</option>
            </select>
          </Field>
          <Field label={t('sped.field.indGrandePorte', 'Grande porte')}>
            <select value={ecdDeclarant.indGrandePorte} onChange={(e) => setEcdD('indGrandePorte', e.target.value as '0' | '1')} className={inputClass}>
              <option value="0">{t('sped.opt.no', 'Não')}</option>
              <option value="1">{t('sped.opt.yes', 'Sim')}</option>
            </select>
          </Field>
          {/* L5 (RUNBOOK-H1, PVA 13/10): 0000.COD_PLAN_REF — tabela do Manual ECD L9 (maio/2026) p. 67. */}
          <Field label={t('sped.field.codPlanRef', 'Plano referencial')}>
            <select value={ecdDeclarant.codPlanRef} onChange={(e) => setEcdD('codPlanRef', e.target.value as EcdDeclarantDraft['codPlanRef'])} className={inputClass}>
              <option value="">{t('sped.opt.select', 'Selecione')}</option>
              {(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const).map((c) => (
                <option key={c} value={c}>{`${c} - ${t(`sped.planRef.${c}`)}`}</option>
              ))}
            </select>
          </Field>
        </div>

        <h3 className="mb-2 mt-5 text-sm font-semibold text-neutral-300">{t('sped.ecd.book', 'Livro (termo)')}</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t('sped.field.numOrd', 'Nº de ordem')}>
            <input type="text" value={ecdBook.numOrd} onChange={(e) => setEcdB('numOrd', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.natLivr', 'Natureza do livro')}>
            <input type="text" value={ecdBook.natLivr} onChange={(e) => setEcdB('natLivr', e.target.value)} placeholder="Diário Geral" className={inputClass} />
          </Field>
          <Field label={t('sped.field.dtExSocial', 'Encerr. exercício')}>
            <input type="date" value={ecdBook.dtExSocial} onChange={(e) => setEcdB('dtExSocial', e.target.value)} className={inputClass} />
          </Field>
        </div>

        <ContadorDoCadastroSelect t={t} contacts={contacts} value={ecdContactId} onChange={setEcdContactId} />
        <EcdSignersEditor t={t} signers={ecdSigners} setSigners={setEcdSigners} qualifOptions={qualif.ECD} qualifLoading={qualifLoading} />

        {ecdError && (
          <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{ecdError}</div>
        )}
        {ecdAvisos.length > 0 && (
          <div role="status" className="mt-4 rounded-xl border border-amber-900/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-300">
            <p className="font-medium">{t('sped.ecd.avisos', 'ECD gerada e baixada, com avisos:')}</p>
            <ul className="mt-1 list-disc pl-5">
              {ecdAvisos.map((a) => <li key={a}>{a}</li>)}
            </ul>
          </div>
        )}

        <button
          type="button"
          onClick={handleGenerateEcd}
          disabled={ecdBusy}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
        >
          {ecdBusy ? <FiRefreshCw className="animate-spin" size={16} /> : <FiDownload size={16} />}
          {ecdBusy ? t('sped.generating', 'Gerando…') : t('sped.ecd.submit', 'Gerar e baixar ECD')}
        </button>
      </section>

      {/* ── ECF ─────────────────────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
        <h2 className="mb-1 text-lg font-semibold text-neutral-200">{t('sped.ecf.title', 'Gerar SPED ECF')}</h2>
        <p className="mb-4 text-sm text-neutral-500">
          {t('sped.ecf.description', 'Escrituração Contábil Fiscal (Lucro Presumido). O PVA recupera os blocos da ECD ativa.')}
        </p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label={t('sped.field.year', 'Ano')}>
            <input type="number" value={ecfYear} onChange={(e) => setEcfYear(e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.cnpj', 'CNPJ')}>
            <input type="text" value={ecfDeclarant.cnpj} onChange={(e) => setEcfD('cnpj', e.target.value)} placeholder="14 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.nome', 'Nome empresarial')}>
            <input type="text" value={ecfDeclarant.nome} onChange={(e) => setEcfD('nome', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.codNat', 'Nat. jurídica')}>
            <input type="text" value={ecfDeclarant.codNat} onChange={(e) => setEcfD('codNat', e.target.value)} placeholder="2062" className={inputClass} />
          </Field>
          <Field label={t('sped.field.cnae', 'CNAE-Fiscal')}>
            <input type="text" value={ecfDeclarant.cnaeFiscal} onChange={(e) => setEcfD('cnaeFiscal', e.target.value)} placeholder="7 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.endereco', 'Endereço')}>
            <input type="text" value={ecfDeclarant.endereco} onChange={(e) => setEcfD('endereco', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.bairro', 'Bairro')}>
            <input type="text" value={ecfDeclarant.bairro} onChange={(e) => setEcfD('bairro', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.uf', 'UF')}>
            <select value={ecfDeclarant.uf} onChange={(e) => setEcfD('uf', e.target.value)} className={inputClass}>
              {UF_CODES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
          </Field>
          <Field label={t('sped.field.codMun', 'Cód. município (IBGE)')}>
            <input type="text" value={ecfDeclarant.codMun} onChange={(e) => setEcfD('codMun', e.target.value)} placeholder="7 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.cep', 'CEP')}>
            <input type="text" value={ecfDeclarant.cep} onChange={(e) => setEcfD('cep', e.target.value)} placeholder="8 dígitos" className={inputClass} />
          </Field>
          <Field label={t('sped.field.email', 'E-mail')}>
            <input type="email" value={ecfDeclarant.email} onChange={(e) => setEcfD('email', e.target.value)} className={inputClass} />
          </Field>
          <Field label={t('sped.field.csll', 'Alíquota CSLL')}>
            <select value={ecfCsll} onChange={(e) => setEcfCsll(e.target.value as '1' | '4')} className={inputClass}>
              <option value="1">9%</option>
              <option value="4">15%</option>
            </select>
          </Field>
        </div>

        <ContadorDoCadastroSelect t={t} contacts={contacts} value={ecfContactId} onChange={setEcfContactId} />
        <EcfSignersEditor t={t} signers={ecfSigners} setSigners={setEcfSigners} qualifOptions={qualif.ECF} qualifLoading={qualifLoading} />
        <EcfY600Editor year={ecfY600Year} vigencias={ecfY600} value={ecfY600Draft} onChange={setEcfY600Draft} onIrCadastroSocios={onIrCadastroSocios} />

        {ecfError && (
          <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{ecfError}</div>
        )}

        <button
          type="button"
          onClick={handleGenerateEcf}
          disabled={ecfBusy}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
        >
          {ecfBusy ? <FiRefreshCw className="animate-spin" size={16} /> : <FiDownload size={16} />}
          {ecfBusy ? t('sped.generating', 'Gerando…') : t('sped.ecf.submit', 'Gerar e baixar ECF')}
        </button>
      </section>

      {/* ── ECF Lucro Real (esqueleto, FE-INCR-COMPLIANCE-2) ───────────────────── */}
      <SpedEcfRealPanel unitId={unitId} qualifOptions={qualif.ECF} qualifLoading={qualifLoading} contacts={contacts} onIrCadastroSocios={onIrCadastroSocios} />
    </div>
  );
}

// ── Signer editors ─────────────────────────────────────────────────────────────

type TFn = (key: string, fallback: string) => string;

function EcdSignersEditor({
  t,
  signers,
  setSigners,
  qualifOptions,
  qualifLoading,
}: {
  t: TFn;
  signers: EcdSignerDraft[];
  setSigners: React.Dispatch<React.SetStateAction<EcdSignerDraft[]>>;
  qualifOptions: QualifAssinante[];
  qualifLoading: boolean;
}) {
  function update(i: number, k: keyof EcdSignerDraft, v: string) {
    setSigners((prev) => prev.map((s, idx) => (idx === i ? { ...s, [k]: v } : s)));
  }
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-300">{t('sped.signers.title', 'Signatários (J930)')}</h3>
        <button
          type="button"
          onClick={() => setSigners((p) => [...p, emptyEcdSigner()])}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-700"
        >
          <FiPlus size={13} /> {t('sped.signers.add', 'Adicionar')}
        </button>
      </div>
      <div className="space-y-2">
        {signers.map((s, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-800 p-3 sm:grid-cols-4">
            <input className={inputClass} placeholder={t('sped.field.identNom', 'Nome')} value={s.identNom} onChange={(e) => update(i, 'identNom', e.target.value)} />
            <input className={inputClass} placeholder={t('sped.field.cpfCnpj', 'CPF/CNPJ')} value={s.identCpfCnpj} onChange={(e) => update(i, 'identCpfCnpj', e.target.value)} />
            <QualifAssinanteSelect layout="ECD" options={qualifOptions} loading={qualifLoading} placeholder={t('sped.field.codAssin', 'Cód. (900=contador)')} value={s.codAssin} onChange={(code) => update(i, 'codAssin', code)} />
            <select className={inputClass} value={s.indRespLegal} onChange={(e) => update(i, 'indRespLegal', e.target.value)}>
              <option value="N">{t('sped.signers.notResp', 'Não resp. legal')}</option>
              <option value="S">{t('sped.signers.resp', 'Resp. legal')}</option>
            </select>
            <input className={inputClass} placeholder={t('sped.field.indCrc', 'CRC')} value={s.indCrc ?? ''} onChange={(e) => update(i, 'indCrc', e.target.value)} />
            <select className={inputClass} aria-label={t('sped.field.ufCrc', 'UF do CRC')} value={s.ufCrc ?? ''} onChange={(e) => update(i, 'ufCrc', e.target.value)}>
              <option value="">{t('sped.field.ufCrc', 'UF do CRC')}</option>
              {UF_CODES.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
            </select>
            <input className={inputClass} placeholder={t('sped.field.email', 'E-mail')} value={s.email ?? ''} onChange={(e) => update(i, 'email', e.target.value)} />
            <div className="flex gap-2">
              <input className={`${inputClass} flex-1`} placeholder={t('sped.field.fone', 'Fone')} value={s.fone ?? ''} onChange={(e) => update(i, 'fone', e.target.value)} />
              <button
                type="button"
                onClick={() => setSigners((p) => p.filter((_, idx) => idx !== i))}
                disabled={signers.length <= 1}
                className="inline-flex items-center justify-center rounded-lg border border-neutral-700 bg-neutral-800 px-2 text-neutral-400 hover:bg-neutral-700 disabled:opacity-40"
                aria-label={t('sped.signers.remove', 'Remover')}
              >
                <FiTrash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Exported for `SpedEcfRealPanel.tsx` (Fork F-COMP2-1 → (b)) — same 0930 signer editor
 * (SpedEcfRealDto.ts imports the identical `SignerSchema`/`refineEcfSigners` from
 * `SpedEcfDto.ts` on the server, so this UI must not diverge either). */
export function EcfSignersEditor({
  t,
  signers,
  setSigners,
  qualifOptions,
  qualifLoading,
}: {
  t: TFn;
  signers: EcfSignerDraft[];
  setSigners: React.Dispatch<React.SetStateAction<EcfSignerDraft[]>>;
  qualifOptions: QualifAssinante[];
  qualifLoading: boolean;
}) {
  function update(i: number, k: keyof EcfSignerDraft, v: string) {
    setSigners((prev) => prev.map((s, idx) => (idx === i ? { ...s, [k]: v } : s)));
  }
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-300">{t('sped.signers.titleEcf', 'Signatários (0930, máx 2)')}</h3>
        <button
          type="button"
          onClick={() => setSigners((p) => (p.length < 2 ? [...p, emptyEcfSigner()] : p))}
          disabled={signers.length >= 2}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-700 disabled:opacity-40"
        >
          <FiPlus size={13} /> {t('sped.signers.add', 'Adicionar')}
        </button>
      </div>
      <div className="space-y-2">
        {signers.map((s, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-xl border border-neutral-800 p-3 sm:grid-cols-6">
            <input className={inputClass} placeholder={t('sped.field.identNom', 'Nome')} value={s.identNom} onChange={(e) => update(i, 'identNom', e.target.value)} />
            <input className={inputClass} placeholder={t('sped.field.cpfCnpj', 'CPF/CNPJ')} value={s.identCpfCnpj} onChange={(e) => update(i, 'identCpfCnpj', e.target.value)} />
            <QualifAssinanteSelect layout="ECF" options={qualifOptions} loading={qualifLoading} placeholder={t('sped.field.qualifCode', 'Qualif. (900=contador)')} value={s.identQualif} onChange={(code) => update(i, 'identQualif', code)} />
            <input className={inputClass} placeholder={t('sped.field.indCrc', 'CRC')} value={s.indCrc ?? ''} onChange={(e) => update(i, 'indCrc', e.target.value)} />
            <input className={inputClass} placeholder={t('sped.field.email', 'E-mail')} value={s.email} onChange={(e) => update(i, 'email', e.target.value)} />
            <div className="flex gap-2">
              <input className={`${inputClass} flex-1`} placeholder={t('sped.field.fone', 'Fone')} value={s.fone} onChange={(e) => update(i, 'fone', e.target.value)} />
              <button
                type="button"
                onClick={() => setSigners((p) => p.filter((_, idx) => idx !== i))}
                disabled={signers.length <= 1}
                className="inline-flex items-center justify-center rounded-lg border border-neutral-700 bg-neutral-800 px-2 text-neutral-400 hover:bg-neutral-700 disabled:opacity-40"
                aria-label={t('sped.signers.remove', 'Remover')}
              >
                <FiTrash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

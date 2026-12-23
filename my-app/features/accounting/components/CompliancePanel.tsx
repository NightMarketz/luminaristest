// React default import: tsconfig uses jsx:"preserve", so vitest/esbuild transforms JSX with the
// classic runtime and needs React in scope (same pattern as ImportExportPanel, the tested precedent).
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { FiCheckCircle, FiAlertTriangle, FiRefreshCw, FiSave, FiCopy, FiUpload } from 'react-icons/fi';
import {
  referentialService,
  type ReferentialCoverageReport,
  type ReferentialMappingItem,
  type UnmappedReferentialAccount,
} from '../../../lib/services/referential.service';
import { resolveError } from '../lib/resolveError';
import { useAuth } from '../../../lib/context/AuthContext';
import { useLatestCallback, useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { nonEmpty } from '../../../lib/utils/nonEmpty';

const inputClass =
  'rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-100 focus:border-emerald-500 focus:outline-none disabled:opacity-50';

/** Draft edits keyed by accountId: what the owner typed for each unmapped account. */
export type MappingDraft = Record<string, { referentialCode: string; label: string }>;


/**
 * Pure: turn the owner's drafts into a batch payload. Only rows with a non-blank
 * referentialCode are sent; a blank label falls back to the account name (the RFB
 * de-para needs a label, and the account's own name is the sensible default). Codes
 * and labels are trimmed. Accounts the owner left untouched are omitted — a batch is
 * an upsert, so omitting is a no-op, not a delete.
 */
export function buildBatchItems(
  drafts: MappingDraft,
  accounts: UnmappedReferentialAccount[],
): ReferentialMappingItem[] {
  const items: ReferentialMappingItem[] = [];
  for (const acc of accounts) {
    const draft = drafts[acc.accountId];
    const code = draft?.referentialCode?.trim();
    if (!code) continue;
    const label = draft?.label?.trim() || acc.name;
    items.push({ accountId: acc.accountId, referentialCode: code, label });
  }
  return items;
}

/**
 * Compliance panel — owner-facing authoring of the RFB referential mapping
 * (BE-INCR-9 / 9B). The owner picks a mapping version, sees which leaf accounts
 * still lack an RFB code (the coverage gate that blocks SPED ECD generation), fills
 * them in, and saves a batch. A version can also be cloned for a new fiscal year.
 *
 * Generation of the ECD/ECF file itself (declarant/book/signers forms) lands in a
 * follow-up increment (A1b) — this panel delivers the prerequisite: a "ready" mapping.
 */
export function CompliancePanel({ unitId }: { unitId: string }) {
  const { t } = useTranslation('accounting');
  const { user } = useAuth();
  const genericError = () => t('compliance.error.generic', 'Ocorreu um erro. Tente novamente.');

  const [version, setVersion] = useState('');
  const [loadedVersion, setLoadedVersion] = useState<string | null>(null);
  const [coverage, setCoverage] = useState<ReferentialCoverageReport | null>(null);
  const [drafts, setDrafts] = useState<MappingDraft>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Copy-version state
  const [copyTo, setCopyTo] = useState('');
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  // Catalog import state (Fork F-COMP2-3 → (a): section hidden for non-ADMIN below).
  // Fork F-COMP2-5 → (b): pre-filled from the mapping `version` field, editable, not locked —
  // tracks whether the operator has touched it so it stops following `version` once they have.
  const [typedCatalogVersion, setCatalogVersion] = useState('');
  const [catalogVersionTouched, setCatalogVersionTouched] = useState(false);
  const [catalogBusy, setCatalogBusy] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const catalogFileInputRef = useRef<HTMLInputElement>(null);

  const catalogVersion = catalogVersionTouched ? typedCatalogVersion : version;

  const beginCoverage = useLatestRequest();
  const loadCoverage = useCallback(
    async (v: string) => {
      const trimmed = v.trim();
      if (!trimmed) {
        setError(t('compliance.error.versionRequired', 'Informe uma versão de mapeamento.'));
        return;
      }
      const isCurrent = beginCoverage();
      setLoading(true);
      setError(null);
      try {
        const report = await referentialService.getCoverage(unitId, trimmed);
        if (!isCurrent()) return;
        setCoverage(report);
        setLoadedVersion(trimmed);
        setDrafts({});
      } catch (err) {
        if (!isCurrent()) return;
        setError(resolveError(err, genericError()));
        setCoverage(null);
        setLoadedVersion(null);
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [unitId], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Depois de gravar ou copiar: a unidade de agora, não a do closure do clique.
  const refetchCoverage = useLatestCallback(loadCoverage);

  // Reset when the unit changes (unitId is the second tenancy axis).
  const [seenUnitId, setSeenUnitId] = useState(unitId);
  if (seenUnitId !== unitId) {
    setSeenUnitId(unitId);
    setLoading(false);
    setCoverage(null);
    setLoadedVersion(null);
    setDrafts({});
    setError(null);
  }
  // A carga da unidade anterior em voo deixa de valer (mexe em ref: só em efeito).
  useEffect(() => {
    beginCoverage();
  }, [unitId, beginCoverage]);

  function setDraft(accountId: string, field: 'referentialCode' | 'label', value: string) {
    setDrafts((prev) => {
      const current = prev[accountId] ?? { referentialCode: '', label: '' };
      return { ...prev, [accountId]: { ...current, [field]: value } };
    });
  }

  const pendingItems =
    coverage && loadedVersion ? buildBatchItems(drafts, coverage.unmappedAccounts) : [];

  async function handleSave() {
    const items = nonEmpty(pendingItems);
    if (!coverage || !loadedVersion || !items) return;
    setSaving(true);
    setError(null);
    try {
      await referentialService.batchSet(unitId, loadedVersion, items);
      await refetchCoverage(loadedVersion); // refetch → unmapped list shrinks, ready flag updates
    } catch (err) {
      setError(resolveError(err, genericError()));
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    setCopyError(null);
    const from = loadedVersion;
    const to = copyTo.trim();
    if (!from) {
      setCopyError(t('compliance.error.loadFirst', 'Carregue uma versão de origem primeiro.'));
      return;
    }
    if (!to || to === from) {
      setCopyError(t('compliance.error.copyTarget', 'Informe uma versão de destino diferente.'));
      return;
    }
    setCopying(true);
    try {
      await referentialService.copyVersion(unitId, from, to);
      setVersion(to);
      setCopyTo('');
      await refetchCoverage(to);
    } catch (err) {
      setCopyError(resolveError(err, genericError()));
    } finally {
      setCopying(false);
    }
  }

  /**
   * Upload handler for the hidden `<input type="file">` (technique clone of
   * `ReconciliationPanel.tsx`: reset `e.target.value` so re-selecting the same file
   * still fires `onChange`). No refetch afterward — the import only gates FUTURE
   * mapping writes (`ReferentialMappingService.resolveDestinationLabel`), it never
   * touches mappings already saved (BRIEF item 16).
   */
  async function handleCatalogFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCatalogError(null);
    const trimmedVersion = catalogVersion.trim();
    if (!trimmedVersion) {
      setCatalogError(t('compliance.catalog.error.versionRequired', 'Informe a versão do layout.'));
      return;
    }
    setCatalogBusy(true);
    try {
      await referentialService.importCatalog(unitId, trimmedVersion, file);
    } catch (err) {
      setCatalogError(resolveError(err, genericError()));
    } finally {
      setCatalogBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* ── Mapeamento Referencial (RFB) ─────────────────────────────────────── */}
      <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
        <h2 className="mb-1 text-lg font-semibold text-neutral-200">
          {t('compliance.mapping.title', 'Mapeamento Referencial (RFB)')}
        </h2>
        <p className="mb-4 text-sm text-neutral-500">
          {t(
            'compliance.mapping.description',
            'Associe cada conta analítica ao código do plano referencial da Receita. Todas as contas precisam de código antes de gerar a ECD.',
          )}
        </p>

        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-sm text-neutral-400">
            {t('compliance.mapping.versionLabel', 'Versão')}
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void loadCoverage(version);
              }}
              placeholder="2026"
              data-own-style
              className={inputClass}
            />
          </label>
          <button
            type="button"
            onClick={() => void loadCoverage(version)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
          >
            {loading ? <FiRefreshCw className="animate-spin" size={16} /> : <FiCheckCircle size={16} />}
            {loading
              ? t('compliance.mapping.loading', 'Carregando…')
              : t('compliance.mapping.load', 'Carregar cobertura')}
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {coverage && loadedVersion && (
          <div className="mt-5">
            {/* Readiness + totals */}
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              {coverage.ready ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-3 py-1 text-xs font-medium text-emerald-400">
                  <FiCheckCircle size={13} />
                  {t('compliance.mapping.ready', 'Pronto para gerar ECD/ECF')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-600/15 px-3 py-1 text-xs font-medium text-amber-400">
                  <FiAlertTriangle size={13} />
                  {t('compliance.mapping.notReady', '{{count}} conta(s) sem mapeamento', {
                    count: coverage.totals.unmappedCount,
                  })}
                </span>
              )}
              <span className="text-neutral-400">
                {t('compliance.mapping.stats.leaf', 'Analíticas:')}{' '}
                <strong className="text-neutral-200">{coverage.totals.leafAccountCount}</strong>
              </span>
              <span className="text-emerald-400">
                {t('compliance.mapping.stats.mapped', 'Mapeadas:')} <strong>{coverage.totals.mappedCount}</strong>
              </span>
              <span className="text-amber-400">
                {t('compliance.mapping.stats.unmapped', 'Pendentes:')}{' '}
                <strong>{coverage.totals.unmappedCount}</strong>
              </span>
            </div>

            {coverage.unmappedAccounts.length > 0 ? (
              <>
                <div className="overflow-x-auto rounded-2xl border border-neutral-800">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-neutral-900 text-xs uppercase text-neutral-500">
                      <tr>
                        <th className="px-3 py-2">{t('compliance.mapping.table.account', 'Conta')}</th>
                        <th className="px-3 py-2">{t('compliance.mapping.table.code', 'Código RFB')}</th>
                        <th className="px-3 py-2">{t('compliance.mapping.table.label', 'Rótulo')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800">
                      {coverage.unmappedAccounts.map((acc) => (
                        <tr key={acc.accountId} className="text-neutral-300">
                          <td className="px-3 py-2">
                            <span className="font-mono text-xs text-neutral-400">{acc.code}</span>{' '}
                            <span className="text-neutral-200">{acc.name}</span>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={drafts[acc.accountId]?.referentialCode ?? ''}
                              onChange={(e) => setDraft(acc.accountId, 'referentialCode', e.target.value)}
                              placeholder="1.01.01.01"
                              data-own-style
                              className={`${inputClass} w-36`}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={drafts[acc.accountId]?.label ?? ''}
                              onChange={(e) => setDraft(acc.accountId, 'label', e.target.value)}
                              placeholder={acc.name}
                              data-own-style
                              className={`${inputClass} w-full`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || pendingItems.length === 0}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? <FiRefreshCw className="animate-spin" size={16} /> : <FiSave size={16} />}
                  {saving
                    ? t('compliance.mapping.saving', 'Salvando…')
                    : t('compliance.mapping.save', 'Salvar mapeamentos ({{count}})', {
                        count: pendingItems.length,
                      })}
                </button>
              </>
            ) : (
              <div className="rounded-xl border border-emerald-900/50 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-300">
                {t('compliance.mapping.allMapped', 'Todas as contas analíticas estão mapeadas nesta versão.')}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Copiar versão (rollover de exercício) ────────────────────────────── */}
      {coverage && loadedVersion && (
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
          <h2 className="mb-1 text-lg font-semibold text-neutral-200">
            {t('compliance.copy.title', 'Copiar versão')}
          </h2>
          <p className="mb-4 text-sm text-neutral-500">
            {t(
              'compliance.copy.description',
              'Clone o mapeamento da versão carregada ({{from}}) para uma nova versão — útil na virada de exercício.',
              { from: loadedVersion },
            )}
          </p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex items-center gap-2 text-sm text-neutral-400">
              {t('compliance.copy.toLabel', 'Nova versão')}
              <input
                type="text"
                value={copyTo}
                onChange={(e) => setCopyTo(e.target.value)}
                placeholder="2027"
                data-own-style
                className={inputClass}
              />
            </label>
            <button
              type="button"
              onClick={handleCopy}
              disabled={copying}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-700 disabled:opacity-50"
            >
              {copying ? <FiRefreshCw className="animate-spin" size={16} /> : <FiCopy size={16} />}
              {copying ? t('compliance.copy.copying', 'Copiando…') : t('compliance.copy.submit', 'Copiar')}
            </button>
          </div>
          {copyError && (
            <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {copyError}
            </div>
          )}
        </section>
      )}

      {/* ── Catálogo Referencial Oficial (RFB) — ADMIN-only (Fork F-COMP2-3 → a) ── */}
      {user?.role === 'ADMIN' && (
        <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5">
          <h2 className="mb-1 text-lg font-semibold text-neutral-200">
            {t('compliance.catalog.title', 'Catálogo Referencial Oficial (RFB)')}
          </h2>
          <p className="mb-1 text-sm text-neutral-500">
            {t(
              'compliance.catalog.description',
              'Importe o layout oficial do plano referencial da Receita para uma versão. O catálogo é global — vale para todos os clientes, não só esta unidade.',
            )}
          </p>
          <p className="mb-4 text-xs text-neutral-500">
            {t(
              'compliance.catalog.formatNote',
              'O arquivo esperado tem colunas nomeadas code,name,isAnalytic,parentCode — não é o XLSX oficial bruto da RFB. Veja RUNBOOK-X2-RFB-REFERENCIAL.md para o passo de conversão.',
            )}
          </p>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex items-center gap-2 text-sm text-neutral-400">
              {t('compliance.catalog.versionLabel', 'Versão do layout')}
              <input
                type="text"
                value={catalogVersion}
                onChange={(e) => {
                  setCatalogVersion(e.target.value);
                  setCatalogVersionTouched(true);
                }}
                placeholder="2026"
                data-own-style
                className={inputClass}
              />
            </label>
            <input
              ref={catalogFileInputRef}
              type="file"
              accept=".csv,.xlsx"
              onChange={handleCatalogFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => catalogFileInputRef.current?.click()}
              disabled={catalogBusy}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50"
            >
              {catalogBusy ? <FiRefreshCw className="animate-spin" size={16} /> : <FiUpload size={16} />}
              {catalogBusy
                ? t('compliance.catalog.importing', 'Importando…')
                : t('compliance.catalog.submit', 'Selecionar arquivo e importar')}
            </button>
          </div>

          {catalogError && (
            <div className="mt-4 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {catalogError}
            </div>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-900/50 bg-amber-950/20 px-4 py-3 text-xs text-amber-300">
            <FiAlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>
              {t(
                'compliance.catalog.riskNote',
                'A partir do 1º import de uma versão, toda gravação de mapeamento nessa versão passa a validar o código contra este catálogo — um código fora do catálogo ou sintético será rejeitado onde antes era aceito livremente.',
              )}
            </span>
          </div>
        </section>
      )}
    </div>
  );
}

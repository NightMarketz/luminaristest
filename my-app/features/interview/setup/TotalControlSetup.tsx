import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import { getCookie } from 'cookies-next';
import { useAuth } from '../../../lib/context/AuthContext';
import { useTranslation } from 'next-i18next';
import { SetupService, type CreateDashboardPayload } from '../../../lib/services/setup.service';
import FiscalQuestion from '../components/AiInterviewSetup/FiscalQuestion';
import type { FiscalOnboarding } from '../hooks/useAiInterview';
import { notifyAccountingDraft } from './accountingDraftNotice';

// Local lightweight types for frontend-only usage
interface ISchemaField { name: string; label?: string; type: string; required?: boolean }
interface ITableSchema { fields: ISchemaField[] }
// BE-INCR-MODULOS-BASE-SUBMODULOS PR-2: tabelas de módulo (CRM, PESSOAS, VENDAS…) não vêm em `tables`; vêm em
// `moduleViews` (GET /dashboard/presets/:key). Base fixa nunca sai; submódulo sai com a sua tabela.
interface IModuleView {
  key: string;
  category: string;
  name: { pt: string; en: string };
  fixed: boolean;
  tables: string[];
}
interface IPresetDetails {
  tables: Record<string, { name?: string; schema: ITableSchema | null }>;
  moduleViews?: IModuleView[];
}

// --- Interfaces ---
interface Preset {
  category: string;
  key: string;
  name: string;
  description: string;
}


// Estrutura do preset completo, incluindo metadados
// Using local IPresetDetails defined above

// Estado para customização
type SelectedTablesState = Record<string, boolean>;
type CustomFieldsState = Record<string, ISchemaField[]>;

type SetupStep = 'selecting_preset' | 'customizing_preset' | 'finalizing';

// --- Componente ---
export default function TotalControlSetup() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Estado geral do fluxo
  const [currentStep, setCurrentStep] = useState<SetupStep>('selecting_preset');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<Preset | null>(null);
  const [presetDetails, setPresetDetails] = useState<IPresetDetails | null>(null);
  const [selectedTables, setSelectedTables] = useState<SelectedTablesState>({});
  const [customFields, setCustomFields] = useState<CustomFieldsState>({});

  // Estados de UI
  const [isLoading, setIsLoading] = useState(true); // Loading inicial de presets
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [isCreating, setIsCreating] = useState(false); // Loading para criação final
  // I1 (F-I1-2 b): nome da primeira unidade — sem default, obrigatório antes do submit.
  const [unitName, setUnitName] = useState('');
  // I4 PR-4 (F-I4-9 a): antes de criar, a pergunta fechada de regime/porte (+ ICMS em Presumido/Real).
  const [askFiscal, setAskFiscal] = useState(false);
  const { t, i18n } = useTranslation('common');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const groupedPresets = useMemo(() => {
    return presets.reduce((acc, preset) => {
      const category = preset.category || 'Outros';
      if (!acc[category]) acc[category] = [];
      acc[category].push(preset);
      return acc;
    }, {} as Record<string, Preset[]>);
  }, [presets]);



  useEffect(() => {
    if (authLoading || !user) return;

    async function fetchPresets() {
      setIsLoading(true);
      setLoadError(null);
      try {
        setPresets(await SetupService.getPresets(i18n?.language?.startsWith('en') ? 'en' : 'pt'));
      } catch (err: unknown) {
        setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsLoading(false);
      }
    }

    fetchPresets();
  }, [user, authLoading, reloadKey, i18n?.language]);

  function handleSelectPreset(preset: Preset) {
    setSelectedPreset(preset);
    setPresetDetails(null); // Reseta detalhes ao trocar de preset
    setError(null);
  }

  async function handleNextStep() {
    if (!selectedPreset) return;

    setIsFetchingDetails(true);
    setError(null);
    try {
      const presetData: IPresetDetails = await SetupService.getPresetDetails(selectedPreset.key);
      setPresetDetails(presetData);

      // Inicializa os estados de customização (as travas entre tabelas ficam no servidor)
      const initialSelectedTables: SelectedTablesState = {};
      const initialCustomFields: CustomFieldsState = {};
      for (const tableKey of Object.keys((presetData as IPresetDetails).tables)) {
        initialSelectedTables[tableKey] = true; // Todas as tabelas selecionadas por padrão
        initialCustomFields[tableKey] = []; // Nenhum campo customizado inicialmente
      }
      for (const view of presetData.moduleViews ?? []) {
        for (const tableKey of view.tables) initialSelectedTables[tableKey] = true;
      }
      setSelectedTables(initialSelectedTables);
      setCustomFields(initialCustomFields);

      setCurrentStep('customizing_preset');

    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsFetchingDetails(false);
    }
  }

  const handleTableSelection = (tableKey: string, isSelected: boolean) => {
    if (!presetDetails) return;
    setSelectedTables({ ...selectedTables, [tableKey]: isSelected });
  };

  const handleCreateCustomDashboard = async (fiscal: FiscalOnboarding) => {
    if (!presetDetails || !selectedPreset) {
      setError(t('onboardingTotalControlDetailsNotLoaded'));
      return;
    }
    if (!unitName.trim()) return; // o botão já fica desabilitado; o servidor responderia 400

    setIsCreating(true);
    setError(null);

    try {
      // 1. Construir o payload com as instruções de customização para a API unificada
      const removedTableKeys = Object.entries(selectedTables)
        .filter(([, isSelected]) => !isSelected)
        .map(([key]) => key);

      const newCustomFields = customFields; // A UI ainda não adiciona campos, mas a estrutura está pronta

      const payload: CreateDashboardPayload = {
        mode: 'custom',
        presetKey: selectedPreset.key,
        removedTables: removedTableKeys,
        addedFields: newCustomFields,
        unit: { name: unitName.trim() },
        fiscal,
      };

      const created = await SetupService.createDashboard(payload);
      notifyAccountingDraft(created.accounting, t);

      // 2. Redirecionar para o dashboard em caso de sucesso
      router.push('/dashboard');

    } catch (err) {
      setError((err instanceof Error ? err.message : String(err)) || t('onboardingErrorUnexpected'));
    } finally {
      setIsCreating(false);
    }
  };

  // --- Renderização ---

  if (authLoading || isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-neutral-500">{t('onboardingTotalControlLoadingModels')}</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-4 p-6 rounded-2xl bg-red-50 text-red-600 text-center border border-red-100">
        <p role="alert">{loadError}</p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
        >
          {t('onboardingRetry')}
        </button>
      </div>
    );
  }

  // Falha ao buscar detalhes ou ao criar: o aviso aparece sobre o passo atual, sem perder a escolha nem a customização.
  const errorBanner = error ? (
    <div role="alert" className="mb-6 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-600">
      {error}
    </div>
  ) : null;

  if (currentStep === 'selecting_preset') {
    return (
      <div className="w-full">
        {errorBanner}
        <div className="flex items-center gap-4 mb-10">
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-600 text-white font-bold shadow-lg shadow-blue-500/20">1</div>
          <h2 className="text-2xl font-bold text-neutral-900 dark:text-white">{t('onboardingTotalControlChooseBase')}</h2>
        </div>

        <div className="space-y-12">
          {Object.entries(groupedPresets).map(([category, categoryPresets]) => (
            <section key={category}>
              <div className="flex items-center gap-3 mb-6">
                <div className="h-8 w-1 bg-neutral-300 dark:bg-neutral-700 rounded-full"></div>
                <h3 className="text-lg font-bold text-neutral-500 dark:text-neutral-400 uppercase tracking-widest">{t(`onboardingCategory.${category}`, { defaultValue: category })}</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {categoryPresets.map((preset) => (
                  <button
                    key={preset.key}
                    onClick={() => handleSelectPreset(preset)}
                    className={`group relative flex flex-col items-start p-6 rounded-2xl transition-all duration-300 text-left border-2 ${selectedPreset?.key === preset.key
                        ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-500 shadow-lg shadow-blue-500/5'
                        : 'bg-white dark:bg-neutral-800 border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 dark:hover:border-neutral-700'
                      }`}
                  >
                    <h4 className="text-xl font-bold text-neutral-900 dark:text-white mb-2">{preset.name}</h4>
                    <p className="text-neutral-500 dark:text-neutral-400 text-sm leading-relaxed mb-4">{preset.description}</p>

                    {selectedPreset?.key === preset.key && (
                      <div className="mt-auto flex items-center text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-widest">
                        {t('onboardingTotalControlSelected')}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>

        <footer className="mt-16 pt-8 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex flex-col items-center">
            <button
              onClick={handleNextStep}
              disabled={!selectedPreset || isFetchingDetails}
              className="w-full max-w-sm bg-blue-600 text-white font-bold py-4 px-8 rounded-2xl shadow-xl shadow-blue-500/20 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              {isFetchingDetails ? t('onboardingTotalControlLoadingDetails') : t('onboardingTotalControlNext')}
            </button>
            {!selectedPreset && (
              <p className="mt-4 text-neutral-400 text-sm italic">{t('onboardingTotalControlSelectModel')}</p>
            )}
          </div>
        </footer>
      </div>
    );
  }

  if (currentStep === 'customizing_preset' && presetDetails) {
    return (
      <div className="w-full">
        {errorBanner}
        <div className="flex items-center gap-4 mb-10">
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-emerald-500 text-white font-bold shadow-lg shadow-emerald-500/20">2</div>
          <h2 className="text-2xl font-bold text-neutral-900 dark:text-white">{t('onboardingTotalControlSelectTables')}</h2>
        </div>

        <div className="p-6 bg-neutral-100 dark:bg-neutral-800/50 rounded-2xl mb-8 border border-neutral-200 dark:border-neutral-800">
          <p className="text-neutral-600 dark:text-neutral-400">
            {t('onboardingTotalControlCustomizingFor')} <strong className="text-neutral-900 dark:text-white">{selectedPreset?.name}</strong>. {t('onboardingTotalControlCustomizingHint')}
          </p>
        </div>

        <div className="space-y-6">
          {Object.entries(presetDetails.tables).map(([tableKey, tableData]) => {
            const schema = tableData.schema as ITableSchema | null;
            if (!schema) return null;

            const isSelected = selectedTables[tableKey] ?? false;

            return (
              <div
                key={tableKey}
                className={`p-6 rounded-2xl transition-all border-2 ${isSelected
                    ? 'bg-white dark:bg-neutral-900 border-blue-500 shadow-xl shadow-neutral-200/50 dark:shadow-none'
                    : 'bg-neutral-50/50 dark:bg-neutral-100/5 border-neutral-200 dark:border-neutral-800 opacity-60'
                  }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="relative flex items-center">
                      <input
                        type="checkbox"
                        disabled={isCreating}
                        id={`table-toggle-${tableKey}`}
                        checked={isSelected}
                        onChange={(e) => handleTableSelection(tableKey, e.target.checked)}
                        className="h-6 w-6 rounded-lg border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </div>
                    <div>
                      <label htmlFor={`table-toggle-${tableKey}`} className="text-xl font-bold text-neutral-900 dark:text-white capitalize cursor-pointer">
                        {tableData.name || tableKey.replace(/_/g, ' ')}
                      </label>
                      <div className="text-xs text-neutral-400 dark:text-neutral-500 mt-0.5">ID: {tableKey}</div>
                    </div>
                  </div>
                  <div className="hidden sm:block">
                    {isSelected ? (
                      <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold rounded-full">{t('onboardingTotalControlEnabled')}</span>
                    ) : (
                      <span className="px-3 py-1 bg-neutral-200 dark:bg-neutral-800 text-neutral-500 text-xs font-bold rounded-full">{t('onboardingTotalControlIgnored')}</span>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <div className="mt-6 pt-6 border-t border-neutral-100 dark:border-neutral-800">
                    <h4 className="text-xs font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-4">{t('onboardingTotalControlTableFields')}</h4>
                    <div className="flex flex-wrap gap-2">
                      {schema.fields.map((field) => (
                        <div key={field.name} className="bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 py-1.5 px-3 rounded-lg text-xs border border-neutral-200 dark:border-neutral-700">
                          {field.label || field.name}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {(presetDetails.moduleViews ?? []).length > 0 && (
          <section className="mt-10">
            <h3 className="text-xs font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-widest mb-4">{t('onboardingTotalControlModules')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {(presetDetails.moduleViews ?? []).map((view) => {
                const isSelected = view.tables.every((k) => selectedTables[k] ?? false);
                const inputId = `module-toggle-${view.key}`;
                return (
                  <div
                    key={view.key}
                    data-testid={`module-${view.key}`}
                    className={`p-4 rounded-2xl border-2 ${isSelected
                        ? 'bg-white dark:bg-neutral-900 border-blue-500'
                        : 'bg-neutral-50/50 dark:bg-neutral-100/5 border-neutral-200 dark:border-neutral-800 opacity-60'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        id={inputId}
                        disabled={isCreating || view.fixed}
                        checked={isSelected}
                        onChange={(e) => setSelectedTables({
                          ...selectedTables,
                          ...Object.fromEntries(view.tables.map((k) => [k, e.target.checked])),
                        })}
                        className="h-5 w-5 rounded-lg border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed"
                      />
                      <label htmlFor={inputId} className="font-bold text-neutral-900 dark:text-white cursor-pointer">
                        {i18n?.language?.startsWith('en') ? view.name.en : view.name.pt}
                      </label>
                    </div>
                    <div className="mt-1 ml-8 text-xs text-neutral-400 dark:text-neutral-500">
                      {view.fixed ? `${t('onboardingTotalControlModuleBase')} · ` : ''}{view.tables.join(', ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <div className="mt-12 mx-auto w-full max-w-sm">
          <label htmlFor="custom-unit-name" className="mb-2 block text-sm font-bold text-neutral-700 dark:text-neutral-300">
            {t('unitNameLabel')}
          </label>
          <input
            id="custom-unit-name"
            type="text"
            maxLength={120}
            value={unitName}
            onChange={(e) => setUnitName(e.target.value)}
            disabled={isCreating}
            placeholder={t('unitNamePlaceholder')}
            data-own-style
            className="w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-neutral-900 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
          />
          {!unitName.trim() && <p className="mt-2 text-sm italic text-neutral-400">{t('unitNameRequired')}</p>}
        </div>

        {askFiscal && unitName.trim() && (
          <div className="mx-auto mt-8 w-full max-w-xl">
            <FiscalQuestion onConfirm={(fiscal) => void handleCreateCustomDashboard(fiscal)} disabled={isCreating} />
          </div>
        )}

        <footer className="mt-16 flex flex-col sm:flex-row justify-center items-center gap-4">
          <button
            onClick={() => setCurrentStep('selecting_preset')}
            disabled={isCreating}
            className="w-full sm:w-auto px-8 py-4 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-bold rounded-2xl hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-all disabled:opacity-50"
          >
            {t('back')}
          </button>
          <button
            onClick={() => setAskFiscal(true)}
            disabled={isCreating || !unitName.trim() || askFiscal}
            className="w-full sm:w-auto px-12 py-4 bg-blue-600 text-white font-bold rounded-2xl shadow-xl shadow-blue-500/20 hover:bg-blue-700 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
          >
            {isCreating ? (
              <>
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white"></div>
                <span>{t('onboardingTotalControlCreating')}</span>
              </>
            ) : (
              <span>{t('onboardingTotalControlFinish')}</span>
            )}
          </button>
        </footer>
      </div>
    );
  }

  return null;
}
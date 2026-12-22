import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import { getCookie } from 'cookies-next';
import { useAuth } from '../../../lib/context/AuthContext';
import { useTranslation } from 'next-i18next';
import { FiCheck, FiCpu, FiMonitor, FiActivity } from 'react-icons/fi';
import { SetupService } from '../../../lib/services/setup.service';
import FiscalQuestion from '../components/AiInterviewSetup/FiscalQuestion';
import type { FiscalOnboarding } from '../hooks/useAiInterview';
import { notifyAccountingDraft } from './accountingDraftNotice';

interface Preset {
  category: string;
  key: string;
  name: string;
  description: string;
}

export default function QuickSetup() {
  const { t, i18n } = useTranslation('common');
  const presetLocale = i18n?.language?.startsWith('en') ? 'en' : 'pt';
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [presets, setPresets] = useState<Preset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // Falha ao carregar os modelos (tela sem formulário, com "tentar de novo") × falha ao criar (o formulário e a escolha ficam).
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  // I1 (F-I1-2 b): nome da primeira unidade — sem default, obrigatório antes do submit.
  const [unitName, setUnitName] = useState('');
  // I4 PR-4 (F-I4-9 a): antes de criar, a pergunta fechada de regime/porte (+ ICMS em Presumido/Real).
  const [askFiscal, setAskFiscal] = useState(false);

  const groupedPresets = useMemo(() => {
    return presets.reduce((acc, preset) => {
      const category = preset.category || 'Outros';
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push(preset);
      return acc;
    }, {} as Record<string, Preset[]>);
  }, [presets]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push('/users/login');
      return;
    }

    async function verifyAndLoad() {
      setIsLoading(true);
      setLoadError(null);
      try {
        setPresets(await SetupService.getPresets(presetLocale));

      } catch (err) {
        setLoadError((err instanceof Error ? err.message : String(err)) || t('onboardingQuickLoadError'));
      } finally {
        setIsLoading(false);
      }
    }

    verifyAndLoad();
  }, [user, authLoading, router, reloadKey, presetLocale]);

  async function handleCreateDashboard(fiscal: FiscalOnboarding) {
    if (!selectedPreset || !unitName.trim()) return;

    setIsCreating(true);
    setError(null);
    try {
      const created = await SetupService.createDashboard({ mode: 'quick', suiteKey: selectedPreset, unit: { name: unitName.trim() }, fiscal });
      notifyAccountingDraft(created.accounting, t);

      router.push('/dashboard');

    } catch (err) {
      setError((err instanceof Error ? err.message : String(err)) || t('onboardingQuickCreateError'));
    } finally {
      setIsCreating(false);
    }
  }

  if (authLoading || isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
        <p className="text-neutral-500">{t('loading')}</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-4 p-6 rounded-2xl bg-red-50 dark:bg-red-950/20 text-red-600 text-center border border-red-100 dark:border-red-900">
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

  return (
    <div className="w-full">
      <div className="space-y-12">
        {Object.entries(groupedPresets).map(([category, categoryPresets]) => (
          <section key={category}>
            <div className="flex items-center gap-3 mb-6">
              <div className="h-8 w-1 bg-blue-600 rounded-full"></div>
              <h3 className="text-xl font-bold text-neutral-800 dark:text-neutral-200 uppercase tracking-wider">{t(`onboardingCategory.${category}`, { defaultValue: category })}</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {categoryPresets.map((preset) => (
                <button
                  key={preset.key}
                  onClick={() => setSelectedPreset(preset.key)}
                  className={`group relative flex flex-col items-start p-6 rounded-2xl transition-all duration-300 text-left border-2 ${selectedPreset === preset.key
                      ? 'bg-blue-50/50 dark:bg-blue-900/10 border-blue-500 shadow-lg shadow-blue-500/5'
                      : 'bg-white dark:bg-neutral-800 border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 dark:hover:border-neutral-700'
                    }`}
                >
                  <div className={`p-3 rounded-xl mb-4 transition-colors ${selectedPreset === preset.key ? 'bg-blue-600 text-white' : 'bg-neutral-100 dark:bg-neutral-700 text-neutral-500'
                    }`}>
                    {preset.key.includes('retail') ? <FiCpu size={20} /> : preset.key.includes('service') ? <FiActivity size={20} /> : <FiMonitor size={20} />}
                  </div>
                  <h4 className="text-xl font-bold text-neutral-900 dark:text-white mb-2">{preset.name}</h4>
                  <p className="text-neutral-500 dark:text-neutral-400 text-sm leading-relaxed mb-4">{preset.description}</p>

                  {selectedPreset === preset.key && (
                    <div className="mt-auto flex items-center text-blue-600 dark:text-blue-400 font-bold text-xs uppercase tracking-widest">
                      <FiCheck className="mr-2" /> {t('onboardingQuickSelected')}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>

      <footer className="mt-16 flex flex-col items-center">
        <div className="mb-8 w-full max-w-sm">
          <label htmlFor="quick-unit-name" className="mb-2 block text-sm font-bold text-neutral-700 dark:text-neutral-300">
            {t('unitNameLabel')}
          </label>
          <input
            id="quick-unit-name"
            type="text"
            maxLength={120}
            value={unitName}
            onChange={(e) => setUnitName(e.target.value)}
            disabled={isCreating}
            placeholder={t('unitNamePlaceholder')}
            data-own-style
            className="w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-neutral-900 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
          />
        </div>
        {error && (
          <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/20 text-red-600 border border-red-100 dark:border-red-900 text-sm">
            {error}
          </div>
        )}
        {askFiscal && selectedPreset && unitName.trim() ? (
          <div className="mb-8 w-full max-w-xl">
            <FiscalQuestion onConfirm={(fiscal) => void handleCreateDashboard(fiscal)} disabled={isCreating} />
          </div>
        ) : (
        <button
          onClick={() => setAskFiscal(true)}
          disabled={!selectedPreset || !unitName.trim() || isCreating}
          className="group relative w-full max-w-sm overflow-hidden rounded-2xl bg-blue-600 p-px font-bold text-white shadow-xl shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <div className="relative flex items-center justify-center gap-2 rounded-2xl bg-blue-600 px-8 py-4 transition-colors group-hover:bg-blue-700">
            {isCreating ? (
              <>
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white"></div>
                <span>{t('onboardingQuickCreating')}</span>
              </>
            ) : (
              <span>{t('createDashboard')}</span>
            )}
          </div>
        </button>
        )}
        {!selectedPreset && (
          <p className="mt-4 text-neutral-400 text-sm font-medium italic">
            {t('selectModelToEnable')}
          </p>
        )}
        {selectedPreset && !unitName.trim() && (
          <p className="mt-4 text-neutral-400 text-sm font-medium italic">{t('unitNameRequired')}</p>
        )}
      </footer>
    </div>
  );
}
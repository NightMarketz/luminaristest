import { useEffect, useState } from 'react';
import { useTranslation } from 'next-i18next';
import { SetupService, type Preset } from '../../../lib/services/setup.service';

// Uma busca por carga de página: a lista de presets é a mesma do Modo Rápido (GET /dashboard/presets).
let presetsPromise: Promise<Preset[]> | null = null;
let presetsLocale: 'pt' | 'en' | null = null;

/**
 * W3 (achado do RUNBOOK-W3-ESCOLHA-CRIACAO, 06/11): o modal de confirmação mostra o NOME do preset (BRIEF item 9),
 * não a chave. Enquanto a lista não chega, ou se a chave não estiver nela, cai na própria chave.
 */
export function usePresetName(presetKey: string | null): string | null {
  // O nome vale só para a chave e o idioma em que chegou; mudou um dos dois, volta a cair na chave (como o reset antigo).
  const [found, setFound] = useState<{ key: string; locale: string; name: string | null } | null>(null);
  const { i18n } = useTranslation('common');
  const locale = i18n?.language?.startsWith('en') ? 'en' : 'pt';

  useEffect(() => {
    if (!presetKey) return;
    let alive = true;
    if (presetsLocale !== locale) { presetsPromise = null; presetsLocale = locale; } // trocou o idioma: busca de novo
    presetsPromise ??= SetupService.getPresets(locale).catch((err: unknown) => {
      presetsPromise = null; // a próxima chave tenta de novo
      throw err;
    });
    presetsPromise
      .then((presets) => { if (alive) setFound({ key: presetKey, locale, name: presets.find((p) => p.key === presetKey)?.name ?? null }); })
      .catch(() => { /* sem a lista, o modal mostra a chave — o mesmo de antes deste hook */ });
    return () => { alive = false; };
  }, [presetKey, locale]);

  const name = found && found.key === presetKey && found.locale === locale ? found.name : null;
  return name ?? presetKey;
}

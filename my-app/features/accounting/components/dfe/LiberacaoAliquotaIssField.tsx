import { useAccountingT } from '../../lib/useAccountingT';
import { input } from './dfeUi';

/** Código do 400 da nota com ISS retido cuja alíquota difere da calculada (RETENCOES-FONTE item 25, P2). */
export const ISS_RETIDO_ALIQUOTA_DIVERGENTE = 'ISS_RETIDO_ALIQUOTA_DIVERGENTE';

/** Mesmos limites do `LiberacaoAliquotaIssSchema` do servidor. */
export const motivoValido = (motivo: string) => motivo.trim().length >= 15;

/** Motivo escrito de quem libera a emissão com alíquota diferente da calculada; fica na trilha de auditoria. */
export function LiberacaoAliquotaIssField({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (motivo: string) => void }) {
  const { t } = useAccountingT();
  return (
    <label className="block space-y-1 text-xs text-neutral-700 dark:text-neutral-200">
      <span>{t('dfe.aliquotaIss.motivo', 'Motivo para emitir com esta alíquota (de 15 a 255 letras; fica registrado com o seu nome):')}</span>
      <textarea className={input} rows={2} maxLength={255} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

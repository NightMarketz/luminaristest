import type { ReactNode } from 'react';
import type { SimplesIssRetido } from '../../../lib/services/simples.service';
import { formatCents } from '../lib/formatCents';
import { useAccountingT } from '../lib/useAccountingT';

const MOTIVO: Record<SimplesIssRetido['conferir'][number]['motivo'], string> = {
  sem_receita_no_mes: 'a venda não tem receita de serviço neste mês',
  cancelamento_ou_devolucao: 'a venda teve cancelamento, devolução ou estorno',
  parceria: 'a venda tem cota de parceiro',
  virada_de_ano: 'a receita é de um ano e o recebimento de outro',
};

/**
 * RETENCOES-FONTE item 25 (P1, dono 24/12/2026: "Preencher e confirmar") — o que as notas dizem × o que está fora do DAS, as notas
 * que o sistema não soma e o que ele não sabe. Usado na segregação e no registro do DAS.
 */
export function SimplesIssRetidoResumo({ iss, children }: { iss: SimplesIssRetido; children?: ReactNode }) {
  const { t } = useAccountingT();
  return (
    <div data-testid="iss-retido" className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
      <p className="font-semibold">{t('simples.issRetido.titulo', 'Receita com ISS retido pelo cliente')}</p>
      <dl className="grid grid-cols-2 gap-2">
        <div>
          <dt>{t('simples.issRetido.calculado', 'Pelas notas do mês')}</dt>
          <dd className="font-mono text-neutral-100">{formatCents(iss.calculadoCents)}</dd>
        </div>
        <div>
          <dt>{t('simples.issRetido.declarado', 'Fora do DAS agora')}</dt>
          <dd className="font-mono text-neutral-100">{formatCents(iss.declaradoCents)}</dd>
        </div>
      </dl>
      {iss.notasSomadas.length > 0 && (
        <div>
          <p>{t('simples.issRetido.somadas', 'Notas no cálculo:')}</p>
          <ul className="max-h-40 list-disc overflow-y-auto pl-4">
            {iss.notasSomadas.map((n) => (
              <li key={n.documentId}>
                {t('simples.issRetido.nota', 'Nota')} {n.numero ?? '—'}, {formatCents(n.valorCents)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {iss.conferir.length > 0 && (
        <div>
          <p>{t('simples.issRetido.conferir', 'Notas fora do cálculo, para conferir:')}</p>
          <ul className="list-disc pl-4">
            {iss.conferir.map((n) => (
              <li key={n.documentId}>
                {t('simples.issRetido.nota', 'Nota')} {n.numero ?? '—'}, {formatCents(n.valorCents)}: {t(`simples.issRetido.motivo.${n.motivo}`, MOTIVO[n.motivo])}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>
        {t('simples.issRetido.aviso', 'O sistema sabe que a nota saiu com retenção, mas não sabe se o cliente recolheu o ISS. Confira o comprovante antes de tirar o valor do DAS.')}
      </p>
      {children}
    </div>
  );
}

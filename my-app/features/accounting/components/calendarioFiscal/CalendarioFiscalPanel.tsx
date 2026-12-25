import { useMemo, useState } from 'react';
import { FiRefreshCw } from 'react-icons/fi';
import { Modal } from '../../../../components/ui/Modal';
import { StandardPagination } from '../../../dashboard/public/StandardPagination';
import { useCalendarioFiscal } from '../../hooks/useCalendarioFiscal';
import { scopeToday } from '../../lib/formatDate';
import type { AbaDestino } from '../../lib/paises/br/obrigacoes';
import { useAccountingT } from '../../lib/useAccountingT';
import { Field, inputClass } from '../spedFormParts';
import { ConfiguracoesDoAno } from './ConfiguracoesDoAno';
import type { ApurarPedido } from '../TaxAssessmentPanel';
import { ObrigacaoAcoes } from './ObrigacaoAcoes';
import { ObrigacaoDetalhe } from './ObrigacaoDetalhe';
import { ObrigacoesTabela } from './ObrigacoesTabela';

const POR_PAGINA = 50;
const fechada = (state: string) => state === 'COMPLETED' || state === 'WAIVED';
const FILTROS = {
  open: ['A fazer', (s: string) => !fechada(s)],
  closed: ['Concluídas e dispensadas', fechada],
  all: ['Todas', () => true],
} as const;
type Filtro = keyof typeof FILTROS;

const NAO_COPIADOS = [
  ['bookNumber', 'Número de ordem do livro da ECD'],
  ['ecfReceipt', 'Recibo e trava da ECF'],
  ['priorRevenue', 'Receita total do ano anterior'],
  ['trackingSince', 'Mês de início do acompanhamento'],
] as const;

/** Virada do ano (item 2.9/2.10): sem perfil no ano e com perfil no anterior. Sem `onCopiar` = só o aviso. */
function FaixaViradaDoAno({ ano, ocupado, onCopiar }: { ano: number; ocupado: boolean; onCopiar?: () => void }) {
  const { t } = useAccountingT();
  const [confirmando, setConfirmando] = useState(false);
  const anos = { ano: String(ano), anterior: String(ano - 1) };
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-800/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
      <span>{t('taxObligations.rollover.banner', 'Não há perfil fiscal de {{ano}}: os prazos seguem o regime de {{anterior}} e nada é calculado.', anos)}</span>
      {onCopiar && (
        <button type="button" disabled={ocupado} onClick={() => setConfirmando(true)} className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-50">
          {t('taxObligations.rollover.copy', 'Copiar o perfil de {{anterior}}', anos)}
        </button>
      )}
      <Modal isOpen={confirmando} onClose={() => setConfirmando(false)} title={t('taxObligations.rollover.copy', 'Copiar o perfil de {{anterior}}', anos)} subtitle={null}>
        <div className="p-6">
          <p className="mb-2 text-sm text-neutral-300">{t('taxObligations.rollover.notCopied', 'Não vão junto para {{ano}}:', anos)}</p>
          <ul className="mb-4 list-disc pl-5 text-sm text-neutral-400">
            {NAO_COPIADOS.map(([chave, texto]) => <li key={chave}>{t(`taxObligations.rollover.item.${chave}`, texto)}</li>)}
          </ul>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmando(false)} className="rounded-xl border border-neutral-700 px-4 py-2 text-sm text-neutral-300">
              {t('taxObligations.rollover.cancel', 'Cancelar')}
            </button>
            <button type="button" onClick={() => { setConfirmando(false); onCopiar?.(); }} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              {t('taxObligations.rollover.confirm', 'Copiar')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/** Aba "Calendário fiscal" (FE-INCR-AGENDA-FISCAL PR-2). Não calcula prazo: usa o que o servidor manda. */
export function CalendarioFiscalPanel({ unitId, units, onIrPara }: {
  unitId: string;
  units: { id: string; label: string }[];
  onIrPara: (aba: AbaDestino, ano: number, apurar?: ApurarPedido) => void;
}) {
  const { t } = useAccountingT();
  const [ano, setAno] = useState(() => Number(scopeToday().slice(0, 4)));
  const [anoTexto, setAnoTexto] = useState(() => String(ano));
  const [filtro, setFiltro] = useState<Filtro>('open');
  const [pagina, setPagina] = useState(1);
  const [aberta, setAberta] = useState<string | null>(null);
  const { dados, aviso, podeEscrever, ocupado, atualizar, copiarPerfil, erroAcao, salvarConfiguracoes, marcar, desfazer, recalcular, informar, limparErro } = useCalendarioFiscal(unitId, ano);

  const ordenadas = useMemo(() => [...(dados?.obrigacoes ?? [])].sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [dados]);
  const filtradas = ordenadas.filter((o) => FILTROS[filtro][1](o.state));
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const atual = Math.min(pagina, paginas);
  const emAberto = ordenadas.filter((o) => !fechada(o.state));
  const detalhe = ordenadas.find((o) => o.id === aberta);

  function trocarAno(texto: string) {
    setAnoTexto(texto);
    const n = Number(texto);
    if (!/^\d{4}$/.test(texto) || n < 2000 || n > 2100) return;
    setAno(n);
    setPagina(1);
    setAberta(null);
  }

  // O servidor monta o ano corrente e o anterior (e os que já acompanha): fora deles, "Atualizar agora" não cria nada.
  const anoAtual = Number(scopeToday().slice(0, 4));
  const vazio = !dados || dados.erro || filtradas.length > 0
    ? null
    : ordenadas.length > 0
      ? t('taxObligations.empty.filter', 'Nenhuma obrigação neste filtro.')
      : dados.perfil === null
        ? t('taxObligations.empty.noProfile', 'Não há perfil fiscal de {{ano}}, e ainda não há obrigações deste ano.', { ano: String(ano) })
        : ano > anoAtual
          ? t('taxObligations.empty.future', 'O calendário de {{ano}} é montado quando o ano começar.', { ano: String(ano) })
          : ano < anoAtual - 1
            ? t('taxObligations.empty.past', 'O sistema não acompanhou as obrigações de {{ano}}.', { ano: String(ano) })
            : t('taxObligations.empty.notBuilt', 'O calendário de {{ano}} ainda não foi montado. Use Atualizar agora.', { ano: String(ano) });

  return (
    <section className="rounded-2xl border border-neutral-800 bg-neutral-900/50 p-5" data-testid="calendario-fiscal">
      <h3 className="mb-1 text-sm font-semibold text-neutral-200">{t('view.tabs.calendarioFiscal', 'Calendário fiscal')}</h3>
      <p className="mb-4 text-xs text-neutral-500">{t('taxObligations.subtitle', 'O que a empresa entrega ou paga no ano, com o prazo e o que falta em cada obrigação.')}</p>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label={t('taxObligations.year', 'Ano')}>
          <input type="number" value={anoTexto} onChange={(e) => trocarAno(e.target.value)} className={inputClass} />
        </Field>
        <Field label={t('taxObligations.filter.label', 'Mostrar')}>
          <select
            value={filtro}
            onChange={(e) => { setFiltro(e.target.value as Filtro); setPagina(1); }} // atalho: o <select> só tem as chaves de FILTROS
            className={inputClass}
          >
            {Object.entries(FILTROS).map(([id, [rotulo]]) => <option key={id} value={id}>{t(`taxObligations.filter.${id}`, rotulo)}</option>)}
          </select>
        </Field>
        {dados && (
          <p className="pb-2 text-xs text-neutral-400">
            <span className="mr-3 text-red-300">{t('taxObligations.count.overdue', 'Vencidas: {{n}}', { n: String(emAberto.filter((o) => o.dueStatus === 'OVERDUE').length) })}</span>
            <span className="text-amber-300">{t('taxObligations.count.dueSoon', 'Vencem em breve: {{n}}', { n: String(emAberto.filter((o) => o.dueStatus === 'DUE_SOON').length) })}</span>
          </p>
        )}
        {podeEscrever && (
          <button type="button" onClick={() => void atualizar()} disabled={ocupado} aria-busy={ocupado} className="ml-auto inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
            <FiRefreshCw size={14} className={ocupado ? 'animate-spin' : ''} />
            {ocupado ? t('taxObligations.run.busy', 'Atualizando…') : t('taxObligations.run.now', 'Atualizar agora')}
          </button>
        )}
      </div>

      {aviso?.erro && <div role="alert" className="mb-3 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{aviso.texto}</div>}
      {aviso && !aviso.erro && (
        <div role="status" className="mb-3 rounded-xl border border-emerald-900/50 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-300">
          {aviso.salvo && <span className="mr-1 font-semibold">{t('taxObligations.config.saved', 'Configurações salvas.')}</span>}
          {t('taxObligations.run.summary', 'Atualizado. Novas: {{materialized}}, prévias: {{previews}}, confirmadas: {{confirmed}}, arquivos: {{files}}, concluídas: {{completed}}, aguardando: {{awaiting}}, sem mudança: {{unchanged}}.',
            Object.fromEntries(Object.entries(aviso.resumo).map(([k, v]) => [k, String(v)])))}
          {aviso.resumo.failures > 0 && <span className="ml-1 text-amber-300">{t('taxObligations.run.failures', 'Falhas: {{n}}. Serão tentadas na próxima passada.', { n: String(aviso.resumo.failures) })}</span>}
        </div>
      )}
      {/* Erro de ação cujo detalhe já foi fechado. */}
      {erroAcao && erroAcao.id !== detalhe?.id && <div role="alert" className="mb-3 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{erroAcao.texto}</div>}
      {dados?.erro && <div role="alert" className="mb-3 rounded-xl border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300">{dados.erro}</div>}
      {dados?.temAnterior && <FaixaViradaDoAno ano={ano} ocupado={ocupado} onCopiar={podeEscrever ? () => void copiarPerfil() : undefined} />}

      {dados && dados.perfil !== undefined && (
        <ConfiguracoesDoAno
          key={dados.chave}
          ano={ano}
          unitId={unitId}
          perfil={dados.perfil}
          obrigacoes={dados.obrigacoes}
          units={units}
          podeEscrever={podeEscrever}
          ocupado={ocupado}
          onSalvar={salvarConfiguracoes}
        />
      )}

      {!dados && <div className="py-6 text-center text-sm text-neutral-500">{t('taxObligations.loading', 'Carregando…')}</div>}
      {vazio && <div className="py-6 text-center text-sm text-neutral-500">{vazio}</div>}
      {filtradas.length > 0 && (
        <>
          <ObrigacoesTabela itens={filtradas.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA)} onAbrir={(id) => { limparErro(); setAberta(id); }} />
          <StandardPagination currentPage={atual} totalPages={paginas} totalItems={filtradas.length} itemsPerPage={POR_PAGINA} onPageChange={setPagina} />
        </>
      )}
      {detalhe && (
        <ObrigacaoDetalhe obrigacao={detalhe} onFechar={() => { limparErro(); setAberta(null); }} onIrPara={(aba) => onIrPara(aba, ano)}>
          <ObrigacaoAcoes
            key={detalhe.id}
            obrigacao={detalhe}
            erro={erroAcao?.id === detalhe.id ? erroAcao.texto : null}
            podeEscrever={podeEscrever}
            ocupado={ocupado}
            onMarcar={(marca) => marcar(detalhe.id, marca)}
            onDesfazer={() => desfazer(detalhe.id)}
            onRecalcular={() => recalcular(detalhe.id)}
            onInformar={(entrada) => informar(detalhe.id, entrada)}
            onConferir={(pedido) => onIrPara('apuracao', ano, pedido)}
            onIrPara={(aba) => onIrPara(aba, ano)}
          />
        </ObrigacaoDetalhe>
      )}
    </section>
  );
}

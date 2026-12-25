import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FiAlertTriangle } from 'react-icons/fi';
import { Modal } from '../../../components/ui/Modal';
import { taxAssessmentsService, type TaxAssessment, type TributoApuracao } from '../../../lib/services/taxAssessments.service';
import { companyFiscalProfileService, type CompanyFiscalProfileView } from '../../../lib/services/companyFiscalProfile.service';
import { TRIBUTOS_GRADE, formatCentsStr, montarGrade, type CelulaTributo } from '../lib/taxAssessmentGrid';
import { resolveError } from '../lib/resolveError';
import { useLatestCallback } from '../../../lib/hooks/useLatestRequest';
import { formatScopeDateBR, formatScopeDateTimeBR } from '../../dashboard/shared/utils/formatters';
import { useAccountingT } from '../lib/useAccountingT';
import { SimplesApuracaoPanel } from './SimplesApuracaoPanel';
import { ApuracaoIrpjCsllModal } from './apuracao/ApuracaoIrpjCsllModal';
import { ApurarPeriodo } from './apuracao/ApurarPeriodo';
import { TRIBUTOS_LUCRO, periodosDaForma, type EntradaIrpjCsll, type PeriodoApuracao } from './apuracao/entradaIrpjCsll';

/** Um período de IRPJ/CSLL a apurar; `entrada` é o que já foi informado no calendário fiscal. */
export interface ApurarPedido {
  periodo: PeriodoApuracao;
  entrada: EntradaIrpjCsll | null;
}

interface Props {
  unitId: string;
  /** Ano em que a aba abre (atalho do calendário fiscal); ausente = o corrente. */
  anoInicial?: number;
  /** "Conferir e confirmar" do calendário fiscal: a aba já abre apurando este período. */
  apurarInicial?: ApurarPedido;
  /** FE-INCR-SIMPLES item 8: atalho do detalhe MEI para o enquadramento no perfil fiscal do ano. */
  onIrParaEnquadramentoMei?: (ano: number) => void;
}

type PerfilDoAno = { status: 'loading' } | { status: 'ok'; ano: number; view: CompanyFiscalProfileView | null } | { status: 'error'; message: string };
const ehSimplesOuMei = (v: CompanyFiscalProfileView): v is CompanyFiscalProfileView & { regime: 'SIMPLES' | 'MEI' } =>
  v.regime === 'SIMPLES' || v.regime === 'MEI';

/**
 * Aba "Apuração" (FE-INCR-TAX-ASSESSMENT PR-1 — BRIEF §1 itens 1–4 e 7; F-1 a, F-3 a, F-5 a). Leitura da grade do
 * ano (X7 + X8), detalhe com memória/snapshot/histórico, `avisoParametroLegal` nas vivas e nas substituídas e o
 * reconcile da provisão pendente. Prévia, confirmação e substituição de IRPJ/CSLL em `apuracao/` (PR-2); as de PIS/Cofins
 * (PR-3) e o MIT (PR-5) ficam fora.
 * FE-INCR-SIMPLES PR-A item 1 (P4-1 a): o regime do perfil fiscal do ANO decide a grade — SIMPLES/MEI vão para o
 * `SimplesApuracaoPanel` sem chamar o X7/X8; PRESUMIDO/REAL seguem nesta grade; sem perfil, só o aviso.
 * `<table>` + `Modal` (o `GenericTable` é do DynamicTable — mesmo precedente do `LegalParametersPanel`).
 */
export function TaxAssessmentPanel({ unitId, anoInicial, apurarInicial, onIrParaEnquadramentoMei }: Props) {
  const { t, tRef } = useAccountingT();
  const [ano, setAno] = useState(() => anoInicial ?? new Date().getFullYear());
  // I-2: o texto digitado é local; o ano só é aplicado quando válido (4 dígitos, 2000–2100).
  const [anoTexto, setAnoTexto] = useState(() => String(anoInicial ?? new Date().getFullYear()));
  const [linhas, setLinhas] = useState<TaxAssessment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [celula, setCelula] = useState<{ periodo: string; tributo: TributoApuracao } | null>(null);
  const [detalhe, setDetalhe] = useState<TaxAssessment | null>(null);
  const [detalheError, setDetalheError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [apurando, setApurando] = useState<ApurarPedido | null>(apurarInicial ?? null);
  const [confirmado, setConfirmado] = useState<string | null>(null);
  // I-1 / M-3: só a última requisição de cada tipo aplica a resposta (as anteriores chegam fora de ordem e são descartadas).
  const listaReq = useRef(0);
  const detalheReq = useRef(0);
  const perfilReq = useRef(0);
  const [perfil, setPerfil] = useState<PerfilDoAno>({ status: 'loading' });
  // O ano cuja lista X7/X8 já chegou: antes disso a grade mostra "carregando", nunca "nenhuma apuração" (o efeito que
  // chama a lista roda depois do render em que o perfil PRESUMIDO/REAL chega).
  const [listaDoAno, setListaDoAno] = useState<number | null>(null);

  // Troca de ano/unidade: o perfil volta a "carregando" já no render; o effect só busca.
  const recortePerfil = JSON.stringify([unitId, ano]);
  const [recortePerfilVisto, setRecortePerfilVisto] = useState<string | null>(null);
  if (recortePerfilVisto !== recortePerfil) {
    setRecortePerfilVisto(recortePerfil);
    setPerfil({ status: 'loading' });
    if (recortePerfilVisto !== null) {
      setApurando(null);
      setConfirmado(null);
    }
  }

  useEffect(() => {
    const req = ++perfilReq.current;
    companyFiscalProfileService.get(ano, unitId).then(
      (view) => { if (req === perfilReq.current) setPerfil({ status: 'ok', ano, view }); },
      (err: unknown) => {
        if (req === perfilReq.current) setPerfil({ status: 'error', message: resolveError(err, tRef.current('simples.error.perfil', 'Erro ao carregar o perfil fiscal do ano.')) });
      },
    );
  }, [unitId, ano, tRef]);

  // O perfil de outro ano (troca de ano com o GET em voo) conta como carregando: nada de X7/X8 com o regime velho.
  const perfilDoAno: PerfilDoAno = perfil.status === 'ok' && perfil.ano !== ano ? { status: 'loading' } : perfil;
  const regimeX7 = perfilDoAno.status === 'ok' && perfilDoAno.view !== null && !ehSimplesOuMei(perfilDoAno.view);

  const buscar = useCallback(() => {
    const req = ++listaReq.current;
    return taxAssessmentsService
      .list({ unitId, anoCalendario: ano })
      .then((r) => {
        if (req === listaReq.current) {
          setLinhas(r);
          setListaDoAno(ano);
        }
      })
      .catch((err: unknown) => {
        if (req === listaReq.current) {
          setError(resolveError(err, tRef.current('taxAssessment.error.load', 'Erro ao carregar as apurações.')));
          setListaDoAno(ano);
        }
      })
      .finally(() => {
        if (req === listaReq.current) setLoading(false);
      });
  }, [unitId, ano, tRef]);

  const recorteLista = regimeX7 ? JSON.stringify([unitId, ano]) : null;
  const [recorteListaVisto, setRecorteListaVisto] = useState<string | null>(null);
  if (recorteListaVisto !== recorteLista) {
    setRecorteListaVisto(recorteLista);
    if (recorteLista !== null) {
      setLoading(true);
      setError(null);
    }
  }

  useEffect(() => { if (regimeX7) void buscar(); }, [buscar, regimeX7]);

  // Recarga depois do reconcile: sempre o recorte da tela AGORA; sem grade X7 na tela não há o que recarregar.
  const recarregar = useLatestCallback(async () => {
    if (!regimeX7) return;
    setLoading(true);
    setError(null);
    await buscar();
  });

  const grade = useMemo(() => montarGrade(linhas), [linhas]);
  const aberta: CelulaTributo | undefined = celula ? grade.find((g) => g.periodo === celula.periodo)?.tributos[celula.tributo] : undefined;

  // IRPJ/CSLL do período em apuração: as vivas que a confirmação substitui e o que cai junto com elas.
  const periodos = periodosDaForma(regimeX7 && perfilDoAno.view ? perfilDoAno.view.formaApuracaoIrpjCsll : null);
  const vivasDe = (p: string) => TRIBUTOS_LUCRO.flatMap((tr) => {
    const atual = grade.find((g) => g.periodo === p)?.tributos[tr]?.atual;
    return atual?.status === 'CONFIRMED' ? [atual] : [];
  });
  const ultimaEntrada = apurando && (grade.find((g) => g.periodo === apurando.periodo)?.tributos.IRPJ?.atual.entradaInformada as EntradaIrpjCsll | null | undefined);

  const abrirVersao = useCallback(async (id: string) => {
    const req = ++detalheReq.current;
    setDetalheError(null);
    try {
      const v = await taxAssessmentsService.get(id, { unitId });
      if (req === detalheReq.current) setDetalhe(v);
    } catch (err: unknown) {
      if (req !== detalheReq.current) return;
      setDetalhe(null);
      setDetalheError(resolveError(err, tRef.current('taxAssessment.error.detail', 'Erro ao carregar o detalhe.')));
    }
  }, [unitId, tRef]);

  function abrirCelula(periodo: string, tributo: TributoApuracao, c: CelulaTributo) {
    setCelula({ periodo, tributo });
    setDetalhe(null);
    void abrirVersao(c.atual.id);
  }

  async function reconciliar(id: string) {
    setBusy(true);
    setDetalheError(null);
    try {
      const v = await taxAssessmentsService.reconcileProvisao(id, { unitId });
      detalheReq.current += 1;
      setDetalhe(v);
      await recarregar();
    } catch (err: unknown) {
      setDetalheError(resolveError(err, tRef.current('taxAssessment.error.reconcile', 'Não foi possível reconciliar a provisão.')));
    } finally {
      setBusy(false);
    }
  }

  const th = 'px-3 py-2.5 font-medium';
  const td = 'px-3 py-2';
  const smallBtn =
    'inline-flex items-center gap-1 rounded-xl border border-neutral-700 bg-neutral-800 px-2.5 py-1 text-xs font-medium text-neutral-300 transition-colors hover:bg-neutral-700 disabled:opacity-50';
  const statusTexto = (s: TaxAssessment['status']) =>
    s === 'CONFIRMED' ? t('taxAssessment.status.CONFIRMED', 'Confirmada') : t('taxAssessment.status.SUPERSEDED', 'Substituída');
  const seloAviso = (
    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-1.5 py-0.5 text-[11px] font-medium text-amber-300">
      <FiAlertTriangle size={11} />
      {t('taxAssessment.badge.aviso', 'Parâmetro legal')}
    </span>
  );
  const seloPendente = (
    <span className="rounded-lg bg-sky-500/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-300">
      {t('taxAssessment.badge.pendente', 'Provisão pendente')}
    </span>
  );

  return (
    <div className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-neutral-100">{t('taxAssessment.title', 'Apuração de tributos')}</h2>
        <label className="flex items-center gap-2 text-sm text-neutral-400">
          {t('taxAssessment.ano', 'Ano-calendário')}
          <input
            type="number"
            aria-label={t('taxAssessment.ano', 'Ano-calendário')}
            value={anoTexto}
            min={2000}
            max={2100}
            onChange={(e) => {
              const v = e.target.value;
              setAnoTexto(v);
              const n = Number(v);
              if (/^\d{4}$/.test(v) && n >= 2000 && n <= 2100) setAno(n);
            }}
            data-own-style
            className="w-24 rounded-xl border border-neutral-700 bg-neutral-800 px-2 py-1 text-neutral-100"
          />
        </label>
      </div>

      {regimeX7 && error && <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}

      {confirmado && (
        <div role="status" className="mb-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          {t('taxAssessment.apurar.confirmada', 'Apuração confirmada:')} <span className="font-mono">{confirmado}</span>
        </div>
      )}
      {regimeX7 && !loading && !error && listaDoAno === ano && (
        <ApurarPeriodo
          key={`${unitId}-${ano}`} periodos={periodos} grade={grade}
          onApurar={(periodo) => { setConfirmado(null); setApurando({ periodo, entrada: null }); }}
        />
      )}

      {perfilDoAno.status === 'loading' ? (
        <div className="py-8 text-center text-sm text-neutral-500">{t('taxAssessment.loading', 'Carregando…')}</div>
      ) : perfilDoAno.status === 'error' ? (
        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{perfilDoAno.message}</div>
      ) : perfilDoAno.view === null ? (
        <div role="status" data-testid="sem-perfil-ano" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          {t('simples.semPerfilAno', 'Perfil fiscal de {{ano}} não cadastrado: cadastre o perfil fiscal do ano para apurar os tributos.', { ano: String(ano) })}
        </div>
      ) : ehSimplesOuMei(perfilDoAno.view) ? (
        <SimplesApuracaoPanel unitId={unitId} ano={ano} perfil={perfilDoAno.view} onIrParaEnquadramentoMei={onIrParaEnquadramentoMei} />
      ) : loading || listaDoAno !== ano ? (
        <div className="py-8 text-center text-sm text-neutral-500">{t('taxAssessment.loading', 'Carregando…')}</div>
      ) : grade.length === 0 ? (
        <div className="py-8 text-center text-sm text-neutral-500">{t('taxAssessment.empty', 'Nenhuma apuração gravada neste ano.')}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-neutral-800 text-xs uppercase tracking-wide text-neutral-500">
              <tr>
                <th className={th}>{t('taxAssessment.col.periodo', 'Período')}</th>
                {TRIBUTOS_GRADE.map((tr) => <th key={tr} className={th}>{tr}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800">
              {grade.map((g) => (
                <tr key={g.periodo} data-testid={`linha-${g.periodo}`}>
                  <td className={`${td} font-mono text-neutral-200`}>{g.periodo}</td>
                  {TRIBUTOS_GRADE.map((tr) => {
                    const c = g.tributos[tr];
                    return (
                      <td key={tr} className={td} data-testid={`celula-${g.periodo}-${tr}`}>
                        {c ? (
                          <button type="button" onClick={() => abrirCelula(g.periodo, tr, c)} className="flex flex-col items-start gap-1 text-left hover:opacity-80">
                            <span className="font-mono text-neutral-100">{formatCentsStr(c.atual.aPagarCents)}</span>
                            <span className="text-xs text-neutral-400">{statusTexto(c.atual.status)}</span>
                            {c.pendente && seloPendente}
                            {c.aviso && seloAviso}
                          </button>
                        ) : (
                          <span className="text-neutral-600">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Segue aberto na recarga depois de uma confirmação recusada (`loading`): o que a pessoa digitou não se perde. */}
      {apurando && regimeX7 && listaDoAno === ano && (
        <ApuracaoIrpjCsllModal
          key={`${unitId}-${ano}-${apurando.periodo}`}
          unitId={unitId} ano={ano} periodo={apurando.periodo}
          vivas={vivasDe(apurando.periodo)}
          seguintes={periodos.slice(periodos.indexOf(apurando.periodo) + 1).filter((p) => vivasDe(p).length > 0)}
          entradaInicial={apurando.entrada ?? ultimaEntrada}
          reaproveitada={!apurando.entrada && !!ultimaEntrada}
          onClose={() => setApurando(null)}
          onConfirmada={() => { setApurando(null); setConfirmado(apurando.periodo); void recarregar(); }}
          onFalhaAoConfirmar={() => void recarregar()}
        />
      )}

      <Modal
        isOpen={!!celula}
        onClose={() => { setCelula(null); setDetalhe(null); setDetalheError(null); }}
        title={celula ? `${celula.tributo} · ${celula.periodo} · ${ano}` : ''}
        themeColor="bg-emerald-600"
        maxWidth="max-w-3xl"
      >
        <div className="space-y-5 text-sm">
          {detalheError && <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-300">{detalheError}</div>}

          {detalhe && (
            <>
              {detalhe.avisoParametroLegal && (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-200">
                  <FiAlertTriangle className="mt-0.5 shrink-0" size={14} />
                  <span>{detalhe.avisoParametroLegal}</span>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-neutral-300">
                <dt className="text-neutral-500">{t('taxAssessment.detail.status', 'Situação')}</dt><dd>{statusTexto(detalhe.status)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.modo', 'Modo')}</dt><dd className="font-mono">{detalhe.modo}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.codigoReceita', 'Código de receita')}</dt><dd className="font-mono">{detalhe.codigoReceita}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.base', 'Base')}</dt><dd className="font-mono">{formatCentsStr(detalhe.baseCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.devido', 'Devido')}</dt><dd className="font-mono">{formatCentsStr(detalhe.devidoCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.deducoes', 'Deduções')}</dt><dd className="font-mono">{formatCentsStr(detalhe.deducoesCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.aPagar', 'A pagar')}</dt><dd className="font-mono">{formatCentsStr(detalhe.aPagarCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.saldoNegativo', 'Saldo negativo')}</dt><dd className="font-mono">{formatCentsStr(detalhe.saldoNegativoCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.diferencaPostergada', 'Diferença postergada')}</dt><dd className="font-mono">{formatCentsStr(detalhe.diferencaPostergadaCents)}</dd>
                <dt className="text-neutral-500">{t('taxAssessment.detail.confirmedAt', 'Confirmada em')}</dt><dd className="font-mono">{formatScopeDateTimeBR(detalhe.confirmedAt)}</dd>
              </dl>

              <section>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('taxAssessment.detail.snapshot', 'Snapshot dos parâmetros')}</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-neutral-300">
                  <dt className="text-neutral-500">{t('taxAssessment.detail.tabelaVersao', 'Versão da tabela')}</dt><dd className="font-mono">{detalhe.tabelaVersao}</dd>
                  <dt className="text-neutral-500">{t('taxAssessment.detail.parametrosSha256', 'Hash dos parâmetros (SHA-256)')}</dt>
                  <dd className="break-all font-mono">{detalhe.parametrosSha256 ?? t('taxAssessment.detail.semSnapshot', '— (anterior ao snapshot)')}</dd>
                </dl>
              </section>

              <section>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('taxAssessment.detail.memoria', 'Memória de cálculo')}</h3>
                <table className="w-full text-left text-xs">
                  <thead className="text-neutral-500">
                    <tr>
                      <th className="py-1 pr-2 font-medium">{t('taxAssessment.memoria.codigo', 'Código')}</th>
                      <th className="py-1 pr-2 font-medium">{t('taxAssessment.memoria.descricao', 'Descrição')}</th>
                      <th className="py-1 pr-2 font-medium">{t('taxAssessment.memoria.valor', 'Valor')}</th>
                      <th className="py-1 font-medium">{t('taxAssessment.memoria.fonte', 'Fonte')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-300">
                    {detalhe.memoria.map((m, i) => (
                      <tr key={`${m.codigo}-${i}`}>
                        <td className="py-1 pr-2 font-mono">{m.codigo}</td>
                        <td className="py-1 pr-2">{m.descricao}</td>
                        <td className="py-1 pr-2 font-mono">{formatCentsStr(m.valorCents)}</td>
                        <td className="py-1 text-neutral-400">{m.fonte}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </>
          )}

          {aberta && (
            <section>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{t('taxAssessment.detail.historico', 'Histórico de versões')}</h3>
              <ul className="space-y-2">
                {aberta.versoes.map((v) => (
                  <li key={v.id} data-testid={`versao-${v.id}`} className="rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button type="button" onClick={() => void abrirVersao(v.id)} className="text-left text-neutral-200 hover:underline">
                        <span className="font-mono">{formatScopeDateBR(v.confirmedAt)}</span> · {statusTexto(v.status)} · <span className="font-mono">{formatCentsStr(v.aPagarCents)}</span>
                        {v.supersedesId && <span className="text-neutral-500"> · {t('taxAssessment.detail.substitui', 'substitui')} {v.supersedesId}</span>}
                      </button>
                      <div className="flex items-center gap-2">
                        {v.avisoParametroLegal && seloAviso}
                        {v.provisaoPendente && (
                          <button type="button" disabled={busy} onClick={() => void reconciliar(v.id)} className={smallBtn}>
                            {t('taxAssessment.reconcile', 'Reconciliar provisão')}
                          </button>
                        )}
                      </div>
                    </div>
                    {v.avisoParametroLegal && <p className="mt-1 text-xs text-amber-200">{v.avisoParametroLegal}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </Modal>
    </div>
  );
}

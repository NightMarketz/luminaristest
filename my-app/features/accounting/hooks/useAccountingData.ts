import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccountingT } from '../lib/useAccountingT';
import { useLatestCallback, useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { DynamicTableService } from '../../../lib/services/dynamic-table.service';
import { accountingService } from '../../../lib/services/accounting.service';
import type { TrialBalanceReport } from '../../../lib/services/accounting.service';
import type { GovernanceScope } from '../governance/GovernanceScope';

export interface UnitOption {
  id: string;
  label: string;
}

interface TableMetaLike {
  id?: unknown;
  name?: unknown;
  internalName?: unknown;
}
interface RowLike {
  id?: unknown;
  data?: Record<string, unknown>;
}

/**
 * Loads the units the user can keep books for, plus the trial balance for the
 * currently-selected unit. Units come from the `units` DynamicTable (the only
 * coupling to DynamicTable — the accounting data itself is first-class Prisma).
 */
export function useAccountingData(governance?: GovernanceScope) {
  // Modo cliente (F-FE-GOV-1 b): `getTrialBalance` não é um dos 9 handlers do F-GOV-7 — resolveria o escopo do
  // PRÓPRIO contador. Sem balancete aqui; as unidades próprias seguem carregando (o "Meus livros" volta a elas).
  const delegated = !!governance;
  // Só `tRef` aqui: este hook não renderiza nada — todo uso de `t` está dentro de
  // efeito/callback, e é exatamente aí que a identidade instável morde
  // (ver `../lib/useAccountingT`).
  const { tRef } = useAccountingT();
  const [units, setUnits] = useState<UnitOption[]>([]);
  const [unitId, setUnitId] = useState<string>('');
  const [report, setReport] = useState<TrialBalanceReport | null>(null);
  const [loadingUnits, setLoadingUnits] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Desmonte: descarta a resposta de uma busca de unidades que volta depois (o antigo `active` do efeito).
  const mountedRef = useRef(true);
  // A última busca de unidades falhou? Só o banner usa (retry); o `reload` dos painéis nunca busca unidades.
  const [unitsFailed, setUnitsFailed] = useState(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Só grava estado depois da resposta: o efeito de montagem parte de `loadingUnits` ligado e sem erro.
  const fetchUnits = useCallback((): Promise<void> => {
    const fail = () => {
      if (!mountedRef.current) return;
      setUnitsFailed(true);
      setError(tRef.current('view.error.units', 'Falha ao carregar as unidades.'));
      setLoadingUnits(false);
    };
    return Promise.resolve()
      .then(() => DynamicTableService.getTables())
      .then((tables) => {
        const list: TableMetaLike[] = Array.isArray(tables?.data) ? (tables.data as TableMetaLike[]) : [];
        const unitsTable =
          list.find((t) => t.internalName === 'units') ??
          list.find((t) => /unidade|units/i.test(String(t.name ?? '')));
        if (!unitsTable?.id) {
          if (mountedRef.current) {
            setUnits([]);
            setLoadingUnits(false);
          }
          return undefined;
        }
        return DynamicTableService.getTableData(String(unitsTable.id)).then((rows) => {
          const data: RowLike[] = Array.isArray(rows?.data) ? (rows.data as RowLike[]) : [];
          const opts: UnitOption[] = data.map((r) => ({
            id: String(r.id),
            label: String(r?.data?.name ?? r?.data?.fantasyName ?? r?.data?.companyName ?? r.id),
          }));
          if (mountedRef.current) {
            setUnits(opts);
            setUnitId(opts[0]?.id ?? '');
            setLoadingUnits(false);
          }
        });
      })
      .catch(fail);
  }, [tRef]);

  const loadUnits = useCallback(() => {
    setLoadingUnits(true);
    setError(null);
    setUnitsFailed(false);
    return fetchUnits();
  }, [fetchUnits]);

  // Sem `t` nas deps: carrega as unidades UMA vez. Com `t` o efeito re-disparava a cada render sob i18next
  // não-inicializado.
  useEffect(() => {
    void fetchUnits();
  }, [fetchUnits]);

  // Só a resposta do último pedido vale: a da unidade anterior, chegando depois, é descartada.
  const begin = useLatestRequest();
  const fetchReport = useCallback((uid: string): Promise<void> => {
    const isCurrent = begin();
    if (!uid || delegated) {
      return Promise.resolve().then(() => {
        if (!isCurrent()) return;
        setReport(null);
        setLoadingReport(false);
      });
    }
    return Promise.resolve(accountingService.getTrialBalance({ unitId: uid }))
      .then((r) => {
        if (isCurrent()) setReport(r);
      })
      .catch(() => {
        if (!isCurrent()) return;
        setError(tRef.current('view.error.report', 'Falha ao carregar o balancete.'));
        setReport(null);
      })
      .finally(() => {
        if (isCurrent()) setLoadingReport(false);
      });
  }, [begin, tRef, delegated]);

  // Outro recorte: liga o "carregando" e limpa o erro no render, antes do efeito buscar.
  const reportKey = unitId && !delegated ? unitId : '';
  const [seenReportKey, setSeenReportKey] = useState('');
  if (seenReportKey !== reportKey) {
    setSeenReportKey(reportKey);
    setLoadingReport(reportKey !== '');
    if (reportKey !== '') setError(null);
  }

  useEffect(() => {
    if (unitId) void fetchReport(unitId);
  }, [unitId, fetchReport]);

  // Refaz o balancete. É também o onLedgerChange/onSuccess dos painéis e do modal: NUNCA busca unidades (religar
  // `loadingUnits` tira o livro do cliente da tela no modo contador e remonta os painéis — #1263, rodadas 2 e 3).
  // Estável: um painel que guardou o `reload` antes de um `await` recarrega a unidade de agora, não a do clique.
  const reload = useLatestCallback(() => {
    if (unitId && !delegated) {
      setLoadingReport(true);
      setError(null);
    }
    return fetchReport(unitId);
  });

  return {
    units,
    unitId,
    setUnitId,
    report,
    loadingUnits,
    loadingReport,
    error,
    unitsFailed,
    // Banner, falha ao carregar as unidades (`unitsFailed`): busca-as de novo.
    retryUnits: loadUnits,
    reload,
  };
}

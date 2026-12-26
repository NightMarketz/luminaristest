import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLatestRef } from '../../../../lib/hooks/useLatestRef';
import { useLatestRequest } from '../../../../lib/hooks/useLatestRequest';
import { DynamicTableService } from '../../../../lib/services/dynamic-table.service';
import { cadastroImportService as service } from '../../../../lib/services/cadastroImport.service';
import type {
  CadastroImportDuplicate, CadastroImportFormat, CadastroImportJob, CadastroImportKind, CadastroImportMode,
  CadastroImportNotice, CadastroImportRow, CadastroImportRowStatus,
} from '../../../../lib/services/cadastroImport.types';
import { useTableData } from '../shared/dynamic-tables.client';
import { toFailure, type AdjustmentFailure } from '../../category-views/inventory/lib/adjustmentText';

export const TEMPLATE_NAMES: Record<CadastroImportKind, string> = {
  IMPORT_CUSTOMERS: 'clientes', IMPORT_PRODUCTS: 'produtos', IMPORT_SERVICES: 'servicos', IMPORT_STOCK: 'estoque-inicial',
};

interface TableRef {
  id: string;
  name?: string;
  internalName?: string | null;
}

export interface ImportError {
  status?: number;
  code?: string;
  message?: string;
  details?: unknown;
}

/** O erro do `apiClient` e o do multipart são objetos com `status`; queda de rede não tem `status`. */
export function toImportError(raw: unknown): ImportError {
  const e = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const status = typeof e.status === 'number' ? e.status : undefined;
  const text = typeof e.error === 'string' ? e.error : e.message;
  return {
    status,
    code: typeof e.code === 'string' ? e.code : undefined,
    message: status !== undefined && typeof text === 'string' ? text : undefined,
    details: e.details,
  };
}

export const duplicateOf = (error: ImportError | null): CadastroImportDuplicate | null =>
  error?.code === 'FILE_ALREADY_IMPORTED' ? (error.details as CadastroImportDuplicate) : null;

export type ImportStep = 'upload' | 'preview' | 'result';
export type ImportWork = 'upload' | 'open' | 'commit' | 'undo' | 'discard';

interface History {
  items: CadastroImportJob[];
  total: number;
  page: number;
  loading: boolean;
  error: ImportError | null;
}

const EMPTY_HISTORY: History = { items: [], total: 0, page: 0, loading: true, error: null };

/**
 * Unidades da conta. O hook busca a tabela ele mesmo: nem toda tela passa a tabela de unidades (serviços recebe só
 * as dela).
 */
function useUnitsSource() {
  const [found, setFound] = useState<{ id: string; error: ImportError | null } | null>(null);
  const begin = useLatestRequest();
  const find = useCallback(() => {
    const isCurrent = begin();
    return Promise.resolve()
      .then(() => DynamicTableService.getTables())
      .then(
        (res) => {
          const list: TableRef[] = Array.isArray(res?.data) ? res.data : [];
          const table = list.find((t) => t.internalName === 'units')
            ?? list.find((t) => /^(unidades|units)$/i.test(t.name ?? ''));
          if (isCurrent()) setFound({ id: table?.id ?? '', error: null });
        },
        (raw: unknown) => {
          if (isCurrent()) setFound({ id: '', error: toImportError(raw) });
        },
      );
  }, [begin]);
  useEffect(() => {
    void find();
  }, [find]);
  const source = useTableData(found?.id ?? '');
  return {
    records: source.records,
    loading: !found || (!!found.id && !source.hasLoaded && !source.error),
    forbidden: source.forbidden || found?.error?.status === 403,
    failed: !!found?.error || !!source.error,
    retry: () => (found?.id ? source.refetch() : find()),
  };
}

export function useCadastroImport(kind: CadastroImportKind, onDataChanged: () => void, initialUnitId = '') {
  const unitsSource = useUnitsSource();
  const units = useMemo(
    () => unitsSource.records.map((r) => {
      const data = (r.data ?? {}) as Record<string, unknown>;
      return { id: String(r.id), name: String(data.name ?? data.fantasyName ?? r.id) };
    }),
    [unitsSource.records],
  );
  const [chosenUnitId, setChosenUnitId] = useState(initialUnitId);
  const unitId = chosenUnitId || units[0]?.id || '';

  const [step, setStep] = useState<ImportStep>('upload');
  const [work, setWork] = useState<ImportWork | null>(null);
  const [error, setError] = useState<ImportError | null>(null);
  const [job, setJob] = useState<CadastroImportJob | null>(null);
  /** A última operação do passo 3: é ela que "Continuar" retoma. */
  const [action, setAction] = useState<'commit' | 'undo'>('commit');
  const [fileWarnings, setFileWarnings] = useState<CadastroImportNotice[]>([]);
  const [rows, setRows] = useState<CadastroImportRow[] | null>(null);
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);
  /** Recusa do estorno de estoque: fica no diálogo da data, com os produtos. */
  const [undoFailure, setUndoFailure] = useState<AdjustmentFailure | null>(null);

  /** Muda ao trocar de unidade, voltar ao começo ou fechar: resposta de antes é descartada. */
  const session = useRef(0);
  const lock = useRef(false);
  const changed = useRef(false);
  const notifyRef = useLatestRef(onDataChanged);
  const flush = useCallback(() => {
    if (!changed.current) return;
    changed.current = false;
    notifyRef.current();
  }, [notifyRef]);
  useEffect(() => () => {
    session.current += 1;
    flush();
  }, [flush]);

  const beginHistory = useLatestRequest();
  // Cadeia de promises: o estado nunca é gravado direto do efeito que chama.
  const loadHistory = useCallback((page: number) => {
    const isCurrent = beginHistory();
    if (!unitId) return;
    void Promise.resolve()
      .then(() => {
        if (isCurrent()) setHistory((h) => ({ ...(page === 1 ? EMPTY_HISTORY : h), loading: true, error: null }));
        return service.listJobs(unitId, kind, page);
      })
      .then(
        (res) => {
          if (!isCurrent()) return;
          setHistory((h) => ({
            items: page === 1 ? res.items : [...h.items, ...res.items],
            total: res.total, page, loading: false, error: null,
          }));
        },
        (raw: unknown) => {
          if (isCurrent()) setHistory((h) => ({ ...h, loading: false, error: toImportError(raw) }));
        },
      );
  }, [beginHistory, unitId, kind]);
  useEffect(() => {
    if (step === 'upload') loadHistory(1);
  }, [step, loadHistory]);

  const reset = useCallback(() => {
    session.current += 1;
    lock.current = false;
    flush();
    setStep('upload');
    setWork(null);
    setError(null);
    setJob(null);
    setRows(null);
    setFileWarnings([]);
  }, [flush]);

  const changeUnit = useCallback((id: string) => {
    reset();
    setHistory(EMPTY_HISTORY);
    setChosenUnitId(id);
  }, [reset]);

  /** Um trabalho por vez; a resposta só vale se a sessão ainda é a mesma de quando começou. */
  const run = useCallback(async (kindOfWork: ImportWork, task: (alive: () => boolean) => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    const mine = session.current;
    const alive = () => mine === session.current;
    setWork(kindOfWork);
    setError(null);
    try {
      await task(alive);
    } catch (raw) {
      if (alive()) setError(toImportError(raw));
    } finally {
      if (alive()) {
        lock.current = false;
        setWork(null);
      }
    }
  }, []);

  const upload = useCallback((file: File, mode: CadastroImportMode, force: boolean, date?: string) =>
    run('upload', async (alive) => {
      const day: [] | [string] = date ? [date] : [];
      const res = await service.upload(unitId, file, kind, mode, force, ...day);
      const all = await service.listAllRows(unitId, res.job.id);
      if (!alive()) return;
      setJob(res.job);
      setFileWarnings(res.warnings);
      setRows(all);
      setStep('preview');
    }), [run, unitId, kind]);

  const openPrevious = useCallback((jobId: string) =>
    run('open', async (alive) => {
      const previous = await service.getJob(unitId, jobId);
      const all = await service.listAllRows(unitId, jobId);
      if (!alive()) return;
      setJob(previous);
      setFileWarnings([]);
      setRows(all);
      setStep('preview');
    }), [run, unitId]);

  /** Prévia que não gravou nada: sai das pendentes sem data de estorno e sem recarregar as listas da tela. */
  const discard = useCallback((target: CadastroImportJob) =>
    run('discard', async (alive) => {
      const next = await service.undo(unitId, target.id);
      if (alive()) setHistory((h) => ({ ...h, items: h.items.map((j) => (j.id === next.id ? next : j)) }));
    }), [run, unitId]);

  /** Chama `step` até `done`; para sozinho se o servidor deixar de avançar. */
  const loop = useCallback(async (
    start: CadastroImportJob,
    call: () => Promise<CadastroImportJob>,
    done: (next: CadastroImportJob) => boolean,
    alive: () => boolean,
  ) => {
    let previous = start;
    for (;;) {
      changed.current = true;
      const next = await call();
      if (!alive()) {
        flush();
        return null;
      }
      setJob(next);
      if (done(next)) return next;
      const advanced = next.remaining < previous.remaining
        || next.committedRows + next.failedRows + next.undoneRows + next.keptRows
          > previous.committedRows + previous.failedRows + previous.undoneRows + previous.keptRows;
      if (!advanced) throw { code: 'STALLED', status: 200 };
      previous = next;
    }
  }, [flush]);

  const showRows = useCallback(async (jobId: string, status: CadastroImportRowStatus, alive: () => boolean) => {
    const found = await service.listAllRows(unitId, jobId, status);
    if (alive()) setRows(found);
  }, [unitId]);

  const commit = useCallback((target: CadastroImportJob) =>
    run('commit', async (alive) => {
      setStep('result');
      setAction('commit');
      setJob(target);
      setRows(null);
      try {
        const last = await loop(target, () => service.commit(unitId, target.id), (n) => n.remaining === 0, alive);
        if (last && last.failedRows > 0) await showRows(last.id, 'FAILED', alive);
      } finally {
        flush();
      }
    }), [run, loop, unitId, showRows, flush]);

  const undo = useCallback((target: CadastroImportJob) =>
    run('undo', async (alive) => {
      setStep('result');
      setAction('undo');
      setJob(target);
      setRows(null);
      try {
        const last = await loop(
          target, () => service.undo(unitId, target.id), (n) => n.status === 'UNDONE' || n.remaining === 0, alive,
        );
        if (last && last.keptRows > 0) await showRows(last.id, 'KEPT', alive);
      } finally {
        flush();
      }
    }), [run, loop, unitId, showRows, flush]);

  /** Estorno do estoque: uma chamada só. Recusado, nada mudou e a tela fica onde está. */
  const undoStock = useCallback((target: CadastroImportJob, reversalDate: string) =>
    run('undo', async (alive) => {
      setUndoFailure(null);
      try {
        changed.current = true;
        const next = await service.undo(unitId, target.id, reversalDate);
        if (!alive()) return;
        setJob(next);
        setRows(null);
        setAction('undo');
        setStep('result');
      } catch (raw) {
        if (alive()) setUndoFailure(toFailure(raw));
      } finally {
        flush();
      }
    }), [run, unitId, flush]);

  const clearUndoFailure = useCallback(() => setUndoFailure(null), []);

  const download = useCallback(async (what: CadastroImportFormat, jobId?: string) => {
    const mine = session.current;
    setError(null);
    try {
      if (jobId) await service.downloadErrors(unitId, jobId, what, `erros-${TEMPLATE_NAMES[kind]}.${what}`);
      else await service.downloadTemplate(unitId, kind, what, `modelo-${TEMPLATE_NAMES[kind]}.${what}`);
    } catch (raw) {
      if (mine === session.current) setError(toImportError(raw));
    }
  }, [unitId, kind]);

  return {
    units, unitId, changeUnit,
    unitsLoading: unitsSource.loading,
    unitsForbidden: unitsSource.forbidden,
    unitsError: unitsSource.failed,
    retryUnits: unitsSource.retry,
    step, work, action, error, job, rows, fileWarnings, history,
    loadHistory, reset, upload, openPrevious, discard, commit, undo, undoStock, undoFailure, clearUndoFailure, download,
  };
}

export type CadastroImportState = ReturnType<typeof useCadastroImport>;

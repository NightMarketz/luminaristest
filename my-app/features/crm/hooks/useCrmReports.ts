import { useCallback, useEffect, useRef, useState } from 'react';
import { CrmReportsService, type CrmReportRow } from '../../../lib/services/crmReports.service';
import type { CreateCrmReportInput, RunCrmReportInput, UpdateCrmReportInput } from '@/types/contracts/crm/CrmReportDto.gen';
import { browserTimeZone } from '../lib/reportBuilder';

export interface CrmReportsState {
  /** Relatórios salvos (lista da tela). */
  reports: CrmReportRow[];
  listLoading: boolean;
  /** Refaz a lista. A falha vai para `onLoadError`; a lista anterior fica. */
  loadList: () => Promise<void>;
  getReport: (id: string) => ReturnType<typeof CrmReportsService.get>;
  /** Roda o relatório salvo com o fuso do navegador (F-RB11). */
  runReport: (id: string) => ReturnType<typeof CrmReportsService.run>;
  /** Roda o rascunho, sem salvar, com o fuso do navegador (F-RB11). */
  previewReport: (spec: RunCrmReportInput['spec']) => ReturnType<typeof CrmReportsService.preview>;
  createReport: (body: CreateCrmReportInput) => ReturnType<typeof CrmReportsService.create>;
  updateReport: (id: string, body: UpdateCrmReportInput) => ReturnType<typeof CrmReportsService.update>;
  removeReport: (id: string) => ReturnType<typeof CrmReportsService.remove>;
}

/**
 * Lista e escritas do builder de relatórios do CRM (Contrato §3: o hook fica entre a tela e `lib/services`).
 * A lista carrega ao montar e a cada `loadList()`; `onLoadError` recebe a falha da carga na hora (a tela a põe
 * no mesmo aviso que usa para o resto).
 *
 * Forma: lista e `listLoading` soltos, sem a união do BRIEF §5.2 (a lista anterior fica na tela enquanto recarrega),
 * e ações sem `saving` — cada ação devolve a Promise do serviço; `running`/`saving`/`deleting` cobrem também o que
 * a tela faz depois (montar o resultado, trocar de modo, recarregar a lista) e por isso ficam nela.
 */
export function useCrmReports(onLoadError: (cause: unknown) => void): CrmReportsState {
  const [reports, setReports] = useState<CrmReportRow[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const onError = useRef(onLoadError);
  onError.current = onLoadError;

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await CrmReportsService.list();
      setReports(Array.isArray(res?.data) ? res.data : []);
    } catch (e) {
      onError.current(e);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const getReport = useCallback((id: string) => CrmReportsService.get(id), []);
  const runReport = useCallback((id: string) => CrmReportsService.run(id, { timeZone: browserTimeZone() }), []);
  const previewReport = useCallback(
    (spec: RunCrmReportInput['spec']) => CrmReportsService.preview({ spec, timeZone: browserTimeZone() }),
    [],
  );
  const createReport = useCallback((body: CreateCrmReportInput) => CrmReportsService.create(body), []);
  const updateReport = useCallback((id: string, body: UpdateCrmReportInput) => CrmReportsService.update(id, body), []);
  const removeReport = useCallback((id: string) => CrmReportsService.remove(id), []);

  return { reports, listLoading, loadList, getReport, runReport, previewReport, createReport, updateReport, removeReport };
}

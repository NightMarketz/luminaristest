import { useCallback, useEffect, useState } from 'react';
import { DocumentService } from '../../../lib/services/document.service';
import type { DocumentResponseDto } from '../dtos/DocumentDto';

export interface DocumentListState {
  documents: DocumentResponseDto[];
  loading: boolean;
  /** Falha da última carga não silenciosa; a tela traduz a causa. */
  loadError: { cause: unknown } | null;
  /** `silent` reconsulta sem trocar a lista pelo "carregando" e sem derrubá-la se falhar. */
  reload: (silent?: boolean) => Promise<void>;
  removing: boolean;
  /** Exclui e tira o documento da lista; a falha sobe para a tela decidir o aviso. */
  remove: (docId: string) => Promise<void>;
}

/** Lista de documentos do usuário (`pages/documents`), com a reconsulta de 5 s enquanto algo processa. */
export function useDocumentList(): DocumentListState {
  const [documents, setDocuments] = useState<DocumentResponseDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ cause: unknown } | null>(null);
  const [removing, setRemoving] = useState(false);

  const reload = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setLoadError(null);
    }
    try {
      const result = await DocumentService.getDocuments() as { data?: { documents?: unknown[] } | unknown[] };
      // Backend returns { success, data: { documents: [...], totalCount } }.
      // Fall back to a bare array in case the endpoint shape changes.
      const payload = result?.data;
      const list = Array.isArray(payload)
        ? payload
        : (payload?.documents ?? []);
      setDocuments(list as DocumentResponseDto[]);
    } catch (e) {
      // Reconsulta silenciosa que falha não derruba a lista já mostrada.
      if (!silent) setLoadError({ cause: e });
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Documento em PENDING/PROCESSING muda no servidor sem evento: reconsulta a cada 5 s enquanto houver um.
  const hasPending = documents.some((d) => d.status === 'PENDING' || d.status === 'PROCESSING');
  useEffect(() => {
    if (!hasPending) return;
    const timer = setInterval(() => { void reload(true); }, 5000);
    return () => clearInterval(timer);
  }, [hasPending, reload]);

  const remove = useCallback(async (docId: string) => {
    setRemoving(true);
    try {
      await DocumentService.deleteDocument(docId);
      setDocuments(prev => prev.filter(doc => doc.id !== docId));
    } finally {
      setRemoving(false);
    }
  }, []);

  return { documents, loading, loadError, reload, removing, remove };
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { CrmService, type AttachmentMeta } from '../../../lib/services/crm.service';

export interface LeadAttachmentsState {
  loading: boolean;
  error: string | null;
  attachments: AttachmentMeta[];
  reload: () => Promise<void>;
}

/**
 * Loads the file-store attachments for a single lead via the CRM service
 * (`listAttachments('lead', leadId)`). Returns metadata only — the binary is
 * fetched on demand by the download action. Degrades gracefully on error
 * (empty list + message). Service layer only (contract §3).
 */
export function useLeadAttachments(leadId: string): LeadAttachmentsState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);

  const begin = useLatestRequest();

  // Cadeia de promises (não `async`): o estado só é gravado depois da resposta, nunca direto do efeito.
  const load = useCallback((): Promise<void> => {
    const isCurrent = begin();
    if (!leadId) {
      return Promise.resolve().then(() => {
        setAttachments([]);
        setLoading(false);
      });
    }
    return Promise.resolve(CrmService.listAttachments('lead', leadId))
      .then((res) => {
        if (!isCurrent()) return;
        setAttachments(res?.data ?? []);
      })
      .catch((e: unknown) => {
        if (!isCurrent()) return;
        setAttachments([]);
        setError(e instanceof Error ? e.message : 'Falha ao carregar anexos');
      })
      .finally(() => {
        if (isCurrent()) setLoading(false);
      });
  }, [leadId, begin]);

  // Recarga pedida de fora: mostra "carregando" e limpa o erro antes de buscar.
  const reload = useCallback((): Promise<void> => {
    setLoading(true);
    setError(null);
    return load();
  }, [load]);

  // Outra carga (novo recorte): volta a "carregando" e limpa o erro no render, como o efeito antigo fazia.
  const [seenLoader, setSeenLoader] = useState({ load });
  if (seenLoader.load !== load) {
    setSeenLoader({ load });
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    void load();
  }, [load]);

  return { loading, error, attachments, reload };
}

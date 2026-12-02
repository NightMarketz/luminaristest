'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLatestRequest } from './useLatestRequest';
import { CrmService, type AttachmentMeta } from '../../../lib/services/crm.service';

export interface LeadAttachmentsState {
  loading: boolean;
  error: string | null;
  attachments: AttachmentMeta[];
  reload: () => Promise<void>;
  /** Envia o arquivo como anexo do lead. A falha sobe intacta (a tela lê o `status` 413/415). */
  upload: (file: File) => Promise<unknown>;
  /** Baixa o binário do anexo com o nome original. */
  download: (attachment: Pick<AttachmentMeta, 'id' | 'fileName'>) => Promise<void>;
  /** Remove o anexo (soft-delete no servidor). */
  remove: (attachmentId: string) => Promise<unknown>;
}

/**
 * Loads the file-store attachments for a single lead via the CRM service
 * (`listAttachments('lead', leadId)`). Returns metadata only — the binary is
 * fetched on demand by the download action. Degrades gracefully on error
 * (empty list + message). Service layer only (contract §3).
 *
 * Forma: escritas (`upload`, `download`, `remove`) devolvem a Promise do serviço e não recarregam nem guardam
 * `saving` (BRIEF §5.2) — o "ocupado" da tela é por linha e cobre também a recarga, que ela pede por `reload`.
 */
export function useLeadAttachments(leadId: string): LeadAttachmentsState {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);

  const begin = useLatestRequest();

  const reload = useCallback(async () => {
    const isCurrent = begin();
    if (!leadId) {
      setAttachments([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await CrmService.listAttachments('lead', leadId);
      if (!isCurrent()) return;
      setAttachments(res?.data ?? []);
    } catch (e) {
      if (!isCurrent()) return;
      setAttachments([]);
      setError(e instanceof Error ? e.message : 'Falha ao carregar anexos');
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [leadId, begin]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const upload = useCallback((file: File) => CrmService.uploadAttachment('lead', leadId, file), [leadId]);
  const download = useCallback(
    (attachment: Pick<AttachmentMeta, 'id' | 'fileName'>) => CrmService.downloadAttachment(attachment.id, attachment.fileName),
    [],
  );
  const remove = useCallback((attachmentId: string) => CrmService.deleteAttachment(attachmentId), []);

  return { loading, error, attachments, reload, upload, download, remove };
}

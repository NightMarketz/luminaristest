import { useCallback, useRef, useState } from 'react';
import { DocumentService } from '../../../lib/services/document.service';

export interface DocumentUploadState {
  /** Estimativa de tokens do arquivo escolhido; `null` enquanto não chega ou quando falha. */
  tokenEstimate: number | null;
  tokenFailed: boolean;
  /** Pede a estimativa do arquivo; só a resposta do último pedido vale. */
  estimateTokens: (file: File) => void;
  uploading: boolean;
  /** Envia o arquivo; a falha sobe para a tela decidir a mensagem. */
  upload: (file: File, documentPurpose: string) => Promise<void>;
}

/** Estimativa de tokens e envio do documento (`pages/documents/create`). */
export function useDocumentUpload(): DocumentUploadState {
  const [tokenEstimate, setTokenEstimate] = useState<number | null>(null);
  const [tokenFailed, setTokenFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const reqRef = useRef(0);

  const estimateTokens = useCallback((file: File) => {
    const req = ++reqRef.current;
    setTokenEstimate(null);
    setTokenFailed(false);
    const formData = new FormData();
    formData.append('file', file);
    DocumentService.getTokenCost(formData)
      .then((data) => {
        if (req === reqRef.current) setTokenEstimate(data.tokens ?? null);
      })
      .catch((err) => {
        console.error('Failed to fetch token cost:', err);
        if (req === reqRef.current) setTokenFailed(true);
      });
  }, []);

  const upload = useCallback(async (file: File, documentPurpose: string) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('documentPurpose', documentPurpose);
      await DocumentService.uploadDocument(formData);
    } finally {
      setUploading(false);
    }
  }, []);

  return { tokenEstimate, tokenFailed, estimateTokens, uploading, upload };
}

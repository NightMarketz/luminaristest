export interface DocumentContext {
  /** RAG-PR-D: só documento indexado pela fila nasce `PENDING`; o antigo não gasta a chave do usuário para ganhar resumo. */
  contextStatus?: 'PENDING' | 'DONE' | 'FAILED';
  processing: {
    totalChunks: number;
    processedChunks: number;
    failedChunks: number;
    duration: number;
    startTime: string;
    endTime: string;
  };
  statistics: {
    wordCount: number;
    charCount: number;
    avgWordLength: number;
  };
  errors: Array<{
    code: string;
    message: string;
    timestamp: string;
  }>;
}


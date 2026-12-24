/**
 * Bytes do upload à espera do processamento (RAG-PR-D item 23): `DOCUMENTS_DIR/<documentId>`, apagado no fim do job.
 * O nome é só o id do documento, nunca o nome que o usuário mandou.
 */
import { mkdir, readdir, readFile, rm, writeFile, access } from 'fs/promises';
import path from 'path';

/** Formato do cuid: nada fora dele é lido, listado ou apagado (o diretório pode estar mal configurado). */
const DOCUMENT_ID = /^c[a-z0-9]{20,}$/;

const notFound = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

export class DocumentFileStore {
  constructor(private readonly dir: () => string = () => process.env.DOCUMENTS_DIR || path.resolve(process.cwd(), 'storage/documents')) {}

  async write(documentId: string, bytes: Uint8Array): Promise<void> {
    const file = this.path(documentId);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }

  async read(documentId: string): Promise<Buffer> {
    return readFile(this.path(documentId));
  }

  async exists(documentId: string): Promise<boolean> {
    try {
      await access(this.path(documentId));
      return true;
    } catch (error) {
      if (notFound(error)) return false;
      throw error;
    }
  }

  /** Idempotente: arquivo ausente não é erro. */
  async delete(documentId: string): Promise<void> {
    await rm(this.path(documentId), { force: true });
  }

  async list(): Promise<string[]> {
    try {
      return (await readdir(this.dir())).filter((name) => DOCUMENT_ID.test(name));
    } catch (error) {
      if (notFound(error)) return [];
      throw error;
    }
  }

  private path(documentId: string): string {
    if (!DOCUMENT_ID.test(documentId)) throw new Error('DOCUMENT_ID_INVALIDO');
    return path.join(this.dir(), documentId);
  }
}

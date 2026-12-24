/**
 * Bytes do upload à espera do processamento (RAG-PR-D item 23): `DOCUMENTS_DIR/<documentId>`, apagado no fim do job.
 * O nome é só o id do documento, nunca o nome que o usuário mandou.
 */
import { mkdir, open, readdir, readFile, rename, rm, stat, access } from 'fs/promises';
import { randomBytes } from 'crypto';
import path from 'path';

/** Formato do cuid: nada fora dele é lido, listado ou apagado (o diretório pode estar mal configurado). */
const DOCUMENT_ID = /^c[a-z0-9]{20,}$/;
/** Nome do arquivo ainda em gravação: fica fora de `list`, e só `purgeTemporary` o apaga. */
const TEMPORARY = /^c[a-z0-9]{20,}\.[0-9a-f]{12}\.tmp$/;

const notFound = (error: unknown) => (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';

export class DocumentFileStore {
  constructor(private readonly dir: () => string = () => process.env.DOCUMENTS_DIR || path.resolve(process.cwd(), 'storage/documents')) {}

  /** Grava ao lado e renomeia: o nome do documento só passa a existir com os bytes inteiros. */
  async write(documentId: string, bytes: Uint8Array): Promise<void> {
    const file = this.path(documentId);
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      const handle = await open(temporary, 'wx');
      try {
        await handle.writeFile(bytes);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temporary, file);
    } catch (error) {
      await rm(temporary, { force: true });
      throw error;
    }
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
    return (await this.names()).filter((name) => DOCUMENT_ID.test(name));
  }

  /** Sobra de gravação de um processo que caiu. O prazo poupa o upload que ainda está gravando. */
  async purgeTemporary(olderThanMs: number): Promise<number> {
    let removed = 0;
    for (const name of (await this.names()).filter((n) => TEMPORARY.test(n))) {
      const file = path.join(this.dir(), name);
      try {
        if (Date.now() - (await stat(file)).mtimeMs < olderThanMs) continue;
      } catch (error) {
        if (notFound(error)) continue; // a gravação terminou agora e renomeou
        throw error;
      }
      await rm(file, { force: true });
      removed++;
    }
    return removed;
  }

  private async names(): Promise<string[]> {
    try {
      return await readdir(this.dir());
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

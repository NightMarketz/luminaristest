/**
 * Golden da trilha de auditoria (PAIS-NA-BORDA F2, critério 1): o texto canônico de cada evento, gravado com o código da
 * `main` ANTES de a auditoria sair da contabilidade. O texto entra no hash da cadeia; diferença de um byte aqui é regressão.
 *
 * `auditCanonical.golden.json` não se regenera para o teste passar. Evento ou chave nova entra nele à mão, no PR que a cria.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUDIT_EVENT_CATALOG } from '../../../../../lib/factory';
import { canonicalizeAuditPayload } from '../auditCanonical';

interface Golden {
  /** evento → texto canônico do payload com todas as chaves permitidas (`valor:<chave>`) e uma proibida. */
  canonico: Record<string, string>;
  /** evento → chaves de texto livre, que passam pela máscara de nomes. */
  textoLivre: Record<string, string[]>;
}
const golden = JSON.parse(readFileSync(join(__dirname, 'auditCanonical.golden.json'), 'utf8')) as Golden;

const PROIBIDA = 'chaveProibida';
const payloadDe = (chaves: string[]): Record<string, unknown> =>
  Object.fromEntries([...chaves, PROIBIDA].map((chave) => [chave, `valor:${chave}`]));

describe('golden do texto canônico da auditoria', () => {
  it('os eventos são os mesmos, nenhum a mais nem a menos', () => {
    expect(Object.keys(AUDIT_EVENT_CATALOG).sort()).toEqual(Object.keys(golden.canonico));
  });

  it.each(Object.entries(golden.canonico))('%s sai igual, byte a byte, sem a chave proibida', (evento, texto) => {
    const chaves = Object.keys(JSON.parse(texto) as Record<string, string>);
    expect([...AUDIT_EVENT_CATALOG[evento].keys].sort()).toEqual(chaves);
    expect(canonicalizeAuditPayload(AUDIT_EVENT_CATALOG, evento, payloadDe(chaves))).toBe(texto);
    expect(texto).not.toContain(PROIBIDA);
  });

  it('as chaves de texto livre são as mesmas', () => {
    const textoLivre = Object.entries(AUDIT_EVENT_CATALOG).flatMap(([evento, { freeText }]) => (freeText ? [[evento, freeText]] : []));
    expect(Object.fromEntries(textoLivre)).toEqual(golden.textoLivre);
  });
});

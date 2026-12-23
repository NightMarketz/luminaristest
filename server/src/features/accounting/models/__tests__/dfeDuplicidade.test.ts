import { nfeChaveCheckDigit } from '../../../../lib/cnpj';
import { chaveDoMotivo, mensagemOutraChave, motivoOutraChave, tentativaDaChave, xmlConfereComChave } from '../dfeDuplicidade';

const comDv = (c43: string) => c43 + String(nfeChaveCheckDigit(c43));
const A = comDv('3526121122233300018165001000000001112345678'); // 43 posições, CNPJ fictício
const B = comDv('3526121122233300018165001000000001187654321');
const payload = (chave: string, over: { tpAmb?: string; vNF?: string } = {}) =>
  JSON.stringify({ infNFe: { Id: `NFe${chave}`, ide: { tpAmb: over.tpAmb ?? '2' }, total: { ICMSTot: { vNF: 'vNF' in over ? over.vNF : '60.00' } } } });
const tentativa = (attemptNo: number, payloadJson: string) => ({ attemptNo, payloadJson, resultJson: null });

describe('539 — leitura da outra chave (MOC 7.0 Anexo I, 2B08-10, p. 134)', () => {
  it('chaveDoMotivo: só uma chave, inteira e com dígito certo', () => {
    expect(chaveDoMotivo(`Duplicidade [chNFe:${A}][nRec:1]`)).toBe(A);
    expect(chaveDoMotivo(`Duplicidade [chNFe: ${A}]`)).toBe(A);
    for (const ruim of ['', 'Duplicidade', `[chNFe:${A.slice(1)}]`, `[chNFe:${A}][chNFe:${B}]`, `[nRec:${A}]`]) expect(chaveDoMotivo(ruim)).toBeNull();
  });

  it('motivoOutraChave: só o 539 do resultado; ausente ou ilegível ⇒ null', () => {
    expect(motivoOutraChave(JSON.stringify({ errors: [{ code: '539', message: 'x' }, { code: '562', message: 'y' }] }))).toBe('x');
    for (const ruim of [null, '{', '{}', JSON.stringify({ errors: [{ code: '562', message: 'y' }] })]) expect(motivoOutraChave(ruim)).toBeNull();
  });

  it('tentativaDaChave: só tentativa ANTERIOR, com o mesmo ambiente e o mesmo valor', () => {
    const corrente = tentativa(2, payload(B));
    const primeira = tentativa(1, payload(A));
    expect(tentativaDaChave(A, [primeira, corrente], 2)).toBe(primeira);
    expect(tentativaDaChave(B, [primeira, corrente], 2)).toBeNull(); // a corrente não prova nada
    expect(tentativaDaChave(A, [tentativa(3, payload(A)), corrente], 2)).toBeNull();
    for (const over of [{ tpAmb: '1' }, { vNF: '61.00' }, { vNF: undefined }]) {
      expect(tentativaDaChave(A, [tentativa(1, payload(A, over)), corrente], 2)).toBeNull();
    }
    expect(tentativaDaChave(A, [tentativa(1, '{'), corrente], 2)).toBeNull();
    const outroNumero = comDv('3526121122233300018165001000000002112345678');
    expect(tentativaDaChave(outroNumero, [tentativa(1, payload(outroNumero)), corrente], 2)).toBeNull(); // gravada por nós, mas de outro número
    expect(tentativaDaChave(A, [tentativa(1, payload(A, { vNF: undefined })), tentativa(2, payload(B, { vNF: undefined }))], 2)).toBeNull();
  });

  it('xmlConfereComChave: a nota e o protocolo têm de falar da mesma chave', () => {
    const xml = (nota: string, prot: string) => Buffer.from(`<nfeProc><infNFe Id="NFe${nota}"/><protNFe><chNFe>${prot}</chNFe></protNFe></nfeProc>`);
    expect(xmlConfereComChave(xml(A, A), A)).toBe(true);
    expect(xmlConfereComChave(xml(B, A), A)).toBe(false);
    expect(xmlConfereComChave(xml(A, B), A)).toBe(false);
    expect(xmlConfereComChave(undefined, A)).toBe(false);
  });

  it('mensagemOutraChave: código, chave e motivo cabem nos 500 caracteres que o job guarda', () => {
    const texto = mensagemOutraChave(`Duplicidade [chNFe:${A}]`, 'não há registro de que ela seja uma tentativa anterior desta venda').slice(0, 500);
    for (const parte of [':539', A, 'não há registro', 'o número segue reservado', 'fale com o contador antes de emitir de novo']) expect(texto).toContain(parte);
  });
});

describe('mensagemOutraChave', () => {
  it('mantém o formato que a tela lê (PollErro.tsx): código interno, 539 e a chave entre parênteses', () => {
    const chave = '35250712345678000195550010000000011000000012';
    expect(mensagemOutraChave(`Rejeicao: Duplicidade [chNFe: ${chave}]`, 'motivo')).toMatch(
      new RegExp(`^dfe_duplicidade_outra_chave:539 — .*outra chave de acesso \\(${chave}\\), e motivo\\.`),
    );
    expect(mensagemOutraChave('Rejeicao: Duplicidade', 'motivo')).toContain('outra chave de acesso, e motivo.');
  });
});

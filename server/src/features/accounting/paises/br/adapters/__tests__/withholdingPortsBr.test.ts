import type { Prisma } from 'generated/prisma';
import { PayableWithholdingBr } from '../PayableWithholdingBr';
import { ReceivableWithholdingBr } from '../ReceivableWithholdingBr';

/**
 * BE-INCR-PAIS-NA-BORDA-F5 P3. O TypeScript aceita uma implementação com menos parâmetros que a porta: esquecer o `tx` compila
 * e grava fora da transação do título. Por isso todo repasse é conferido por identidade, argumento a argumento.
 */
const scope = { ownerUserId: 'dono', actorUserId: 'ator', unitId: 'u1' } as never;
const tx = { marca: 'tx do chamador' } as unknown as Prisma.TransactionClient;

function repassa(metodos: Record<string, unknown[]>, montar: (falso: never) => object) {
  it.each(Object.entries(metodos))('%s repassa os mesmos argumentos (com o tx) e devolve o mesmo resultado', async (metodo, args) => {
    const resposta = { metodo };
    const falso = Object.fromEntries(Object.keys(metodos).map((m) => [m, jest.fn().mockResolvedValue(m === metodo ? resposta : null)]));
    const porta = montar(falso as never) as Record<string, (...a: unknown[]) => Promise<unknown>>;

    expect(await porta[metodo](...args)).toBe(resposta);

    expect(falso[metodo]).toHaveBeenCalledTimes(1);
    const recebidos = falso[metodo].mock.calls[0];
    expect(recebidos).toHaveLength(args.length);
    args.forEach((a, i) => expect(recebidos[i]).toBe(a));
    for (const outro of Object.keys(metodos).filter((m) => m !== metodo)) expect(falso[outro]).not.toHaveBeenCalled();
  });
}

describe('PayableWithholdingBr — cálculo e gravação', () => {
  repassa(
    {
      fotografia: [],
      planejar: [scope, { event: 'RECOGNITION' }, tx],
      brutoDaBaixa: [scope, { payableId: 'p1' }],
      gravar: [scope, { linhas: [] }, { id: 'p1' }, { originSettlementId: null }, tx],
      assertEstornavel: [scope, []],
      reverterNaTx: [scope, [], tx],
      contaParaBaixa: [scope, 'IRRF'],
    },
    (falso) => new PayableWithholdingBr(falso, {} as never),
  );
});

describe('PayableWithholdingBr — linhas gravadas', () => {
  repassa(
    {
      findActiveByTitle: [scope, 'PAYABLE', 'p1', tx],
      findActiveByOriginSettlement: [scope, 's1', tx],
      findBySettlement: [scope, 's1', tx],
      setEntryId: [scope, 'w1', 'e1', tx],
    },
    (falso) => new PayableWithholdingBr({} as never, falso),
  );
});

describe('ReceivableWithholdingBr', () => {
  repassa(
    {
      planejar: [scope, { counterpartyId: 'c1' }, { amountCents: 1, receivedAt: '2026-11-10' }, []],
      gravar: [scope, { linhas: [] }, { id: 'r1', counterpartyId: 'c1' }, { id: 'rec1' }, tx],
      doRecibo: [scope, 'rec1', tx],
      ligarLancamento: [scope, 'w1', 'e1', tx],
      reverterNaTx: [scope, 'rec1', tx],
    },
    (falso) => new ReceivableWithholdingBr(falso),
  );
});

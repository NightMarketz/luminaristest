import { Prisma } from 'generated/prisma';
import { AccountingSyncService } from '../AccountingSyncService';
import { SaleFinalizedMapper } from '../../domain/mappers/SaleFinalizedMapper';
import { SaleSettledMapper } from '../../domain/mappers/SaleSettledMapper';
import { AccountingEventMapperCollisionError, MaxCentsExceededError, NoMapperForUnitError, UnknownEventKeyError, ValidationError } from '../../../../lib/errors';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import type { AccountingEvent } from '../../ports/AccountingSyncPort';
import type { IAccountingEventMapper } from '../../domain/mappers/IAccountingEventMapper';
import type { PostEntryInput } from '../../dtos/PostingDto';

/** Fake mapper — its `map()` output carries a `marker` so a test can prove WHICH registration a
 *  given event resolved to (BE-INCR-BINDING-FEEDER, F-FEEDER-3 composite key: two Active bindings
 *  of different units sharing a `sourceType` must never last-write-wins to a single mapper). */
function markedMapper(sourceType: string, marker: string): IAccountingEventMapper {
  return {
    sourceType,
    map: () => ({ marker }) as unknown as PostEntryInput,
  };
}

/** Typed postEntry stub so mock.calls is a [scope, input] tuple (not []). */
const okEntry = (_s: AccountingScope, _i: PostEntryInput) => Promise.resolve({ id: 'entry-1' });

jest.mock('../../../../lib/logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const scope: AccountingScope = {
  ownerUserId: 'u1',
  actorUserId: 'u1',
  unitId: 'unit-1',
  ledgerCode: 'DEFAULT',
  baseCurrencyCode: 'BRL',
  timeZone: 'America/Sao_Paulo',
};

// Generic fixture event: the finalized sale ('crm.opportunity.won' was retired —
// CRM Won deals route through CrmReceivableBridge, ADR-CRM-AR-SEAM).
const finalizedEvent: AccountingEvent = {
  sourceType: 'sale.finalized',
  sourceId: 'sale-1',
  unitId: 'unit-1',
  amount: 1000,
  currency: 'BRL',
  occurredAt: '2026-06-25T00:00:00.000Z',
  label: 'Venda sale-1',
};

function p2024(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('timed out fetching connection', {
    code: 'P2024',
    clientVersion: 'test',
  });
}

function buildService(postEntry: jest.Mock) {
  const postingService = { postEntry } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
  // retryDelayMs:0 keeps the retry tests instant.
  const svc = new AccountingSyncService(postingService, [new SaleFinalizedMapper()], {
    maxAttempts: 3,
    retryDelayMs: 0,
  });
  return { svc, postEntry };
}

describe('AccountingSyncService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('delegates to PostingService.postEntry with the correct sourceType/sourceId and returns the entry id', async () => {
    const postEntry = jest.fn(okEntry);
    const { svc } = buildService(postEntry);

    const result = await svc.sync(scope, finalizedEvent);

    expect(result).toEqual({ entryId: 'entry-1' });
    expect(postEntry).toHaveBeenCalledTimes(1);
    const [passedScope, input] = postEntry.mock.calls[0]!;
    expect(passedScope).toBe(scope); // scope passed through UNCHANGED (no unit substitution)
    expect(input).toMatchObject({
      sourceType: 'sale.finalized',
      sourceId: 'sale-1',
      unitId: 'unit-1',
    });
  });

  it('duplicidade: two executions of the same event do not create duplication (same source keys, idempotency owned by postEntry)', async () => {
    // postEntry is the idempotency authority: a 2nd call for the same source returns the same entry.
    const postEntry = jest.fn(okEntry);
    const { svc } = buildService(postEntry);

    const a = await svc.sync(scope, finalizedEvent);
    const b = await svc.sync(scope, finalizedEvent);

    expect(a).toEqual(b);
    // service adds NO dedup state of its own — both calls go to postEntry with identical source keys.
    expect(postEntry).toHaveBeenCalledTimes(2);
    expect(postEntry.mock.calls[0]![1].sourceId).toBe(postEntry.mock.calls[1]![1].sourceId);
  });

  it('concorrência/P2002: postEntry race-closes to the existing entry; sync returns it without error', async () => {
    // PostingService catches P2002 internally and returns the existing entry — from the
    // service's view postEntry just resolves with an entry; assert no error surfaces.
    const postEntry = jest.fn(async () => ({ id: 'entry-existing' }));
    const { svc } = buildService(postEntry);

    await expect(svc.sync(scope, finalizedEvent)).resolves.toEqual({ entryId: 'entry-existing' });
  });

  it('ValidationError is NOT retried (deterministic fault)', async () => {
    const postEntry = jest.fn(async () => {
      throw new ValidationError('Lançamento desbalanceado');
    });
    const { svc } = buildService(postEntry);

    await expect(svc.sync(scope, finalizedEvent)).rejects.toBeInstanceOf(ValidationError);
    expect(postEntry).toHaveBeenCalledTimes(1); // no retry
  });

  it('MaxCentsExceededError is NOT retried (deterministic poison — Council 1.5) and surfaces its own code', async () => {
    const postEntry = jest.fn(async () => {
      throw new MaxCentsExceededError('1.1.2.01', 2_147_483_648, 2_147_483_647);
    });
    const { svc } = buildService(postEntry);

    const err = await svc.sync(scope, finalizedEvent).catch((e) => e);
    expect(err).toBeInstanceOf(MaxCentsExceededError);
    expect(err.errorCode).toBe('MAX_CENTS_EXCEEDED');
    expect(postEntry).toHaveBeenCalledTimes(1); // no retry — bridges/reconcile skip on this code
  });

  it('transient DB error respects the retry limit then reports without partial write', async () => {
    const postEntry = jest.fn(async () => {
      throw p2024();
    });
    const { svc } = buildService(postEntry);

    await expect(svc.sync(scope, finalizedEvent)).rejects.toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    expect(postEntry).toHaveBeenCalledTimes(3); // maxAttempts — each attempt is atomic, no partial state
  });

  it('retries a transient error then succeeds', async () => {
    const postEntry = jest
      .fn()
      .mockRejectedValueOnce(p2024())
      .mockResolvedValueOnce({ id: 'entry-2' });
    const { svc } = buildService(postEntry as jest.Mock);

    await expect(svc.sync(scope, finalizedEvent)).resolves.toEqual({ entryId: 'entry-2' });
    expect(postEntry).toHaveBeenCalledTimes(2);
  });

  it('evento sem mapper e sem registro de chaves (e.g. the retired crm.opportunity.won) ⇒ NO_MAPPER_FOR_UNIT, WITHOUT calling postEntry', async () => {
    const postEntry = jest.fn();
    const { svc } = buildService(postEntry);
    const unknownEvent: AccountingEvent = { ...finalizedEvent, sourceType: 'crm.opportunity.won' };

    await expect(svc.sync(scope, unknownEvent)).rejects.toBeInstanceOf(NoMapperForUnitError);
    expect(postEntry).not.toHaveBeenCalled();
  });

  // BE-INCR-KIT-SETOR PR-6 (itens 46–47): vocabulário aberto, formato fechado; registro distingue os dois "sem mapper".
  describe('PR-6 — vocabulário de evento aberto', () => {
    const declared = new Set(['sale.finalized', 'service.subscription.billed']);
    const build = () => {
      const postEntry = jest.fn();
      const svc = new AccountingSyncService({ postEntry } as never, [new SaleFinalizedMapper()], { declaredEventKeys: declared });
      return { svc, postEntry };
    };

    it.each(['Sale.finalized', 'sale', 'sale..finalized', 'sale.finalized.', '1sale.x', 'sale.fin-alized'])(
      "sourceType '%s' fora do formato ⇒ ValidationError, sem postEntry",
      async (sourceType) => {
        const { svc, postEntry } = build();
        await expect(svc.sync(scope, { ...finalizedEvent, sourceType })).rejects.toBeInstanceOf(ValidationError);
        expect(postEntry).not.toHaveBeenCalled();
      },
    );

    it('chave que nenhum kit declara ⇒ UNKNOWN_EVENT_KEY', async () => {
      const { svc, postEntry } = build();
      const err = await svc.sync(scope, { ...finalizedEvent, sourceType: 'crm.opportunity.won' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(UnknownEventKeyError);
      expect((err as UnknownEventKeyError).errorCode).toBe('UNKNOWN_EVENT_KEY');
      expect(postEntry).not.toHaveBeenCalled();
    });

    it('chave declarada, mas a unidade não tem binding ⇒ NO_MAPPER_FOR_UNIT', async () => {
      const { svc, postEntry } = build();
      const err = await svc.sync(scope, { ...finalizedEvent, sourceType: 'service.subscription.billed' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(NoMapperForUnitError);
      expect((err as NoMapperForUnitError).errorCode).toBe('NO_MAPPER_FOR_UNIT');
      expect(postEntry).not.toHaveBeenCalled();
    });
  });

  it('settlement with a missing prepaid account (2.1.1) surfaces a ValidationError and books NOTHING', async () => {
    // PostingService.resolveLeafAccount throws ValidationError for an absent/synthetic leaf — it is
    // the chart authority (§2.1), not the mapper. Here postEntry simulates 2.1.1 being absent: the
    // Package Balance settlement must surface ValidationError, not retry, and never post a partial.
    const postEntry = jest.fn((_s: AccountingScope, _i: PostEntryInput) => {
      throw new ValidationError("Conta '2.1.1.01' não existe no plano de contas.");
    });
    const postingService = { postEntry } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
    const svc = new AccountingSyncService(postingService, [new SaleSettledMapper()], {
      maxAttempts: 3,
      retryDelayMs: 0,
    });
    const settledEvent: AccountingEvent = {
      sourceType: 'sale.settled',
      sourceId: 'sale-pkg',
      unitId: 'unit-1',
      amount: 200,
      currency: 'BRL',
      occurredAt: '2026-06-25T00:00:00.000Z',
      paymentMethod: 'Package Balance',
      label: 'Liquidação sale-pkg',
    };

    await expect(svc.sync(scope, settledEvent)).rejects.toBeInstanceOf(ValidationError);
    expect(postEntry).toHaveBeenCalledTimes(1); // deterministic fault — no retry, no partial write
    // The mapper still chose the prepaid liability (never cash) before the chart rejected it.
    expect(postEntry.mock.calls[0]![1].lines.some((l) => l.accountCode === '2.1.1.01')).toBe(true);
    expect(postEntry.mock.calls[0]![1].lines.some((l) => l.accountCode === '1.1.1.02')).toBe(false);
  });

  it('unitId is never substituted or crossed — the posting input carries the event unit', async () => {
    const postEntry = jest.fn((_s: AccountingScope, _i: PostEntryInput) => Promise.resolve({ id: 'entry-3' }));
    const { svc } = buildService(postEntry);
    const otherUnitScope: AccountingScope = { ...scope, unitId: 'unit-9' };

    await svc.sync(otherUnitScope, { ...finalizedEvent, unitId: 'unit-9' });

    const [passedScope, input] = postEntry.mock.calls[0]!;
    expect(passedScope.unitId).toBe('unit-9');
    expect(input.unitId).toBe('unit-9');
  });

  // BE-INCR-BINDING-FEEDER (FATIA A) — F-FEEDER-3, chave composta unitId:sourceType.
  describe('composite-key mapper registration (F-FEEDER-3)', () => {
    it('two registrations of the SAME unitId + sourceType collide — fails loud at construction, never last-write-wins', () => {
      const postingService = { postEntry: jest.fn() } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
      const mapperA = markedMapper('sale.finalized', 'A');
      const mapperB = markedMapper('sale.finalized', 'B');

      expect(
        () =>
          new AccountingSyncService(postingService, [
            { unitId: 'unit-1', mapper: mapperA },
            { unitId: 'unit-1', mapper: mapperB },
          ]),
      ).toThrow(AccountingEventMapperCollisionError);
      expect(
        () =>
          new AccountingSyncService(postingService, [
            { unitId: 'unit-1', mapper: mapperA },
            { unitId: 'unit-1', mapper: mapperB },
          ]),
      ).toThrow(expect.objectContaining({ errorCode: 'ACCOUNTING_EVENT_MAPPER_COLLISION' }));
    });

    it('two registrations of DIFFERENT unitIds with the SAME sourceType coexist — each event routes to its OWN unit mapper, no overwrite', async () => {
      const postEntry = jest.fn(okEntry);
      const postingService = { postEntry } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
      const mapperA = markedMapper('sale.finalized', 'unit-a-marker');
      const mapperB = markedMapper('sale.finalized', 'unit-b-marker');
      const svc = new AccountingSyncService(
        postingService,
        [
          { unitId: 'unit-a', mapper: mapperA },
          { unitId: 'unit-b', mapper: mapperB },
        ],
        { maxAttempts: 3, retryDelayMs: 0 },
      );

      await svc.sync({ ...scope, unitId: 'unit-a' }, { ...finalizedEvent, unitId: 'unit-a' });
      await svc.sync({ ...scope, unitId: 'unit-b' }, { ...finalizedEvent, unitId: 'unit-b' });

      expect(postEntry).toHaveBeenCalledTimes(2);
      expect(postEntry.mock.calls[0]![1]).toMatchObject({ marker: 'unit-a-marker' });
      expect(postEntry.mock.calls[1]![1]).toMatchObject({ marker: 'unit-b-marker' });
    });

    it('a global (unscoped) registration still matches an event of ANY unitId — backward-compatible with every pre-feeder call site', async () => {
      // Exactly today's shape: lib/factory.ts's buildSaleAccountingMappers() and every existing
      // test pass plain IAccountingEventMapper[] with no unitId — zero diff for those call sites.
      const { svc, postEntry } = buildService(jest.fn(okEntry));

      await svc.sync({ ...scope, unitId: 'unit-9' }, { ...finalizedEvent, unitId: 'unit-9' });

      expect(postEntry).toHaveBeenCalledTimes(1);
    });

    // BE-INCR-BINDING-FEEDER (Fatia B) — decisão sobre o fallback global de sync(): mantido no
    // código (ver comentário em AccountingSyncService.ts, sync()), mas provado INALCANÇÁVEL na
    // forma que AccountingBindingFeederService.buildActiveMapperRegistrations() produz em
    // produção — SÓ entradas escopadas, nunca uma mistura escopada+plain. Este teste é o artefato
    // checável dessa afirmação: uma instância construída SÓ com registros escopados nunca deixa
    // uma unidade sem binding próprio "pegar emprestado" o mapper de outra unidade.
    it('an instance built ONLY from scoped entries never falls back to a DIFFERENT unit\'s mapper — an unregistered unit fails cleanly', async () => {
      const postEntry = jest.fn(okEntry);
      const postingService = { postEntry } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
      const mapperA = markedMapper('sale.finalized', 'unit-a-marker');
      // Only unit-a is registered — no plain/global entry anywhere in this array.
      const svc = new AccountingSyncService(postingService, [{ unitId: 'unit-a', mapper: mapperA }], {
        maxAttempts: 3,
        retryDelayMs: 0,
      });

      // unit-b has NO registration of its own — must fail loud, never silently reuse unit-a's mapper.
      await expect(
        svc.sync({ ...scope, unitId: 'unit-b' }, { ...finalizedEvent, unitId: 'unit-b' }),
      ).rejects.toBeInstanceOf(NoMapperForUnitError);
      expect(postEntry).not.toHaveBeenCalled();
    });

    // BE-INCR-ONBOARDING-ACTIVATION item 2 (F-I5-3 → a, "todo miss de mapper"): a unidade TEM binding, o binding
    // não cobre o evento (bug de cobertura do compile()) — mesmo código, e a mensagem não afirma qual das duas causas.
    it('unit-a registrada, evento sem mapper ⇒ NO_MAPPER_FOR_UNIT com mensagem que nomeia as duas causas', async () => {
      const postEntry = jest.fn(okEntry);
      const postingService = { postEntry } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];
      const svc = new AccountingSyncService(postingService, [{ unitId: 'unit-a', mapper: markedMapper('sale.finalized', 'a') }], {
        maxAttempts: 3,
        retryDelayMs: 0,
      });

      const err = await svc
        .sync({ ...scope, unitId: 'unit-a' }, { ...finalizedEvent, unitId: 'unit-a', sourceType: 'sale.cogs' })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(NoMapperForUnitError);
      expect((err as NoMapperForUnitError).errorCode).toBe('NO_MAPPER_FOR_UNIT');
      expect((err as NoMapperForUnitError).message).toBe(
        "Nenhum mapper registrado para o evento 'sale.cogs' na unidade 'unit-a' — " +
          'a contabilidade da unidade não está ativa ou o binding não cobre o evento.',
      );
      expect(postEntry).not.toHaveBeenCalled();
    });
  });
});

// BE-INCR-PACOTE-VALIDADE item 9.3 (F-PV-6 a): leitura sem efeito, MESMA resolução do sync() (composta, depois global).
describe('AccountingSyncService.hasMapper', () => {
  const posting = { postEntry: jest.fn() } as unknown as ConstructorParameters<typeof AccountingSyncService>[0];

  it('escopado: só a unidade registrada tem o mapper', () => {
    const svc = new AccountingSyncService(posting, [{ unitId: 'unit-A', mapper: markedMapper('sale.finalized', 'A') }]);
    expect(svc.hasMapper('unit-A', 'sale.finalized')).toBe(true);
    expect(svc.hasMapper('unit-B', 'sale.finalized')).toBe(false);
    expect(svc.hasMapper('unit-A', 'sale.package.expired')).toBe(false);
  });

  it('global (registro plain): qualquer unidade', () => {
    const svc = new AccountingSyncService(posting, [markedMapper('sale.package.expired', 'G')]);
    expect(svc.hasMapper('qualquer', 'sale.package.expired')).toBe(true);
  });
});

import { KitInstallService } from '../../features/sectorKits/services/KitInstallService';
import { SectorKitPolicy } from '../../features/sectorKits/policies/SectorKitPolicy';
import type { IKitInstallationRepository } from '../../features/sectorKits/repositories/IKitInstallationRepository';
import type { BindingScope } from '../../features/accountingBinding/public/bindingScope.types';

const findFirstAccountingBinding = jest.fn();
const findManyAccount = jest.fn();
const disconnect = jest.fn(async () => {});
const reload = jest.fn(async () => {});
const compile = jest.fn();
const getAccountingBindingCompileService = jest.fn((_scope?: BindingScope) => ({ compile }));

/**
 * BE-INCR-KIT-SETOR PR-2 (emenda E-4): o CLI virou alias do `installSectorKitCli`, que instala pelo
 * `KitInstallService`. Só os mocks mudam: o serviço é o REAL, montado sobre o `compile` acima e sobre portas
 * que leem o mesmo `prisma.account.findMany` mockado (o plano da unidade). O kit v1 é vazio, então os passos de
 * extensão, contas-padrão, padrões fiscais e referencial não chamam porta nenhuma; o período responde OPEN.
 */
let lastChart: Promise<Array<{ code: string; nature: string; acceptsEntries: boolean }> | undefined> = Promise.resolve([]);
function memoryKitRepo(): IKitInstallationRepository {
  let row: { id: string; kitKey: string; kitVersion: number; status: string; steps: string } | null = null;
  return {
    findByScope: async () => row as never,
    begin: async (_scope: BindingScope, kit: { kitKey: string; kitVersion: number }) => {
      row = row ? { ...row, status: 'INSTALLING' } : { id: 'k1', ...kit, status: 'INSTALLING', steps: '{"lastCompletedStep":0,"warnings":[]}' };
      return row as never;
    },
    saveSteps: async (_s: BindingScope, _id: string, steps: unknown) => ({ ...row!, steps: JSON.stringify(steps) }) as never,
    finish: async (_s: BindingScope, _id: string, status: string) => ({ ...row!, status }) as never,
    advanceVersion: async () => 1, // PR-4 — não exercitado aqui
    findAllInstalled: async () => [],
    runTransaction: async <T,>(fn: (tx: never) => Promise<T>) => fn({} as never),
  };
}
const getKitInstallService = jest.fn(
  (scope: BindingScope) =>
    new KitInstallService(
      new SectorKitPolicy(),
      memoryKitRepo(),
      { findActive: async () => null, findMany: async () => [] },
      getAccountingBindingCompileService(scope),
      {
        listChart: async () => ((await lastChart) ?? []).map((a) => ({ code: a.code, nature: a.nature, acceptsEntries: a.acceptsEntries })),
        installCanonicalChart: async () => {},
        createAccountIfAbsent: async () => 'exists' as const,
        findLiveAccountId: async () => null,
      },
      { status: async () => 'OPEN' as const, seedAndOpen: async () => {} },
      { hasFiscalProfile: async () => true /* E-5: o kit vigente exige perfil fiscal; aqui ele existe */, fillNullScopeSettings: async () => [], fillNullFiscalProfile: async () => [] },
      { catalogLoaded: async () => false, mappedAccountIds: async () => new Set<string>(), batchSet: async () => {} },
      { companyRegime: async () => null, unitRegime: async () => null },
      { append: async () => {} },
    ),
);
const getInstance = jest.fn(() => ({ getAccountingBindingCompileService, getKitInstallService }));

jest.mock('../../lib/prisma', () => ({
  __esModule: true,
  default: {
    accountingBinding: { findFirst: (...a: unknown[]) => findFirstAccountingBinding(...a) },
    account: {
      findMany: (...a: unknown[]) => {
        lastChart = Promise.resolve(findManyAccount(...a));
        return lastChart;
      },
    },
    $disconnect: () => disconnect(),
  },
}));

jest.mock('../../lib/factory', () => ({
  __esModule: true,
  ApplicationFactory: { getInstance: () => getInstance() },
  // LAC-B: o CLI recarrega os mappers depois de instalar (pede a recarga serializada ao `getFactory()`).
  getFactory: () => ({ reloadAccountingMappersSerialized: () => reload() }),
}));

import { parseArgs, runCli } from '../activateAccountingBindingCli';

describe('activateAccountingBindingCli', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  describe('parseArgs', () => {
    it('requires --owner-user-id', () => {
      expect(() => parseArgs(['--unit-id', 'unit-1'])).toThrow(/--owner-user-id/);
    });

    it('requires --unit-id', () => {
      expect(() => parseArgs(['--owner-user-id', 'u1'])).toThrow(/--unit-id/);
    });

    it('defaults actorUserId to ownerUserId and sectorKey to the salon binding sectorKey', () => {
      const args = parseArgs(['--owner-user-id', 'u1', '--unit-id', 'unit-1']);
      expect(args).toMatchObject({ ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1', sectorKey: 'beautySalon' });
    });

    it('honors explicit --actor-user-id and --sector-key', () => {
      const args = parseArgs([
        '--owner-user-id', 'u1', '--unit-id', 'unit-1', '--actor-user-id', 'u2', '--sector-key', 'other',
      ]);
      expect(args).toMatchObject({ ownerUserId: 'u1', actorUserId: 'u2', unitId: 'unit-1', sectorKey: 'other' });
    });
  });

  const argv = ['--owner-user-id', 'u1', '--unit-id', 'unit-1'];

  it('returns 1 and never touches the DB when required flags are missing', async () => {
    const code = await runCli(['--owner-user-id', 'u1']);
    expect(code).toBe(1);
    expect(findFirstAccountingBinding).not.toHaveBeenCalled();
    expect(disconnect).not.toHaveBeenCalled();
  });

  it('is idempotent: an existing Active binding short-circuits to 0 without calling compile()', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce({ id: 'b1', bindingVersion: 3 });
    const code = await runCli(argv);
    expect(code).toBe(0);
    expect(compile).not.toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('fails clearly (exit 1) when the tenant chart of accounts is empty — never seeds accounts itself', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce(null);
    findManyAccount.mockResolvedValueOnce([]);
    const code = await runCli(argv);
    expect(code).toBe(1);
    expect(compile).not.toHaveBeenCalled();
    expect(String((console.error as jest.Mock).mock.calls[0][0])).toMatch(/nenhuma conta encontrada/i);
  });

  it('compiles via the REAL BindingCompileService (same path as POST /compile) against the DB chart', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce(null);
    findManyAccount.mockResolvedValueOnce([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
    compile.mockResolvedValueOnce({
      binding: { id: 'b2', bindingVersion: 1 },
      validation: { ok: true, blocking: [], warnings: [] },
      status: 'Active',
    });

    const code = await runCli(argv);

    expect(code).toBe(0);
    expect(getAccountingBindingCompileService).toHaveBeenCalledWith({
      ownerUserId: 'u1',
      actorUserId: 'u1',
      unitId: 'unit-1',
    });
    const [scope, input] = compile.mock.calls[0];
    expect(scope).toEqual({ ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1' });
    expect(input.sectorKey).toBe('beautySalon');
    expect(input.chart).toEqual([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
    expect(input.eventBindings.length).toBeGreaterThan(0);
    expect(reload).toHaveBeenCalledTimes(1); // L-20261128-063738-1973
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('binding Active mas a recarga dos mappers rejeita ⇒ exit 1 (ACCOUNTING_SYNC_RELOAD_FAILED)', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce(null);
    findManyAccount.mockResolvedValueOnce([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
    compile.mockResolvedValueOnce({
      binding: { id: 'b4', bindingVersion: 1 },
      validation: { ok: true, blocking: [], warnings: [] },
      status: 'Active',
    });
    reload.mockRejectedValueOnce(new Error('registro quebrado'));

    await expect(runCli(argv)).resolves.toBe(1);
    expect(String((console.error as jest.Mock).mock.calls[0][0])).toMatch(/ACCOUNTING_SYNC_RELOAD_FAILED.*registro quebrado/);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it('fails clearly (exit 1) when compile() lands on Draft (blocking validation issues)', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce(null);
    findManyAccount.mockResolvedValueOnce([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
    compile.mockResolvedValueOnce({
      binding: { id: 'b3', bindingVersion: 1 },
      validation: { ok: false, blocking: [{ code: 'ACCOUNT_NOT_FOUND', message: 'conta ausente' }], warnings: [] },
      coverage: { unitId: 'unit-1', sectorKey: 'beautySalon', boundEventKeys: [], emittableEventKeys: [], missing: [], orphan: [] },
      status: 'Draft',
    });

    const code = await runCli(argv);
    expect(code).toBe(1);
    expect(String((console.error as jest.Mock).mock.calls[0][0])).toMatch(/Draft/);
  });

  it('disconnects Prisma even when compile() throws', async () => {
    findFirstAccountingBinding.mockResolvedValueOnce(null);
    findManyAccount.mockResolvedValueOnce([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
    compile.mockRejectedValueOnce(new Error('boom'));

    const code = await runCli(argv);
    expect(code).toBe(1);
    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  /**
   * BE-INCR-P2-VERTICAL-CLINICA, comportamento 6 (F-P2-7 → RATIFICADO (a)). Par vermelho→verde
   * contra o footgun verificado no BRIEF: ANTES deste registry, `--sector-key aestheticClinic`
   * compilava `SALE_BINDING_V1` (o binding do SALÃO) sob o rótulo da clínica, sem erro nenhum.
   */
  describe('registry sectorKey → {binding, operationalSchema} (F-P2-7a)', () => {
    it('sectorKey desconhecido falha claro (exit 1) e NUNCA toca o banco', async () => {
      const code = await runCli(['--owner-user-id', 'u1', '--unit-id', 'unit-1', '--sector-key', 'petShop']);

      expect(code).toBe(1);
      expect(findFirstAccountingBinding).not.toHaveBeenCalled();
      expect(findManyAccount).not.toHaveBeenCalled();
      expect(compile).not.toHaveBeenCalled();
      expect(String((console.error as jest.Mock).mock.calls[0][0])).toMatch(/petShop/);
    });

    it("--sector-key aestheticClinic compila o payload da CLÍNICA, não o do salão (fecha o footgun)", async () => {
      findFirstAccountingBinding.mockResolvedValueOnce(null);
      findManyAccount.mockResolvedValueOnce([{ code: '1.1.1', nature: 'Asset', acceptsEntries: true }]);
      compile.mockResolvedValueOnce({
        binding: { id: 'b-clinic', bindingVersion: 1 },
        validation: { ok: true, blocking: [], warnings: [] },
        coverage: { unitId: 'unit-1', sectorKey: 'aestheticClinic', boundEventKeys: [], emittableEventKeys: [], missing: [], orphan: [] },
        status: 'Active',
      });

      const code = await runCli(['--owner-user-id', 'u1', '--unit-id', 'unit-1', '--sector-key', 'aestheticClinic']);

      expect(code).toBe(0);
      const [, input] = compile.mock.calls[0];
      expect(input.sectorKey).toBe('aestheticClinic');
      // O ponto do fork: o payload é o da clínica, não o `SALE_BINDING_V1` hardcoded de antes —
      // nenhum descriptionTemplate carrega o texto "salão" (o binding do vertical 1).
      expect(input.eventBindings.some((eb: { descriptionTemplate?: string }) => eb.descriptionTemplate?.toLowerCase().includes('salão'))).toBe(false);
      expect(input.eventBindings.some((eb: { descriptionTemplate?: string }) => eb.descriptionTemplate?.toLowerCase().includes('clínica'))).toBe(true);
      expect(Object.keys(input.operationalSchema)).toEqual(
        expect.arrayContaining(['sale.finalized', 'sale.settled', 'sale.returned', 'sale.package.sold', 'sale.cogs']),
      );
    });
  });
});

import { ForbiddenError, ValidationError } from '../../../lib/errors';
import { buildKitChartPort, ecdChartStructureRule } from '../../../lib/factory';
import type { BindingScope } from '../../accountingBinding/public/bindingScope.types';
import { SectorKitV1Schema } from '../dtos/SectorKitDto';
import { BEAUTY_SALON_KIT_V1 } from '../domain/kits/beautySalon/kit.v1';
import { KitInstallStepFailedError } from '../models/kitInstallTypes';
import type { IKitInstallationRepository } from '../repositories/IKitInstallationRepository';
import { KitInstallService } from '../services/KitInstallService';

/**
 * Unidade do `KitInstallService` (BE-INCR-KIT-SETOR PR-2): a ORDEM dos 7 passos (emenda E-1), o que cada um
 * chama, a falha por exceção (item 14) e o pré-check do perfil fiscal (E-5). Portas são dublês que registram a
 * chamada; o caminho com banco real está em `KitInstallService.integration.test.ts`.
 */
const scope: BindingScope = { ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1' };
const KIT = SectorKitV1Schema.parse({
  ...BEAUTY_SALON_KIT_V1,
  chartExtension: [{ code: '4.8', name: 'Despesas Bancárias', nature: 'Expense', acceptsEntries: true }],
  roleDefaults: { scopeSettings: { bankChargeExpenseAccountCode: '4.8' }, fiscalProfile: { irpjDespesaAccountCode: '4.8' } },
  serviceFiscalDefaults: [{ key: 'cabeleireiro', label: 'Cabeleireiro', cTribNac: '060101', sinonimos: ['corte'], fonte: 'LC 116 6.01' }], // PR-K3: catálogo — o passo 6 não grava nada
  referential: [{ regime: 'SIMPLES', mappingVersion: '2026', entries: [{ accountCode: '4.8', referentialCode: 'R', label: 'r' }] }],
});
const INPUT = { kitKey: 'beautySalon', ano: 2026, installChartIfEmpty: true, openCurrentPeriodIfMissing: true, today: '2026-10-08' };

function build(opts: { failOn?: string; compileStatus?: 'Active' | 'Draft'; chart?: number; canInstall?: boolean; hasFiscalProfile?: boolean } = {}) {
  const calls: string[] = [];
  const hit = async <T,>(name: string, value: T): Promise<T> => {
    calls.push(name);
    if (opts.failOn === name) throw new Error(`falha injetada em ${name}`);
    return value;
  };
  let row: { id: string; kitKey: string; kitVersion: number; status: string; steps: string } | null = null;
  const repo: IKitInstallationRepository = {
    findByScope: async () => row as never,
    begin: async (_s, kit) => {
      row = row ? { ...row, status: 'INSTALLING' } : { id: 'k1', ...kit, status: 'INSTALLING', steps: '{"lastCompletedStep":0,"warnings":[]}' };
      return row as never;
    },
    saveSteps: async (_s, _id, steps) => {
      row = { ...row!, steps: JSON.stringify(steps) };
      return row as never;
    },
    finish: async (_s, _id, status, steps) => {
      calls.push(`finish:${status}`);
      row = { ...row!, status, steps: JSON.stringify(steps) };
      return row as never;
    },
    advanceVersion: async () => 1, // PR-4 — não exercitado aqui
    findAllInstalled: async () => [],
    runTransaction: async (fn) => fn({} as never),
  };
  const compile = jest.fn(async () => {
    await hit('compile', null);
    return {
      status: opts.compileStatus ?? 'Active',
      binding: { bindingVersion: 3 },
      validation: { ok: opts.compileStatus !== 'Draft', blocking: [], warnings: [] },
      coverage: { missing: [] },
    } as never;
  });
  const service = new KitInstallService(
    { canInstallKit: () => opts.canInstall ?? true, canManageKit: () => true, canReadServiceFiscalSuggestions: () => true, canReadKitTrace: () => true },
    repo,
    { findActive: async () => null, findMany: async () => [] },
    { compile },
    {
      listChart: () => hit('listChart', Array.from({ length: opts.chart ?? 0 }, () => ({ code: 'x', nature: 'Asset', acceptsEntries: true }))),
      installCanonicalChart: () => hit('installCanonicalChart', undefined),
      createAccountIfAbsent: () => hit('createAccountIfAbsent', 'created' as const),
      findLiveAccountId: (code) => hit(`findLiveAccountId:${code}`, `id-${code}`),
    },
    { status: () => hit('period.status', 'MISSING' as const), seedAndOpen: () => hit('seedAndOpen', undefined) },
    {
      hasFiscalProfile: () => hit('hasFiscalProfile', opts.hasFiscalProfile ?? true),
      fillNullScopeSettings: () => hit('fillNullScopeSettings', []),
      fillNullFiscalProfile: () => hit('fillNullFiscalProfile', []),
    },
    {
      catalogLoaded: () => hit('catalogLoaded', true),
      mappedAccountIds: () => hit('mappedAccountIds', new Set<string>()),
      batchSet: () => hit('batchSet', undefined),
    },
    { companyRegime: () => hit('companyRegime', 'SIMPLES' as const), unitRegime: () => hit('unitRegime', null) },
    { append: async (_tx, _s, e) => void calls.push(`audit:${e.eventType}`) },
    () => [KIT],
  );
  return { service, calls, compile, row: () => row };
}

describe('KitInstallService.install', () => {
  it('7 passos na ordem da emenda E-1: plano, extensão, contas-padrão, PERÍODO, COMPILE, [6 vazio], referencial', async () => {
    const b = build();
    await expect(b.service.install(scope, INPUT)).resolves.toMatchObject({ status: 'INSTALLED', bindingVersion: 3 });
    const marcos = ['installCanonicalChart', 'createAccountIfAbsent', 'fillNullScopeSettings', 'fillNullFiscalProfile', 'seedAndOpen', 'compile', 'batchSet', 'finish:INSTALLED', 'audit:kit.installed'];
    expect(b.calls.filter((c) => marcos.includes(c))).toEqual(marcos);
  });

  it('falha por exceção no passo 7 ⇒ KitInstallStepFailedError(7), FAILED com steps=6 e kit.install_failed', async () => {
    const b = build({ failOn: 'batchSet' });
    const erro = await b.service.install(scope, INPUT).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(KitInstallStepFailedError);
    expect((erro as KitInstallStepFailedError).step).toBe(7);
    expect(b.row()).toMatchObject({ status: 'FAILED', steps: '{"lastCompletedStep":6,"warnings":[]}' });
    expect(b.calls.slice(-2)).toEqual(['finish:FAILED', 'audit:kit.install_failed']);
  });

  it('compile Draft (E-7) ⇒ COMPILE_DRAFT, FAILED com steps=4, sem passos 6–7', async () => {
    const b = build({ compileStatus: 'Draft' });
    await expect(b.service.install(scope, INPUT)).resolves.toMatchObject({ status: 'COMPILE_DRAFT', kit: { status: 'FAILED' } });
    expect(JSON.parse(b.row()!.steps).lastCompletedStep).toBe(4);
    expect(b.calls).not.toContain('batchSet');
  });

  it('o CLI (flags false) nunca instala plano nem abre período', async () => {
    const b = build({ chart: 3 });
    await b.service.install(scope, { ...INPUT, installChartIfEmpty: false, openCurrentPeriodIfMissing: false });
    expect(b.calls).not.toContain('installCanonicalChart');
    expect(b.calls).not.toContain('seedAndOpen');
  });

  it('policy nega ⇒ ForbiddenError antes de qualquer porta', async () => {
    const b = build({ canInstall: false });
    await expect(b.service.install(scope, INPUT)).rejects.toThrow(ForbiddenError);
    expect(b.calls).toEqual([]);
  });

  it('pré-check E-5: kit com contas fiscais e unidade sem perfil ⇒ KIT_FISCAL_PROFILE_REQUIRED; o v1 publicado não exige', async () => {
    expect((await build({ hasFiscalProfile: false }).service.preconditions(KIT)).map((i) => i.code)).toEqual(['KIT_FISCAL_PROFILE_REQUIRED']);
    expect(await build({ hasFiscalProfile: true }).service.preconditions(KIT)).toEqual([]);
    expect(await build({ hasFiscalProfile: false }).service.preconditions(BEAUTY_SALON_KIT_V1)).toEqual([]);
  });
});

/** Tipos dos dublês pela própria porta: a fronteira do sectorKits não deixa importar os da accounting. */
type PortaArgs = Parameters<typeof buildKitChartPort>;
const escopoDaPorta: PortaArgs[2] = { ...scope, ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };

/**
 * PAIS-NA-BORDA F1, A′3 (R3.7): a porta do plano do kit cobra a regra de estrutura da ECD antes de criar conta nova.
 * Regra real (a da factory) e repositório dublê: o que se prova é a composição, sem banco.
 */
describe('buildKitChartPort: regra da ECD na criação de conta', () => {
  const existentes = { '2': false, '2.1': false, '2.1.3': false, '2.1.3.01': true } as Record<string, boolean>;

  function montar() {
    const findByCode = jest.fn(async (_s: unknown, code: string) => (code in existentes ? { id: `id-${code}`, code, acceptsEntries: existentes[code] } : null));
    const create = jest.fn(async (data: unknown) => data);
    const regra = { assertNewAccount: jest.fn(ecdChartStructureRule.assertNewAccount.bind(ecdChartStructureRule)) };
    const port = buildKitChartPort({ findByCode, create } as unknown as PortaArgs[0], {} as PortaArgs[1], escopoDaPorta, regra);
    return { port, create, regra };
  }
  const conta = (code: string) => ({ code, name: 'Conta (teste)', nature: 'Liability' as const, acceptsEntries: true });
  const PUBLICADO_POS_L8 = { publicadoPreL8: false };

  it('2.1.9 analítica (3 níveis) ⇒ ValidationError da ECD, sem create', async () => {
    const { port, create } = montar();
    const erro = await port.createAccountIfAbsent(conta('2.1.9'), PUBLICADO_POS_L8).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ValidationError);
    expect((erro as Error).message).toMatch(/REGRA_VALIDA_NIVEL_CONTAS/);
    expect(create).not.toHaveBeenCalled();
  });

  it('2.1.3.09 com a 2.1.3 sintética ⇒ created', async () => {
    const { port, create, regra } = montar();
    await expect(port.createAccountIfAbsent(conta('2.1.3.09'), PUBLICADO_POS_L8)).resolves.toBe('created');
    expect(regra.assertNewAccount).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', unitId: 'unit-1', code: '2.1.3.09', acceptsEntries: true }));
  });

  it('conta existente ⇒ exists, sem chamar a regra', async () => {
    const { port, create, regra } = montar();
    await expect(port.createAccountIfAbsent(conta('2.1.3.01'), PUBLICADO_POS_L8)).resolves.toBe('exists');
    expect(regra.assertNewAccount).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('kit publicado antes da L8 ⇒ cria a 2.1.9 sem chamar a regra', async () => {
    const { port, create, regra } = montar();
    await expect(port.createAccountIfAbsent(conta('2.1.9'), { publicadoPreL8: true })).resolves.toBe('created');
    expect(regra.assertNewAccount).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
  });
});

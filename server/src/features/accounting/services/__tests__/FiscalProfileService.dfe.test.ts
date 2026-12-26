/**
 * BE-INCR-DFE PR-1 (BRIEF itens 6–9) — FiscalProfileService com os campos do emitente + D1f configurável.
 * Repo FALSO: prova a lógica do serviço (status de emissão, default por regime, d1fConfirmado, audit);
 * o schema é provado em FiscalDocument.integration.test.ts (repos reais).
 */
import { FiscalProfileService, fiscalProfileEmissaoStatus, D1F_FIELDS } from '../FiscalProfileService';
import type { ICompanyFiscalProfileRepository } from '../../repositories/ICompanyFiscalProfileRepository';
import { ServiceFiscalProfileService } from '../ServiceFiscalProfileService';
import { UpsertFiscalProfileSchema } from '../../dtos/FiscalProfileDto';
import { UpsertServiceFiscalProfileSchema } from '../../dtos/ServiceFiscalProfileDto';
import { canonicalizeAuditPayload } from '../../../platform/domain/audit/auditCanonical';
import { ACCOUNTING_AUDIT_EVENTS } from '../../domain/audit/accountingAuditEvents';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../../lib/errors';
import type { AccountingScope } from '../../../platform/public/accountingScope.types';
import type { IFiscalProfileRepository, FiscalProfileData } from '../../repositories/IFiscalProfileRepository';
import type { IServiceFiscalProfileRepository, ServiceFiscalProfileData } from '../../repositories/IServiceFiscalProfileRepository';
import type { IAccountRepository } from '../../repositories/IAccountRepository';
import type { IAccountingPolicy } from '../../policies/IAccountingPolicy';
import type { AuditService } from '../../../platform/public/audit';
import type { IAccountantAssignmentRepository } from '../../repositories/IAccountantAssignmentRepository';
import type { IAccountingPolicyVersionRepository } from '../../repositories/IAccountingPolicyVersionRepository';
import type { FiscalProfile, Prisma, ServiceFiscalProfile } from 'generated/prisma';

import { fotografiaSemente, legalParamsSemente } from '@test/helpers/legalParams';
import { IssExtintoError } from '../../models/issTransicao';
import { SemLinhaVigenteError } from '../../../legalParameters/models/legalParameter';
const scope: AccountingScope = { ownerUserId: 'u1', actorUserId: 'u1', unitId: 'unit-1', ledgerCode: 'DEFAULT', baseCurrencyCode: 'BRL', timeZone: 'America/Sao_Paulo' };

function rowFrom(data: Partial<FiscalProfileData> & { regimeTributario: string }): FiscalProfile {
  return {
    id: 'fp-1', userId: 'u1', unitId: 'unit-1',
    icmsContribuinte: false, pisCofinsRegime: data.regimeTributario === 'SIMPLES' ? 'SIMPLES' : 'CUMULATIVO',
    pisCofinsCreditExcludesIcms: true, pisCofinsCreditIncludesIpi: false, pisCofinsCreditFromSimplesSupplier: false,
    icmsRecuperavelAccountId: null, pisCofinsRecuperavelAccountId: null, partnerAccountRef: null,
    codMun: null, inscricaoMunicipal: null, cnae: null, dpsSerie: 1, regEspTrib: 0, regApTribSN: null, issAliquotaBp: null,
    issRetidoTomadorPj: false, pacoteFatoGerador: 'CONSUMO', ibsCbsInformar: true, ibsCbsCst: null, ibsCbsClassTrib: null,
    pTotTribFedCent: null, pTotTribEstCent: null, pTotTribMunCent: null, pTotTribSNCent: null, emissaoForaDoMes: 'AVISAR', d1fConfirmado: false,
    createdById: 'u1', updatedById: 'u1', createdAt: new Date('2026-09-17T00:00:00Z'), updatedAt: new Date('2026-09-17T00:00:00Z'), deletedAt: null,
    ...data,
  } as FiscalProfile;
}

function build(opts: { existing?: FiscalProfile | null; canManage?: boolean; regimeEmpresa?: string | null; legalParams?: { fotografia: (t: readonly string[]) => Promise<never[]> } } = {}) {
  let stored: FiscalProfile | null = opts.existing ?? null;
  const repo: IFiscalProfileRepository = {
    findByScope: jest.fn(async () => stored),
    upsert: jest.fn(async (_s, data) => {
      stored = rowFrom({ ...(stored ?? {}), ...data } as FiscalProfileData & { regimeTributario: string });
      return stored;
    }),
    softDelete: jest.fn(async () => 1),
    runTransaction: jest.fn(async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => fn({} as Prisma.TransactionClient)),
  } as unknown as IFiscalProfileRepository;
  const accounts = { findById: jest.fn(async () => null) } as unknown as IAccountRepository;
  const policy = {
    canReadFiscalProfile: jest.fn(() => true),
    canManageFiscalProfile: jest.fn(() => opts.canManage ?? true),
  } as unknown as IAccountingPolicy;
  const append = jest.fn(async () => undefined);
  const audit = { append } as unknown as AuditService;
  // X13 PR-2: perfil da EMPRESA no ano corrente (itens 15/17) — `null` = sem perfil da empresa.
  const companyRepo = {
    findByYear: jest.fn(async () => (opts.regimeEmpresa ? { regime: opts.regimeEmpresa } : null)),
    findLatestUpToYear: jest.fn(async (_s: unknown, ano: number) => (opts.regimeEmpresa ? { regime: opts.regimeEmpresa, anoCalendario: ano } : null)),
  } as unknown as ICompanyFiscalProfileRepository;
  // GOV-CONTADOR política versionada: sem contador ativo (F-GOV-4 a) — o PUT aplica e grava a versão APPLIED.
  const assignmentRepo = { findActive: jest.fn(async () => null) } as unknown as IAccountantAssignmentRepository;
  const policyVersionRepo = {
    findPending: jest.fn(async () => null),
    nextVersion: jest.fn(async () => 1),
    create: jest.fn(async () => ({ id: 'pv-1' })),
    setAppliedSnapshot: jest.fn(async () => ({ id: 'pv-1' })),
  } as unknown as IAccountingPolicyVersionRepository;
  return {
    svc: new FiscalProfileService(repo, accounts, policy, audit, companyRepo, assignmentRepo, policyVersionRepo, (opts.legalParams ?? legalParamsSemente) as never),
    repo, append, companyRepo, accounts,
  };
}

describe('fiscalProfileEmissaoStatus (BRIEF item 7 — função pura)', () => {
  it('perfil X6 puro (só custo) → incompleto: falta codMun e os 3 pTotTrib (não-optante, RN E0713) e CST/cClassTrib (ibsCbsInformar=true)', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'REAL' }));
    expect(s.completo).toBe(false);
    expect(s.faltantes).toEqual(['codMun', 'pTotTribFedCent', 'pTotTribEstCent', 'pTotTribMunCent', 'ibsCbsCst', 'ibsCbsClassTrib']);
    expect(s.pendingExternalValidation).toEqual([...D1F_FIELDS]);
  });

  it('SIMPLES exige pTotTribSNCent (RN E0712) e, com IBSCBS desligado, não pede CST/cClassTrib', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', ibsCbsInformar: false }), 'SIMPLES');
    expect(s.faltantes).toEqual(['pTotTribSNCent']);
    expect(s.avisos).toEqual([expect.stringContaining('01/01/2027')]);
  });

  it('aviso de IBS/CBS some com o grupo ligado e não aparece para MEI', () => {
    const simples = { regimeTributario: 'SIMPLES' as const, codMun: '3550308' };
    expect(fiscalProfileEmissaoStatus(rowFrom({ ...simples, ibsCbsInformar: true })).avisos).toEqual([]);
    expect(fiscalProfileEmissaoStatus(rowFrom({ ...simples, ibsCbsInformar: false }), 'MEI').avisos).toEqual([]);
  });

  it('empresa que nunca teve perfil (null): o aviso pede o cadastro, sem presumir ME/EPP; ME/EPP conhecido recebe o dos códigos', () => {
    const simples = rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', ibsCbsInformar: false });
    expect(fiscalProfileEmissaoStatus(simples, null).avisos).toEqual([expect.stringContaining('Cadastre o perfil fiscal da empresa')]);
    expect(fiscalProfileEmissaoStatus(simples, 'SIMPLES').avisos).toEqual([expect.stringContaining('Peça ao contador')]);
  });

  it('completo quando tudo que a DPS exige está lá; pendingExternalValidation esvazia com d1fConfirmado', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'REAL', codMun: '3550308', pTotTribFedCent: 1300, pTotTribEstCent: 0, pTotTribMunCent: 500, ibsCbsCst: '000', ibsCbsClassTrib: '000001', d1fConfirmado: true }));
    expect(s).toEqual({ completo: true, faltantes: [], pendingExternalValidation: [], avisos: [], regimeEmpresa: null, regimeHerdado: null, opSimpNac: 1 });
  });
});

/** `emissao` do GET com o relógio em `agora` e os perfis da empresa por ano; a unidade é SIMPLES sem IBS/CBS por padrão. */
async function emissaoEm(agora: string, perfis: Record<number, string>, unidade: Partial<FiscalProfileData> = {}, exclusaoEm: string | null = null) {
  jest.useFakeTimers({ now: new Date(agora), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance'] });
  try {
    const { svc, companyRepo } = build({ existing: rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', ibsCbsInformar: false, ...unidade }) });
    (companyRepo.findLatestUpToYear as jest.Mock).mockImplementation(async (_s: unknown, ano: number) => {
      const ultimo = Math.max(...Object.keys(perfis).map(Number).filter((a) => a <= ano));
      return perfis[ultimo] ? { regime: perfis[ultimo], anoCalendario: ultimo, simplesExclusaoEfeitosEm: exclusaoEm } : null;
    });
    return (await svc.get(scope))?.emissao;
  } finally {
    jest.useRealTimers();
  }
}

describe('FiscalProfileService — BE-INCR-DFE (itens 6/7/9)', () => {
  it('PUT sem ibsCbsInformar: default true fora do SIMPLES e false no SIMPLES (leiaute [336]: Simples só 2027); marca d1fConfirmado', async () => {
    const real = build();
    const v1 = await real.svc.upsert(scope, UpsertFiscalProfileSchema.parse({ unitId: 'unit-1', regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO' }));
    expect(v1.ibsCbsInformar).toBe(true);
    expect(v1.d1fConfirmado).toBe(true);
    expect(v1.emissao.pendingExternalValidation).toEqual([]);
    const sn = build();
    const v2 = await sn.svc.upsert(scope, UpsertFiscalProfileSchema.parse({ unitId: 'unit-1', regimeTributario: 'SIMPLES', icmsContribuinte: false, pisCofinsRegime: 'SIMPLES' }));
    expect(v2.ibsCbsInformar).toBe(false);
  });

  it('GET de perfil X6 existente (linha pré-DFE) devolve emissao.completo=false com faltantes e os 14 campos D1f pendentes (12 do X10b + 2 prazos do X11 item 2)', async () => {
    const { svc } = build({ existing: rowFrom({ regimeTributario: 'PRESUMIDO' }) });
    const v = await svc.get(scope);
    expect(v?.emissao.completo).toBe(false);
    expect(v?.emissao.faltantes).toContain('codMun');
    expect(v?.emissao.pendingExternalValidation).toHaveLength(14);
  });

  // Revisão rodada 2 do #1637 (A4): nada cria o perfil da empresa de 2027; na virada vale o de 2026, se não contradiz a unidade.
  it.each([
    ['SIMPLES', 'SIMPLES', '2026-12-20T15:00:00Z', 'SIMPLES', 3, ['Peça ao contador']],
    ['SIMPLES', 'SIMPLES', '2027-01-02T15:00:00Z', 'SIMPLES', 3, ['(Simples Nacional ME/EPP) veio do perfil de 2026', 'Peça ao contador']],
    ['MEI', 'SIMPLES', '2026-12-20T15:00:00Z', 'MEI', 2, []],
    ['MEI', 'SIMPLES', '2027-01-02T15:00:00Z', 'MEI', 2, ['(MEI) veio do perfil de 2026']],
    ['PRESUMIDO', 'PRESUMIDO', '2027-01-02T15:00:00Z', 'PRESUMIDO', 1, ['(Lucro Presumido) veio do perfil de 2026']],
    ['PRESUMIDO', 'SIMPLES', '2027-01-02T15:00:00Z', null, 3, []], // recusada: o cadastro da empresa é uma das saídas do faltante
    ['MEI', 'PRESUMIDO', '2027-01-02T15:00:00Z', null, 1, []],
  ])('empresa %s só com perfil de 2026, unidade %s, relógio %s → regime %s, opSimpNac %s', async (empresa, unidade, agora, regime, opSimpNac, avisos) => {
    const emissao = await emissaoEm(agora, { [2026]: empresa }, { regimeTributario: unidade });
    expect(emissao).toMatchObject({ regimeEmpresa: regime, opSimpNac });
    expect(emissao?.avisos).toEqual(avisos.map((a) => expect.stringContaining(a)));
  });

  // L-20261216-150923-c602: MEI e ME/EPP têm a mesma unidade (SIMPLES), e a troca de um para o outro na virada não aparece.
  describe('regime herdado do ano anterior (L-20261216-150923-c602)', () => {
    const CONFIRA = 'cadastre o perfil da empresa de 2027 em vez de mexer aqui';
    const comoMeEpp = { pTotTribSNCent: 600, regApTribSN: 1, issAliquotaBp: 200, issRetidoTomadorPj: true, regEspTrib: 3, ibsCbsInformar: true };

    it('MEI 2026 que virou ME/EPP em 2027: toda exigência do MEI manda conferir o cadastro antes de limpar', async () => {
      const em2027 = await emissaoEm('2027-01-02T15:00:00Z', { 2026: 'MEI' }, comoMeEpp);
      expect(em2027?.regimeHerdado).toEqual({ anoPerfil: 2026, anoEmissao: 2027 });
      expect(em2027?.faltantes).toHaveLength(6);
      for (const f of em2027?.faltantes ?? []) expect(f).toContain(CONFIRA);
      const em2026 = await emissaoEm('2026-12-20T15:00:00Z', { 2026: 'MEI' }, comoMeEpp);
      expect(em2026?.regimeHerdado).toBeNull();
      expect(em2026?.faltantes).toContain('pTotTribSNCent — MEI não informa pTotTribSN (E0710): limpe no perfil');
    });

    it('ME/EPP 2026 que virou MEI em 2027: a falta do pTotTribSN manda conferir o cadastro', async () => {
      expect((await emissaoEm('2027-01-02T15:00:00Z', { 2026: 'SIMPLES' }))?.faltantes).toEqual([expect.stringMatching(new RegExp(`^pTotTribSNCent — .*${CONFIRA}$`))]);
      expect((await emissaoEm('2026-12-20T15:00:00Z', { 2026: 'SIMPLES' }))?.faltantes).toEqual(['pTotTribSNCent']);
    });

    it.each([['SIMPLES', 3], ['MEI', 2]])('com o perfil de 2027 cadastrado (%s) o aviso some e vale o regime novo', async (novo, opSimpNac) => {
      const e = await emissaoEm('2027-01-02T15:00:00Z', { 2026: novo === 'MEI' ? 'SIMPLES' : 'MEI', 2027: novo });
      expect(e).toMatchObject({ regimeEmpresa: novo, regimeHerdado: null, opSimpNac });
      expect(e?.avisos.join()).not.toContain('veio do perfil');
    });
  });

  // L-20261225-172540-8174 e L-20261225-172558-9823 (dono, questionário, 25/12/2026: "Recusar a nota").
  describe('unidade ainda no Simples com a empresa fora dele: a NFS-e é recusada até trocar o regime', () => {
    const pronta = { pTotTribSNCent: 600 }; // sem a recusa, este perfil estaria completo

    it.each(['PRESUMIDO', 'REAL'])('empresa %s no ano: falta trocar o regime, e nenhum campo do Simples é pedido', async (empresa) => {
      for (const [agora, ano] of [['2026-12-20T15:00:00Z', 2026], ['2027-01-02T15:00:00Z', 2027]] as const) {
        const e = await emissaoEm(agora, { [ano]: empresa });
        expect(e).toMatchObject({ completo: false, avisos: [], regimeEmpresa: empresa });
        expect(e?.faltantes).toEqual([expect.stringMatching(/^regimeTributario — .*troque o regime da unidade/)]);
        expect(e?.faltantes[0]).not.toContain('cadastre o perfil da empresa'); // o perfil do ano já existe
      }
    });

    it('empresa no Presumido só no perfil de 2026, em 2027: recusa e diz as duas saídas', async () => {
      const e = await emissaoEm('2027-01-02T15:00:00Z', { 2026: 'PRESUMIDO' }, pronta);
      expect(e).toMatchObject({ completo: false, avisos: [] });
      expect(e?.faltantes).toEqual([expect.stringMatching(/perfil de 2026.*troque o regime da unidade.*cadastre o perfil da empresa de 2027/)]);
    });

    it('exclusão do Simples: recusa a partir do dia dos efeitos, não antes', async () => {
      const em = (agora: string) => emissaoEm(agora, { 2026: 'SIMPLES' }, { ...pronta, ibsCbsInformar: true, ibsCbsCst: '000', ibsCbsClassTrib: '000001' }, '2026-10-01');
      expect(await em('2026-09-30T15:00:00Z')).toMatchObject({ completo: true, faltantes: [], opSimpNac: 3 });
      const noDia = await em('2026-10-01T15:00:00Z');
      expect(noDia).toMatchObject({ completo: false, regimeEmpresa: null });
      expect(noDia?.faltantes).toEqual([expect.stringMatching(/^regimeTributario — .*01\/10\/2026.*LC 123\/2006, art\. 32.*troque o regime da unidade/)]);
    });

    it('o dia dos efeitos é o do fuso da unidade: 01/10 às 01:00 UTC ainda é 30/09 em São Paulo', async () => {
      expect((await emissaoEm('2026-10-01T01:00:00Z', { 2026: 'SIMPLES' }, pronta, '2026-10-01'))?.completo).toBe(true);
    });

    it('exclusão que vale desde 01/01 do ano seguinte: recusa no ano novo sem perfil e aponta o cadastro da empresa', async () => {
      expect((await emissaoEm('2026-12-20T15:00:00Z', { 2026: 'SIMPLES' }, pronta, '2027-01-01'))?.completo).toBe(true);
      const e = await emissaoEm('2027-01-02T15:00:00Z', { 2026: 'SIMPLES' }, pronta, '2027-01-01');
      expect(e?.faltantes).toEqual([expect.stringMatching(/01\/01\/2027.*cadastre o perfil da empresa de 2027/)]);
    });

    it('unidade já fora do Simples: a exclusão em efeito não cobra nada, e a nota sai como não optante', async () => {
      const completa = { regimeTributario: 'PRESUMIDO' as const, pTotTribFedCent: 1, pTotTribEstCent: 1, pTotTribMunCent: 1 };
      const e = await emissaoEm('2026-10-02T15:00:00Z', { 2026: 'SIMPLES' }, completa, '2026-10-01');
      expect(e).toMatchObject({ completo: true, faltantes: [], avisos: [], regimeEmpresa: null, opSimpNac: 1 });
    });
  });

  it('audit fiscal_profile.updated leva os campos DFE como string, sem IM/CNAE (texto livre) — e a allowlist os mantém', async () => {
    const { svc, append } = build();
    await svc.upsert(scope, UpsertFiscalProfileSchema.parse({ unitId: 'unit-1', regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO', codMun: '3550308', inscricaoMunicipal: 'IM-123', cnae: '9602501', issAliquotaBp: 500, pTotTribFedCent: 1300, pTotTribEstCent: 0, pTotTribMunCent: 500 }));
    const call = (append as jest.Mock).mock.calls[0][2];
    expect(call.eventType).toBe('fiscal_profile.updated');
    expect(call.payload).toMatchObject({ codMun: '3550308', issAliquotaBp: '500', pTotTribFedCent: '1300', ibsCbsInformar: 'true', pacoteFatoGerador: 'CONSUMO', emissaoForaDoMes: 'AVISAR' });
    expect(call.payload).not.toHaveProperty('inscricaoMunicipal');
    expect(call.payload).not.toHaveProperty('cnae');
    const kept = JSON.parse(canonicalizeAuditPayload(ACCOUNTING_AUDIT_EVENTS, 'fiscal_profile.updated', call.payload));
    expect(kept).toMatchObject({ codMun: '3550308', issAliquotaBp: '500', emissaoForaDoMes: 'AVISAR' });
  });

  describe('Onda 3.2 #4 — o fim do ISS é a linha de ISS_LIMITE (a checagem do PUT é do serviço, sem literal)', () => {
    const base = { unitId: 'unit-1', regimeTributario: 'REAL' as const, icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO' as const, issAliquotaBp: 300 };
    const doTempo = (iso: string) => jest.useFakeTimers({ now: new Date(iso), doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'hrtime', 'performance'] });
    afterEach(() => jest.useRealTimers());
    /** A semente de ISS_LIMITE, com só o vigenteAte do máximo mudado (a "publicação" da virada). */
    const limite = (ate: string | null) => ({ fotografia: async () => fotografiaSemente(['ISS_LIMITE']).map((l) => (l.chave === 'ALIQUOTA_MAX_BP' ? { ...l, vigenteAte: ate } : l)) as never[] });

    it.each([
      ['2032-12-31', '2033-01-01'],
      ['2033-12-31', '2034-01-01'],
    ])('linha ISS_LIMITE até %s: PUT passa no último dia e é IssExtintoError no dia seguinte (%s)', async (ate, extinto) => {
      const dia = (d: string) => `${d}T12:00:00-03:00`;
      const ultimo = new Date(`${extinto}T00:00:00Z`);
      ultimo.setUTCDate(ultimo.getUTCDate() - 1);
      doTempo(dia(ultimo.toISOString().slice(0, 10)));
      await expect(build({ legalParams: limite(ate) }).svc.upsert(scope, UpsertFiscalProfileSchema.parse(base))).resolves.toBeDefined();
      doTempo(dia(extinto));
      await expect(build({ legalParams: limite(ate) }).svc.upsert(scope, UpsertFiscalProfileSchema.parse(base))).rejects.toBeInstanceOf(IssExtintoError);
    });

    it('alíquota null passa mesmo extinto; sem linha de teto fora do fim publicado ⇒ SemLinhaVigenteError (fail-closed)', async () => {
      doTempo('2040-01-01T12:00:00-03:00');
      await expect(build({ legalParams: limite('2032-12-31') }).svc.upsert(scope, UpsertFiscalProfileSchema.parse({ ...base, issAliquotaBp: null }))).resolves.toBeDefined();
      doTempo('2026-11-24T12:00:00-03:00');
      const semTeto = { fotografia: async () => [] as never[] };
      await expect(build({ legalParams: semTeto }).svc.upsert(scope, UpsertFiscalProfileSchema.parse(base))).rejects.toBeInstanceOf(SemLinhaVigenteError);
    });
  });

  // MODULE-BOUNDARIES PR-1a (dono, 24/11: "Vai para o service"): o máximo da ISS_LIMITE e a lista nacional do pacote saíram do DTO para o validate.
  it('issAliquotaBp acima do máximo da ISS_LIMITE (pAliq [312], RN E0595) e pacoteCTribNac fora da lista nacional → 400 antes de gravar', async () => {
    const { svc, repo } = build();
    const perfil = { unitId: 'unit-1', regimeTributario: 'REAL' as const, icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO' as const };
    await expect(svc.upsert(scope, UpsertFiscalProfileSchema.parse({ ...perfil, issAliquotaBp: 501 }))).rejects.toThrow(
      new ValidationError('issAliquotaBp acima do máximo da tabela ISS_LIMITE (pAliq [312]; RN E0595)'),
    );
    await expect(svc.upsert(scope, UpsertFiscalProfileSchema.parse({ ...perfil, pacoteCTribNac: '999999' }))).rejects.toThrow(
      new ValidationError('pacoteCTribNac fora da lista nacional de serviços (Anexo I MUN.INCID_INFO.SERV.)'),
    );
    expect(repo.upsert).not.toHaveBeenCalled();
    await svc.upsert(scope, UpsertFiscalProfileSchema.parse({ ...perfil, issAliquotaBp: 500, pacoteCTribNac: '060101' }));
    expect(repo.upsert).toHaveBeenCalledTimes(1);
  });

  it('policy: canManageFiscalProfile=false → 403 antes de tocar o repositório', async () => {
    const { svc, repo } = build({ canManage: false });
    await expect(svc.upsert(scope, UpsertFiscalProfileSchema.parse({ unitId: 'unit-1', regimeTributario: 'REAL', icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO' }))).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});

describe('ServiceFiscalProfileService (BRIEF item 8/9)', () => {
  function buildSvc(opts: { canManage?: boolean; ibsCbsCst?: string | null } = {}) {
    const rows = new Map<string, ServiceFiscalProfile>();
    const repo: IServiceFiscalProfileRepository = {
      findByServiceRef: jest.fn(async (_s, ref: string) => rows.get(ref) ?? null),
      findManyByServiceRefs: jest.fn(async (_s, refs: string[]) => refs.map((r) => rows.get(r)).filter(Boolean) as ServiceFiscalProfile[]),
      listByScope: jest.fn(async () => [...rows.values()]),
      upsert: jest.fn(async (_s, ref: string, data: ServiceFiscalProfileData) => {
        const row = { id: `sfp-${ref}`, userId: 'u1', unitId: 'unit-1', serviceRef: ref, cTribMun: null, cNBS: null, cLocPrestacao: null, xDescServ: null, finalidade: null, elegivelHospitalar: false, fundamentoHospitalar: null, ...rows.get(ref), ...data, createdById: 'u1', updatedById: 'u1', createdAt: new Date(), updatedAt: new Date('2026-09-17T00:00:00Z'), deletedAt: null } as ServiceFiscalProfile;
        rows.set(ref, row);
        return row;
      }),
      softDelete: jest.fn(async (_s, ref: string) => (rows.delete(ref) ? 1 : 0)),
      runTransaction: jest.fn(async (fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => fn({} as Prisma.TransactionClient)),
    } as unknown as IServiceFiscalProfileRepository;
    const policy = { canReadFiscalProfile: jest.fn(() => true), canManageServiceFiscalProfile: jest.fn(() => opts.canManage ?? true) } as unknown as IAccountingPolicy;
    const append = jest.fn(async () => undefined);
    const fiscalProfiles = { findByScope: jest.fn(async () => (opts.ibsCbsCst === undefined ? null : { ibsCbsCst: opts.ibsCbsCst })) } as never;
    return { svc: new ServiceFiscalProfileService(repo, policy, { append } as unknown as AuditService, legalParamsSemente, fiscalProfiles), repo, append };
  }

  // MODULE-BOUNDARIES PR-1a (dono, 24/11: "Vai para o service"): a lista nacional saiu do DTO para o upsert.
  it('cTribNac de 6 dígitos fora da lista nacional (069999) → 400 antes de gravar', async () => {
    const { svc, repo } = buildSvc();
    await expect(svc.upsert(scope, 'svc-x', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '069999' }))).rejects.toThrow(
      new ValidationError('cTribNac fora da lista nacional de serviços (Anexo I MUN.INCID_INFO.SERV.)'),
    );
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('upsert idempotente devolve a view com a descrição da lista nacional e audita só códigos', async () => {
    const { svc, append } = buildSvc();
    const v = await svc.upsert(scope, 'svc-corte', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101', cNBS: '126021000' }));
    expect(v.cTribNacDescricao).toBe('Barbearia, cabeleireiros, manicuros, pedicuros e congêneres.');
    expect(v.cIndOp).toBe('030101');
    const call = (append as jest.Mock).mock.calls[0][2];
    expect(call.eventType).toBe('service_fiscal_profile.updated');
    expect(call.payload).toEqual({ serviceRef: 'svc-corte', cTribNac: '060101', cTribMun: '', cNBS: '126021000', cIndOp: '030101', cLocPrestacao: '', cClassTrib: '', finalidade: '', elegivelHospitalar: 'false' });
    expect(JSON.parse(canonicalizeAuditPayload(ACCOUNTING_AUDIT_EVENTS, 'service_fiscal_profile.updated', call.payload))).toMatchObject({ cTribNac: '060101' });
  });

  // IBS-CBS-2027 PR-1 — L1 (dono, questionário, 21/10: E0959 ao salvar) e L2 (cClassTrib na trilha).
  it('cClassTrib com prefixo ≠ CST do perfil → 400 (RN E0959) e nada é gravado', async () => {
    const { svc, repo } = buildSvc({ ibsCbsCst: '000' });
    await expect(svc.upsert(scope, 'svc-corte', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101', cClassTrib: '410001' }))).rejects.toBeInstanceOf(ValidationError);
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('cClassTrib coerente com o CST grava e entra no payload da auditoria (canônico aceita)', async () => {
    const { svc, append } = buildSvc({ ibsCbsCst: '000' });
    const v = await svc.upsert(scope, 'svc-corte', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101', cClassTrib: '000001' }));
    expect(v.cClassTrib).toBe('000001');
    const payload = (append as jest.Mock).mock.calls[0][2].payload;
    expect(payload.cClassTrib).toBe('000001');
    expect(JSON.parse(canonicalizeAuditPayload(ACCOUNTING_AUDIT_EVENTS, 'service_fiscal_profile.updated', payload))).toMatchObject({ cClassTrib: '000001' });
  });

  it('perfil sem CST (ou sem perfil): cClassTrib não tem com o que conferir e grava', async () => {
    await expect(buildSvc({ ibsCbsCst: null }).svc.upsert(scope, 'a', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101', cClassTrib: '410001' }))).resolves.toMatchObject({ cClassTrib: '410001' });
    await expect(buildSvc().svc.upsert(scope, 'b', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101', cClassTrib: '410001' }))).resolves.toMatchObject({ cClassTrib: '410001' });
  });

  it('get de serviceRef sem perfil → NotFoundError; delete audita service_fiscal_profile.deleted', async () => {
    const { svc, append } = buildSvc();
    await expect(svc.get(scope, 'svc-x')).rejects.toBeInstanceOf(NotFoundError);
    await svc.upsert(scope, 'svc-x', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060201' }));
    await svc.delete(scope, 'svc-x');
    expect((append as jest.Mock).mock.calls.map((c) => c[2].eventType)).toEqual(['service_fiscal_profile.updated', 'service_fiscal_profile.deleted']);
    await expect(svc.get(scope, 'svc-x')).rejects.toBeInstanceOf(NotFoundError);
  });

  // EFICIENCIA-FISCAL PR-5 (BRIEF item 25; ADR §7; F-EF-10/11 a)
  it('item 25: finalidade + hospitalar gravam e entram na trilha sem o fundamento (texto livre)', async () => {
    const { svc, append } = buildSvc();
    const v = await svc.upsert(scope, 'svc-proc', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '040101', finalidade: 'TERAPEUTICA', elegivelHospitalar: true, fundamentoHospitalar: 'Atribuição 4 — sala de procedimentos' }));
    expect(v).toMatchObject({ finalidade: 'TERAPEUTICA', elegivelHospitalar: true, fundamentoHospitalar: 'Atribuição 4 — sala de procedimentos' });
    const kept = JSON.parse(canonicalizeAuditPayload(ACCOUNTING_AUDIT_EVENTS, 'service_fiscal_profile.updated', (append as jest.Mock).mock.calls[0][2].payload));
    expect(kept).toMatchObject({ finalidade: 'TERAPEUTICA', elegivelHospitalar: 'true' });
    expect(kept).not.toHaveProperty('fundamentoHospitalar');
  });

  it('item 25: campo omitido mantém o gravado; trocar a finalidade de um elegível para ESTETICA → 400 HOSPITALAR_SO_TERAPEUTICA_COM_FUNDAMENTO', async () => {
    const { svc, repo } = buildSvc();
    await svc.upsert(scope, 'svc-proc', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '040101', finalidade: 'TERAPEUTICA', elegivelHospitalar: true, fundamentoHospitalar: 'Atribuição 4' }));
    await expect(svc.upsert(scope, 'svc-proc', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '040101' }))).resolves.toMatchObject({ finalidade: 'TERAPEUTICA', elegivelHospitalar: true });
    await expect(svc.upsert(scope, 'svc-proc', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '040101', finalidade: 'ESTETICA' }))).rejects.toThrow(/HOSPITALAR_SO_TERAPEUTICA_COM_FUNDAMENTO/);
    expect(repo.upsert).toHaveBeenCalledTimes(2);
  });

  it('policy: canManageServiceFiscalProfile=false → 403', async () => {
    const { svc, repo } = buildSvc({ canManage: false });
    await expect(svc.upsert(scope, 'svc-x', UpsertServiceFiscalProfileSchema.parse({ unitId: 'unit-1', cTribNac: '060101' }))).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.upsert).not.toHaveBeenCalled();
  });
});

describe('X13 PR-2 — regime da EMPRESA governa a unidade (itens 15 e 17)', () => {
  const base = { unitId: 'u1', icmsContribuinte: false, pisCofinsCreditExcludesIcms: true, pisCofinsCreditIncludesIpi: false, pisCofinsCreditFromSimplesSupplier: false, dpsSerie: 1, regEspTrib: 0, issRetidoTomadorPj: false, pacoteFatoGerador: 'CONSUMO', emissaoForaDoMes: 'AVISAR' } as const;

  it('item 15: unidade REAL sob empresa PRESUMIDO no ano corrente → 400 regime_divergente_da_empresa, nada gravado', async () => {
    const { svc, repo } = build({ regimeEmpresa: 'PRESUMIDO' });
    await expect(svc.upsert(scope, { ...base, regimeTributario: 'REAL', pisCofinsRegime: 'NAO_CUMULATIVO' } as never)).rejects.toThrow(/regime_divergente_da_empresa/);
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it('item 15: empresa MEI → a unidade é SIMPLES (LC 123 art. 18-A §1º) e passa; sem perfil da empresa, nada é exigido', async () => {
    await expect(build({ regimeEmpresa: 'MEI' }).svc.upsert(scope, { ...base, regimeTributario: 'SIMPLES', pisCofinsRegime: 'SIMPLES' } as never)).resolves.toBeDefined();
    await expect(build({ regimeEmpresa: null }).svc.upsert(scope, { ...base, regimeTributario: 'REAL', pisCofinsRegime: 'NAO_CUMULATIVO' } as never)).resolves.toBeDefined();
  });

  // F-XP-4 → (b) (dono, chat, 29/10/2026): a emissão de MEI sai com opSimpNac=2; Anexo I v1.01 E0710/E0174/E0583.
  it('item 17 (F-XP-4 b): empresa MEI → opSimpNac=2 e completo SEM pTotTribSN (E0710)', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', pTotTribSNCent: null, ibsCbsInformar: false }), 'MEI');
    expect(s).toMatchObject({ completo: true, faltantes: [], opSimpNac: 2 });
    // a mesma unidade sob empresa SIMPLES é ME/EPP e exige o pTotTribSN
    const me = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', pTotTribSNCent: null, ibsCbsInformar: false }), 'SIMPLES');
    expect(me).toMatchObject({ completo: false, faltantes: ['pTotTribSNCent'], opSimpNac: 3 });
    expect(fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'PRESUMIDO' })).opSimpNac).toBe(1);
  });

  it('item 17 (F-XP-4 b): perfil que contraria a RN do MEI vira faltante, nunca é ignorado (E0174, E0583, IBS/CBS)', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', regEspTrib: 3, issRetidoTomadorPj: true, ibsCbsInformar: true }), 'MEI');
    expect(s.completo).toBe(false);
    expect(s.faltantes).toEqual([
      'regEspTrib — MEI exige regime especial "Nenhum" (0) (E0174)',
      'issRetidoTomadorPj — MEI não tem retenção de ISS (E0583): desmarque no perfil',
      'ibsCbsInformar — MEI não destaca IBS/CBS (Res. CGSN 140 art. 106 § 1º V)',
    ]);
  });

  // Revisão independente do #976 (achado 1): regApTribSN, issAliquotaBp e pTotTribSNCent de um perfil que era ME/EPP
  // eram descartados em silêncio pelo montador, com completo=true. Dono, 29/10: "Nada é aceito e ignorado em silêncio."
  it('item 17 (F-XP-4 b): regApTribSN, alíquota e pTotTribSN herdados de ME/EPP viram faltante (E0162, E0600, E0710)', () => {
    const s = fiscalProfileEmissaoStatus(rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', regApTribSN: 1, issAliquotaBp: 200, pTotTribSNCent: 600, ibsCbsInformar: false }), 'MEI');
    expect(s.completo).toBe(false);
    expect(s.faltantes).toEqual([
      'regApTribSN — MEI não informa o regime de apuração do SN (E0162): limpe no perfil',
      'issAliquotaBp — MEI não informa alíquota de ISS (E0600): limpe no perfil',
      'pTotTribSNCent — MEI não informa pTotTribSN (E0710): limpe no perfil',
    ]);
  });

  it('item 17: GET da unidade devolve emissao.opSimpNac=2 (lê o regime da empresa)', async () => {
    const { svc } = build({ regimeEmpresa: 'MEI', existing: rowFrom({ regimeTributario: 'SIMPLES', codMun: '3550308', pTotTribSNCent: null, ibsCbsInformar: false }) });
    expect((await svc.get(scope))?.emissao).toMatchObject({ completo: true, opSimpNac: 2 });
  });
});

// ── ITEM-DESTINATION item 20 (F-ID-5 a): conta de despesa do insumo no perfil ──────────────────────────
describe('FiscalProfileService.upsert — insumoExpenseAccountId (ITEM-DESTINATION item 20)', () => {
  const base = UpsertFiscalProfileSchema.parse({ unitId: 'unit-1', regimeTributario: 'REAL', icmsContribuinte: true, pisCofinsRegime: 'NAO_CUMULATIVO' });
  const acc = (over: Record<string, unknown>) => ({ id: 'acc-1', code: '4.1.9', nature: 'Expense', acceptsEntries: true, deletedAt: null, ...over });

  it.each([
    ['de ATIVO', acc({ code: '1.1.6', nature: 'Asset' }), /natureza Asset; esperado Expense/],
    ['de outro escopo (findById escopado devolve null)', null, /não existe neste escopo/],
    ['sintética', acc({ acceptsEntries: false }), /não aceita lançamentos/],
  ])('conta %s → 400, nada gravado', async (_n, found, msg) => {
    const { svc, repo, accounts } = build();
    (accounts.findById as jest.Mock).mockResolvedValue(found);
    await expect(svc.upsert(scope, { ...base, insumoExpenseAccountId: 'acc-1' })).rejects.toThrow(msg);
    expect(repo.upsert).not.toHaveBeenCalled();
  });

  it.each(['4.7', '4.2.1'])('conta de custo folha do escopo (%s) → gravada, devolvida na view e no evento fiscal_profile.updated (allowlist)', async (code) => {
    const { svc, repo, accounts, append } = build();
    (accounts.findById as jest.Mock).mockResolvedValue(acc({ code }));
    const view = await svc.upsert(scope, { ...base, insumoExpenseAccountId: 'acc-1' });
    expect((repo.upsert as jest.Mock).mock.calls[0][1]).toMatchObject({ insumoExpenseAccountId: 'acc-1' });
    expect(view.insumoExpenseAccountId).toBe('acc-1');
    const evt = (append.mock.calls[0] as unknown[])[2] as { eventType: string; payload: Record<string, unknown> };
    expect(JSON.parse(canonicalizeAuditPayload(ACCOUNTING_AUDIT_EVENTS, evt.eventType, evt.payload))).toMatchObject({ insumoExpenseAccountId: 'acc-1' });
  });

  // Lacuna 038d (dono 21/11, D-2026-11-21-DRE-INSUMO-PELO-PAPEL item 3 + 7c3b "Remover"): a DRE classifica o insumo pelo papel,
  // então qualquer folha de despesa serve — 4.1.9 (fora da 4.2/4.7) é gravada; a recusa do #1302 saiu.
  it('despesa folha fora da 4.2/4.7 (4.1.9) → gravada (o papel, não o código, põe o insumo em custo na DRE)', async () => {
    const { svc, repo, accounts } = build();
    (accounts.findById as jest.Mock).mockResolvedValue(acc({ code: '4.1.9' }));
    const view = await svc.upsert(scope, { ...base, insumoExpenseAccountId: 'acc-1' });
    expect((repo.upsert as jest.Mock).mock.calls[0][1]).toMatchObject({ insumoExpenseAccountId: 'acc-1' });
    expect(view.insumoExpenseAccountId).toBe('acc-1');
  });
});

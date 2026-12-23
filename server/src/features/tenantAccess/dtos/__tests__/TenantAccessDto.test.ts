/** USUARIOS-DO-TENANT UT-1.1 (item 3) — a lógica fina dos DTOs; a forma fica no snapshot de shape. */
import { CAPABILITIES } from '../../models/TenantAccess.model';
import {
  AcceptInviteDto,
  CreateInviteDto,
  InviteOut,
  MemberOut,
  PutRoleDto,
  RevokeMemberDto,
  TenantMeResponse,
  UpdateMemberDto,
} from '../TenantAccessDto';

const token = 'A'.repeat(43);
const aceite = { token, name: 'Ana Souza', email: 'ana@exemplo.com.br', username: 'ana_souza', password: 'Senha123' };

describe('PutRoleDto', () => {
  const ok = { label: 'Caixa', capabilities: ['sales.operate'], tableGrants: [{ tableId: 't1', access: 'WRITE' }] };
  it('aceita criar (sem version) e atualizar (com version)', () => {
    expect(PutRoleDto.safeParse(ok).success).toBe(true);
    expect(PutRoleDto.safeParse({ ...ok, version: 0 }).success).toBe(true);
  });
  it('recusa capacidade fora do catálogo, acesso NONE e campo a mais', () => {
    expect(PutRoleDto.safeParse({ ...ok, capabilities: ['modules.manage'] }).success).toBe(false);
    expect(PutRoleDto.safeParse({ ...ok, tableGrants: [{ tableId: 't1', access: 'NONE' }] }).success).toBe(false);
    expect(PutRoleDto.safeParse({ ...ok, tenantUserId: 'x' }).success).toBe(false);
    expect(PutRoleDto.safeParse({ ...ok, tableGrants: [{ tableId: 't1', access: 'READ', origin: 'OWNER' }] }).success).toBe(false);
  });
  it('recusa rótulo vazio ou longo e mais de 200 concessões', () => {
    expect(PutRoleDto.safeParse({ ...ok, label: '' }).success).toBe(false);
    expect(PutRoleDto.safeParse({ ...ok, label: 'x'.repeat(61) }).success).toBe(false);
    const muitas = Array.from({ length: 201 }, (_, i) => ({ tableId: `t${i}`, access: 'READ' }));
    expect(PutRoleDto.safeParse({ ...ok, tableGrants: muitas }).success).toBe(false);
  });
  it('o catálogo inteiro cabe no teto de capacidades', () => {
    expect(PutRoleDto.safeParse({ ...ok, capabilities: [...CAPABILITIES] }).success).toBe(true);
  });
});

describe('CreateInviteDto', () => {
  it('exige de 1 a 5 papéis e unitIds nulo (todas) ou de 1 a 50', () => {
    expect(CreateInviteDto.safeParse({ roleIds: ['r1'], unitIds: null }).success).toBe(true);
    expect(CreateInviteDto.safeParse({ roleIds: ['r1'], unitIds: ['u1'], label: 'Maria' }).success).toBe(true);
    expect(CreateInviteDto.safeParse({ roleIds: [], unitIds: null }).success).toBe(false);
    expect(CreateInviteDto.safeParse({ roleIds: ['1', '2', '3', '4', '5', '6'], unitIds: null }).success).toBe(false);
    expect(CreateInviteDto.safeParse({ roleIds: ['r1'], unitIds: [] }).success).toBe(false);
    expect(CreateInviteDto.safeParse({ roleIds: ['r1'] }).success).toBe(false);
  });
});

describe('AcceptInviteDto', () => {
  it('aceita dados válidos', () => {
    expect(AcceptInviteDto.safeParse(aceite).success).toBe(true);
  });
  it('só aceita token de 43 caracteres base64url', () => {
    expect(AcceptInviteDto.safeParse({ ...aceite, token: 'curto' }).success).toBe(false);
    expect(AcceptInviteDto.safeParse({ ...aceite, token: 'A'.repeat(42) + '+' }).success).toBe(false);
  });
  it('repete a regra de usuário e senha do cadastro', () => {
    expect(AcceptInviteDto.safeParse({ ...aceite, username: 'a b' }).success).toBe(false);
    expect(AcceptInviteDto.safeParse({ ...aceite, username: 'ab' }).success).toBe(false);
    expect(AcceptInviteDto.safeParse({ ...aceite, password: 'semmaiuscula1' }).success).toBe(false);
    expect(AcceptInviteDto.safeParse({ ...aceite, password: 'Ab1' }).success).toBe(false);
  });
  it('não deixa o convidado escolher papel, tenant nem perfil', () => {
    for (const extra of [{ role: 'ADMIN' }, { roleIds: ['r1'] }, { tenantUserId: 'x' }]) {
      expect(AcceptInviteDto.safeParse({ ...aceite, ...extra }).success).toBe(false);
    }
  });
});

describe('membros', () => {
  it('UpdateMemberDto e RevokeMemberDto exigem a versão', () => {
    expect(UpdateMemberDto.safeParse({ version: 1 }).success).toBe(true);
    expect(UpdateMemberDto.safeParse({ roleIds: ['r1'], unitIds: null, version: 0 }).success).toBe(true);
    expect(UpdateMemberDto.safeParse({ roleIds: ['r1'] }).success).toBe(false);
    expect(UpdateMemberDto.safeParse({ roleIds: [], version: 1 }).success).toBe(false);
    expect(RevokeMemberDto.safeParse({ version: 2, reason: 'saiu' }).success).toBe(true);
    expect(RevokeMemberDto.safeParse({ reason: 'saiu' }).success).toBe(false);
    expect(RevokeMemberDto.safeParse({ version: 2, reason: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('saídas', () => {
  it('InviteOut não tem lugar para token nem hash', () => {
    const out = { id: 'i1', label: null, roleKeys: ['caixa'], status: 'PENDING', expiresAt: '2026-12-30T12:00:00.000Z' };
    expect(InviteOut.safeParse(out).success).toBe(true);
    expect(InviteOut.safeParse({ ...out, token }).success).toBe(false);
    expect(InviteOut.safeParse({ ...out, tokenHash: 'h' }).success).toBe(false);
  });
  it('MemberOut e TenantMeResponse fecham a forma', () => {
    const m = {
      id: 'm1', memberUserId: 'u2', name: 'Ana', username: 'ana', status: 'ACTIVE', roleKeys: ['caixa'], unitIds: null,
      joinedAt: '2026-12-17T10:00:00.000Z', revokedAt: null, version: 0,
    };
    expect(MemberOut.safeParse(m).success).toBe(true);
    expect(MemberOut.safeParse({ ...m, password: 'x' }).success).toBe(false);
    const me = { actorKind: 'MEMBER', roleKeys: [], capabilities: [], tableGrants: [], unitIds: ['u1'] };
    expect(TenantMeResponse.safeParse(me).success).toBe(true);
    expect(TenantMeResponse.safeParse({ ...me, actorKind: 'ADMIN' }).success).toBe(false);
  });
});

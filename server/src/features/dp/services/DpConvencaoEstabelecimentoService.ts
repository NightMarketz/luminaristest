import type { DpConvencaoColetiva, DpEstabelecimentoConvencao, DpRepisCertificado, Prisma } from 'generated/prisma';
import type { z } from 'zod';
import { ForbiddenError, ValidationError } from '../../../lib/errors';
import type { AccountingScope } from '../../accounting/public/accountingScope.types';
import type { AuditService } from '../../accounting/services/AuditService';
import type { DpListQuery } from '../dtos/DpCadastrosDto';
import type {
  CreateEstabelecimentoConvencaoInput,
  CreateRepisCertificadoInput,
  DesenquadrarRepisInput,
  UpdateEstabelecimentoConvencaoInput,
  UpdateRepisCertificadoInput,
} from '../dtos/DpConvencaoEstabelecimentoDto';
import type { DpEstabelecimentoConvencaoViewSchema, DpPagina, DpRepisCertificadoViewSchema } from '../dtos/DpRespostasDto';
import { problemasDoCertificado, vigenciaContida, type CamposRepis } from '../models/cadastros';
import { dpConflictError, dpValidationError } from '../models/erros';
import { sobrepoe, type Vigencia } from '../models/vigencia';
import type { IDpPolicy } from '../policies/IDpPolicy';
import type { IDpCadastroRepository } from '../repositories/IDpCadastroRepository';
import type { IDpConvencaoEstabelecimentoRepository } from '../repositories/IDpConvencaoEstabelecimentoRepository';
import { achado, assertVigenciaOrdenada, paginar, view } from './DpCadastroService';

type Tx = Prisma.TransactionClient;

export const DP_CONVENCAO_ESTABELECIMENTO_EVENTS = [
  'dp.estabelecimento_convencao.created', 'dp.estabelecimento_convencao.updated', 'dp.estabelecimento_convencao.deleted',
  'dp.repis_certificado.created', 'dp.repis_certificado.updated', 'dp.repis_certificado.deleted', 'dp.repis_certificado.desenquadrado',
] as const;
type Evento = (typeof DP_CONVENCAO_ESTABELECIMENTO_EVENTS)[number];

export type DpEstabelecimentoConvencaoView = z.infer<typeof DpEstabelecimentoConvencaoViewSchema>;
export type DpRepisCertificadoView = z.infer<typeof DpRepisCertificadoViewSchema>;

/**
 * BE-INCR-DP-CONVENCAO PR-1 (§2.1 itens 2, 3 e 6) — a convenção que vale para o estabelecimento e o certificado REPIS
 * dele. O estabelecimento é a unidade do escopo, já resolvida como do dono; registro de outra unidade ⇒ 404. Policy
 * primeiro; sobreposição e trava de mesmo CNPJ são gates dentro da tx, com a auditoria na mesma tx. Só pessoa cadastra:
 * nada aqui deduz o REPIS do porte da empresa, e o texto livre fica fora da auditoria e das mensagens de erro.
 */
export class DpConvencaoEstabelecimentoService {
  constructor(
    private readonly repo: IDpConvencaoEstabelecimentoRepository,
    private readonly cadastros: Pick<IDpCadastroRepository, 'findConvencao'>,
    private readonly policy: IDpPolicy,
    private readonly auditService: AuditService,
    /** A leitura de CNPJ da unidade que o fiscal usa; `null` = ausente ou inválido. */
    private readonly resolveUnitCnpj: (scope: AccountingScope) => Promise<string | null>,
  ) {}

  // ── convenção do estabelecimento ───────────────────────────────────────────────────────────────────────────────────
  async listApontamentos(scope: AccountingScope, query: DpListQuery): Promise<DpPagina<DpEstabelecimentoConvencaoView>> {
    this.assertRead(scope);
    return paginar(await this.repo.listApontamentos(scope.ownerUserId, scope.unitId, query), query, view);
  }
  async getApontamento(scope: AccountingScope, id: string): Promise<DpEstabelecimentoConvencaoView> {
    this.assertRead(scope);
    return view(await this.apontamento(scope, id));
  }
  async createApontamento(scope: AccountingScope, input: CreateEstabelecimentoConvencaoInput): Promise<DpEstabelecimentoConvencaoView> {
    this.assertManage(scope);
    const cnpjs = await this.lerCnpjs(scope);
    return this.repo.runTransaction(async (tx) => {
      const conv = input.convencaoId === undefined ? null : await this.convencao(scope, input.convencaoId, tx);
      const vig: Vigencia = {
        vigenteDesde: input.vigenteDesde,
        vigenteAte: input.vigenteAte !== undefined ? input.vigenteAte : (conv?.vigenteAte ?? null),
      };
      await this.assertApontamentoCabe(tx, scope, conv, { convencaoId: conv?.id ?? null, ...vig }, null, cnpjs);
      const row = await this.repo.createApontamento(
        scope.ownerUserId,
        { unitId: scope.unitId, convencaoId: conv?.id ?? null, motivoNenhuma: input.motivoNenhuma ?? null, ...vig, fonte: input.fonte },
        tx,
      );
      await this.auditApontamento(tx, scope, 'created', row);
      return view(row);
    });
  }
  async updateApontamento(scope: AccountingScope, id: string, input: UpdateEstabelecimentoConvencaoInput): Promise<DpEstabelecimentoConvencaoView> {
    this.assertManage(scope);
    const cnpjs = await this.lerCnpjs(scope);
    return this.repo.runTransaction(async (tx) => {
      const atual = await this.apontamento(scope, id, tx);
      const conv = atual.convencaoId === null ? null : await this.convencao(scope, atual.convencaoId, tx);
      const vig: Vigencia = {
        vigenteDesde: input.vigenteDesde ?? atual.vigenteDesde,
        vigenteAte: input.vigenteAte !== undefined ? input.vigenteAte : atual.vigenteAte,
      };
      await this.assertApontamentoCabe(tx, scope, conv, { convencaoId: atual.convencaoId, ...vig }, id, cnpjs);
      const row = await this.repo.updateApontamento(id, { ...vig, fonte: input.fonte }, tx);
      await this.auditApontamento(tx, scope, 'updated', row);
      return view(row);
    });
  }
  async deleteApontamento(scope: AccountingScope, id: string): Promise<void> {
    this.assertManage(scope);
    await this.repo.runTransaction(async (tx) => {
      await this.apontamento(scope, id, tx);
      await this.auditApontamento(tx, scope, 'deleted', await this.repo.deleteApontamento(id, tx));
    });
  }

  // ── certificado REPIS ──────────────────────────────────────────────────────────────────────────────────────────────
  async listCertificados(scope: AccountingScope, query: DpListQuery): Promise<DpPagina<DpRepisCertificadoView>> {
    this.assertRead(scope);
    return paginar(await this.repo.listCertificados(scope.ownerUserId, scope.unitId, query), query, view);
  }
  async getCertificado(scope: AccountingScope, id: string): Promise<DpRepisCertificadoView> {
    this.assertRead(scope);
    return view(await this.certificado(scope, id));
  }
  async createCertificado(scope: AccountingScope, input: CreateRepisCertificadoInput): Promise<DpRepisCertificadoView> {
    this.assertManage(scope);
    return this.repo.runTransaction(async (tx) => {
      const conv = await this.convencao(scope, input.convencaoId, tx);
      await this.assertCertificadoCabe(tx, scope, conv, input, null);
      const row = await this.repo.createCertificado(
        scope.ownerUserId,
        {
          unitId: scope.unitId,
          convencaoId: conv.id,
          identificacao: input.identificacao,
          tipo: input.tipo,
          adotaHoraExtraReduzida: input.adotaHoraExtraReduzida ?? null,
          adotaAdicionalTempoReduzido: input.adotaAdicionalTempoReduzido ?? null,
          motivoSoPiso: input.motivoSoPiso ?? null,
          beneficioConcedido: input.beneficioConcedido ?? null,
          certidaoBeneficio: input.certidaoBeneficio ?? null,
          termoRtDesde: input.termoRtDesde ?? null,
          termoRtAte: input.termoRtAte ?? null,
          desenquadradoDesde: null,
          desenquadramentoMotivo: null,
          vigenteDesde: input.vigenteDesde,
          vigenteAte: input.vigenteAte,
          fonte: input.fonte,
        },
        tx,
      );
      await this.auditCertificado(tx, scope, 'created', row);
      return view(row);
    });
  }
  async updateCertificado(scope: AccountingScope, id: string, input: UpdateRepisCertificadoInput): Promise<DpRepisCertificadoView> {
    this.assertManage(scope);
    const { unitId: _u, ...muda } = input;
    return this.alterarCertificado(scope, id, muda, 'updated');
  }
  /** §2.1 item 3 — data e motivo informados por pessoa; repetir corrige os dois. */
  async desenquadrar(scope: AccountingScope, id: string, input: DesenquadrarRepisInput): Promise<DpRepisCertificadoView> {
    this.assertManage(scope);
    return this.alterarCertificado(scope, id, { desenquadradoDesde: input.desde, desenquadramentoMotivo: input.motivo }, 'desenquadrado');
  }
  async deleteCertificado(scope: AccountingScope, id: string): Promise<void> {
    this.assertManage(scope);
    await this.repo.runTransaction(async (tx) => {
      await this.certificado(scope, id, tx);
      await this.auditCertificado(tx, scope, 'deleted', await this.repo.deleteCertificado(id, tx));
    });
  }

  private alterarCertificado(
    scope: AccountingScope,
    id: string,
    muda: Partial<Omit<DpRepisCertificado, 'id' | 'userId' | 'unitId' | 'convencaoId' | 'tipo' | 'createdAt' | 'updatedAt' | 'deletedAt'>>,
    acao: 'updated' | 'desenquadrado',
  ): Promise<DpRepisCertificadoView> {
    return this.repo.runTransaction(async (tx) => {
      const atual = await this.certificado(scope, id, tx);
      const conv = await this.convencao(scope, atual.convencaoId, tx);
      const informado = Object.fromEntries(Object.entries(muda).filter(([, v]) => v !== undefined)) as typeof muda;
      await this.assertCertificadoCabe(tx, scope, conv, { ...atual, ...informado }, id);
      const row = await this.repo.updateCertificado(id, informado, tx);
      await this.auditCertificado(tx, scope, acao, row);
      return view(row);
    });
  }

  // ── gates ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  private async apontamento(scope: AccountingScope, id: string, tx?: Tx): Promise<DpEstabelecimentoConvencao> {
    return achado(await this.repo.findApontamento(scope.ownerUserId, scope.unitId, id, tx), 'Convenção do estabelecimento');
  }
  private async certificado(scope: AccountingScope, id: string, tx?: Tx): Promise<DpRepisCertificado> {
    return achado(await this.repo.findCertificado(scope.ownerUserId, scope.unitId, id, tx), 'Certificado REPIS');
  }
  private async convencao(scope: AccountingScope, id: string, tx: Tx): Promise<DpConvencaoColetiva> {
    return achado(await this.cadastros.findConvencao(scope.ownerUserId, id, tx), 'Convenção coletiva');
  }

  /**
   * §2.1 item 6 — CNPJ desta unidade e das outras que já apontam convenção. A leitura do cadastro de unidades não aceita
   * `tx`, então vem antes; dentro da tx, unidade que apareceu nesse meio tempo recusa em vez de passar sem conferência.
   */
  private async lerCnpjs(scope: AccountingScope): Promise<Map<string, string | null>> {
    const proprio = await this.resolveUnitCnpj(scope);
    if (proprio === null) {
      throw dpValidationError('DP_UNIDADE_SEM_CNPJ', 'A unidade não tem CNPJ válido no cadastro. Informe o CNPJ antes de apontar a convenção.', { campo: 'cnpj' });
    }
    const unidades = new Set((await this.repo.listApontamentosDoDono(scope.ownerUserId)).map((a) => a.unitId));
    const cnpjs = new Map<string, string | null>();
    for (const unitId of unidades) cnpjs.set(unitId, await this.resolveUnitCnpj({ ...scope, unitId }));
    return cnpjs.set(scope.unitId, proprio);
  }

  private async assertApontamentoCabe(
    tx: Tx,
    scope: AccountingScope,
    conv: DpConvencaoColetiva | null,
    novo: Vigencia & { convencaoId: string | null },
    selfId: string | null,
    cnpjs: Map<string, string | null>,
  ): Promise<void> {
    assertVigenciaOrdenada(novo);
    if (conv) assertDentroDaConvencao(novo, conv);
    const cruzam = (await this.repo.listApontamentosDoDono(scope.ownerUserId, tx)).filter((a) => a.id !== selfId && sobrepoe(a, novo));
    const mesma = cruzam.find((a) => a.unitId === scope.unitId);
    if (mesma) {
      throw dpConflictError(
        'DP_VERSAO_SOBREPOSTA',
        `A unidade já tem convenção apontada de ${mesma.vigenteDesde} a ${mesma.vigenteAte ?? 'em aberto'} (id ${mesma.id}).`,
      );
    }
    const doCnpj = cnpjs.get(scope.unitId);
    for (const a of cruzam) {
      if (a.convencaoId === novo.convencaoId) continue;
      if (!cnpjs.has(a.unitId) || cnpjs.get(a.unitId) === doCnpj) {
        throw dpConflictError(
          'DP_CNPJ_OUTRA_CONVENCAO',
          `Outra unidade com o mesmo CNPJ aponta convenção diferente de ${a.vigenteDesde} a ${a.vigenteAte ?? 'em aberto'} (id ${a.id}).`,
        );
      }
    }
  }

  private async assertCertificadoCabe(tx: Tx, scope: AccountingScope, conv: DpConvencaoColetiva, c: CamposRepis, selfId: string | null): Promise<void> {
    // §2.1 item 1: convenção sem as duas respostas não aceita certificado.
    for (const campo of ['exigeTermoRt', 'temTabelaDeJornada'] as const) {
      if (conv[campo] === null) {
        throw dpValidationError('DP_CONVENCAO_INCOMPLETA', `A convenção ainda não respondeu ${campo}. Responda antes de cadastrar o certificado.`, { campo });
      }
    }
    const [problema] = problemasDoCertificado(c);
    if (problema) throw dpValidationError('DP_CERTIFICADO_INVALIDO', problema.mensagem, { campo: problema.campo });
    assertDentroDaConvencao(c, conv);
    const outro = (await this.repo.listCertificadosDaUnidade(scope.ownerUserId, scope.unitId, tx)).find((x) => x.id !== selfId && sobrepoe(x, c));
    if (outro) {
      throw dpConflictError('DP_VERSAO_SOBREPOSTA', `A unidade já tem certificado REPIS de ${outro.vigenteDesde} a ${outro.vigenteAte} (id ${outro.id}).`);
    }
  }

  // ── auditoria: ids, códigos e datas; texto livre fica fora ─────────────────────────────────────────────────────────
  private auditApontamento(tx: Tx, scope: AccountingScope, acao: 'created' | 'updated' | 'deleted', r: DpEstabelecimentoConvencao) {
    return this.audit(tx, scope, `dp.estabelecimento_convencao.${acao}`, 'dp_estabelecimento_convencao', r.id, {
      estabelecimentoConvencaoId: r.id,
      unitId: r.unitId,
      convencaoId: r.convencaoId,
      vigenteDesde: r.vigenteDesde,
      vigenteAte: r.vigenteAte,
    });
  }
  private auditCertificado(tx: Tx, scope: AccountingScope, acao: 'created' | 'updated' | 'deleted' | 'desenquadrado', r: DpRepisCertificado) {
    return this.audit(tx, scope, `dp.repis_certificado.${acao}`, 'dp_repis_certificado', r.id, {
      certificadoId: r.id,
      unitId: r.unitId,
      convencaoId: r.convencaoId,
      tipo: r.tipo,
      motivoSoPiso: r.motivoSoPiso,
      vigenteDesde: r.vigenteDesde,
      vigenteAte: r.vigenteAte,
      termoRtDesde: r.termoRtDesde,
      termoRtAte: r.termoRtAte,
      desenquadradoDesde: r.desenquadradoDesde,
    });
  }
  private async audit(tx: Tx, scope: AccountingScope, eventType: Evento, targetType: string, targetId: string, payload: Record<string, string | null>): Promise<void> {
    await this.auditService.append(tx, scope, { actorUserId: scope.actorUserId, eventType, targetType, targetId, payload });
  }

  private assertRead(scope: AccountingScope): void {
    if (!this.policy.canRead(scope)) throw new ForbiddenError('Você não tem permissão para ler os cadastros do DP.');
  }
  private assertManage(scope: AccountingScope): void {
    if (!this.policy.canManage(scope)) throw new ForbiddenError('Você não tem permissão para alterar os cadastros do DP.');
  }
}

function assertDentroDaConvencao(v: Vigencia, conv: DpConvencaoColetiva): void {
  if (vigenciaContida(v, conv)) return;
  throw new ValidationError(
    `A vigência (${v.vigenteDesde} a ${v.vigenteAte ?? 'em aberto'}) sai da vigência da convenção (${conv.vigenteDesde} a ${conv.vigenteAte ?? 'em aberto'}).`,
  );
}

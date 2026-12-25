import { z } from 'zod';
import { isValidCpf } from '../../../lib/cpf';
import { CNPJ_REGEX, CPF_OR_CNPJ_REGEX, isValidCnpj } from '../../../lib/cnpj';
import { isValidDateOnly } from '../../platform/public/dates';

/**
 * BE-INCR-IRRF-DISTRIBUICAO PR-1 (BRIEF itens 1–4, §4 `CreatePartnerSchema`; F-IRD-2, F-IRD-14) — sócio beneficiário da
 * distribuição de lucros e do JCP, PJ-wide. `taxId` = CPF (11) ou CNPJ (14) só dígitos, com DV validado; `tipoPessoa` é
 * derivado do tamanho no serviço. `residenteBrasil: false` é aceito no cadastro (F-IRD-7): quem recusa são os fluxos de
 * dividendos e de JCP. `nome`/`taxId` são PII — só na linha, nunca em auditoria (item 33). `.strict()`.
 */
const dateOnly = (field: string) => z.string().refine(isValidDateOnly, `${field} deve ser uma data real YYYY-MM-DD`);

export const PartnerScopeSchema = z.object({ unitId: z.string().min(1) }).strict();
export const PartnerIdParamSchema = z.object({ id: z.string().min(1) }).strict();
/**
 * Item 3 — `?data=` (date-only) escolhe o dia da vigência; sem ele, hoje no fuso do escopo.
 * FE-INCR-ECF-Y600 PR-2 (item 16; dono, chat, 03/11: "Param. novo no GET /partners") — `?todas=true` lista TODAS as
 * vigências vivas (o cadastro pela tela edita a de quem já saiu); a soma e o aviso continuam sobre as vigentes no dia.
 * `todas` com `data` é 400: a data filtraria a lista e o pedido de todas seria aceito e ignorado.
 */
export const ListPartnersQuerySchema = z
  .object({ unitId: z.string().min(1), data: dateOnly('data').optional(), todas: z.literal('true').optional() })
  .strict()
  .refine((q) => !(q.todas && q.data), { path: ['todas'], message: 'todas=true não combina com data: escolha um dos dois.' });

/**
 * EFICIENCIA-FISCAL PR-4 item 20 (D-2026-10-28-EFICIENCIA-FISCAL-PR4-EXECUCAO #3) — participação do sócio em OUTRA empresa,
 * informada no cadastro. Alimenta só o aviso de interdependência (LC 123 art. 3º § 4º III, IV e V). `receitaBrutaAnualCents`
 * opcional: sem ela o aviso pede o dado (a vedação depende da receita bruta global). Sem PII além do CNPJ da outra empresa.
 * `beneficiadaLc123` (L-20261216-140944-71c5): a empresa fora do Simples é ME ou EPP beneficiada pela LC 123? Separa o inciso III
 * do IV; ausente ou null = não informado, e o resultado fica não conferido. Optante é sempre beneficiada: `false` é contradição.
 */
export const OutraParticipacaoSchema = z
  .object({
    cnpj: z.string().regex(CNPJ_REGEX, 'CNPJ = 14 posições sem máscara').refine(isValidCnpj, 'CNPJ com dígito verificador inválido'),
    participacaoBp: z.number().int().min(0).max(10000),
    empresaNoSimples: z.boolean(),
    beneficiadaLc123: z.boolean().nullable().optional(),
    administrador: z.boolean(),
    receitaBrutaAnualCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable().optional(),
  })
  .strict()
  .refine((p) => !(p.empresaNoSimples && p.beneficiadaLc123 === false), {
    path: ['beneficiadaLc123'],
    message: 'empresa optante pelo Simples é sempre beneficiada pela LC 123',
  });
export type OutraParticipacao = z.infer<typeof OutraParticipacaoSchema>;

export const CreatePartnerSchema = z
  .object({
    unitId: z.string().min(1),
    nome: z.string().trim().min(1).max(200),
    // CNPJ alfanumérico (IN RFB 2.229/2024; Onda 3.1): o regex único de `lib/cnpj.ts` entra no snapshot de shape (a refine não).
    taxId: z.string().regex(CPF_OR_CNPJ_REGEX, 'taxId = CPF (11 dígitos) ou CNPJ (14 posições [A-Z0-9], sem máscara)'),
    residenteBrasil: z.boolean(),
    participacaoBp: z.number().int().min(0).max(10000),
    entradaEm: dateOnly('entradaEm'),
    saidaEm: dateOnly('saidaEm').nullable().optional(),
    outrasParticipacoes: z.array(OutraParticipacaoSchema).max(50).nullable().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const ok = v.taxId.length === 11 ? isValidCpf(v.taxId) : isValidCnpj(v.taxId);
    if (!ok) ctx.addIssue({ code: 'custom', path: ['taxId'], message: `${v.taxId.length === 11 ? 'CPF' : 'CNPJ'} com dígito verificador inválido` });
  })
  .superRefine((v, ctx) => {
    if (v.saidaEm && v.saidaEm < v.entradaEm) ctx.addIssue({ code: 'custom', path: ['saidaEm'], message: 'saidaEm não pode ser anterior a entradaEm' });
  });

export const UpdatePartnerSchema = CreatePartnerSchema;

export type CreatePartnerInput = z.infer<typeof CreatePartnerSchema>;
export type ListPartnersQuery = z.infer<typeof ListPartnersQuerySchema>;

import { z } from 'zod';
import { isValidCpf, stripCpfMask } from '../../../lib/cpf';
import { normalizePhone, PHONE_RE } from '../models/AccountingContact.model';

/**
 * BE-INCR-FISCAL-OBLIGATION-PROFILE (nó X13, BRIEF item 8; PRE-ADR F-OBP-9 → a) — signatário da empresa que NÃO é
 * o contador. Duas qualificações porque J930 (ECD) e 0930 (ECF) são tabelas diferentes (F-C12-2 a). `900`
 * (Contador/Contabilista) é recusado nas duas: o contador mora em `AccountingContact`. `.strict()`.
 * `nome`/`cpf`/`email`/`fone` são PII — só na linha, nunca em auditoria (BRIEF item 10).
 * PAIS-NA-BORDA F5 P5: aqui a qualificação só passa pela sintaxe; se o código existe na tabela de cada escrituração, o
 * serviço confere (400 `QUALIFICACAO_SIGNATARIO_DESCONHECIDA`).
 */
const cpfSchema = z
  .string()
  .transform((v) => stripCpfMask(v.trim()))
  .refine(isValidCpf, 'cpf deve ter 11 dígitos com dígitos verificadores válidos (J930/0930 IDENT_CPF_CNPJ)');

const foneSchema = z
  .string()
  .transform((v) => normalizePhone(v.trim()))
  .refine((v) => PHONE_RE.test(v), 'fone deve ter 10 ou 11 dígitos com DDD (0930 FONE)');

const NAO_CONTADOR = (v: string) => v !== '900';
const MSG_900 = "'900' (Contador) não é cadastrado aqui — use o contato do contador (AccountingContact).";

const qualifSchema = z
  .string()
  .regex(/^\d{3}$/, 'qualificação: 3 dígitos')
  .refine(NAO_CONTADOR, MSG_900);

export const CompanySignerScopeSchema = z.object({ unitId: z.string().min(1) }).strict();
export const CompanySignerIdParamSchema = z.object({ id: z.string().min(1) }).strict();

export const CreateCompanySignerSchema = z
  .object({
    unitId: z.string().min(1),
    nome: z.string().trim().min(1).max(150),
    cpf: cpfSchema,
    qualifEcd: qualifSchema,
    qualifEcf: qualifSchema,
    email: z.string().trim().email('E-mail inválido.'),
    fone: foneSchema,
  })
  .strict();

export const UpdateCompanySignerSchema = CreateCompanySignerSchema;

export type CreateCompanySignerInput = z.infer<typeof CreateCompanySignerSchema>;

import { EMAIL_PURPOSE_SENDER, SendEmailRequestSchema, type EmailPurpose } from '../dtos/EmailDto';

/**
 * Inventário remetente × finalidade (BE-INCR-RECUPERAR-SENHA, item 2). E-mail de acesso à conta sai da caixa da
 * Luminaris; o resto sai da caixa do cliente. Trocar o par mandaria um link de senha pela caixa de um salão.
 */
const PURPOSES = Object.keys(EMAIL_PURPOSE_SENDER) as EmailPurpose[];

const request = (purpose: string, sender: string) => ({
  sender,
  purpose,
  idempotencyKey: 'chave-de-teste',
  to: ['pessoa@example.com'],
  templateKey: 'modelo',
  locale: 'pt',
  vars: { nome: 'Pessoa', dias: 3 },
});

describe('porta de e-mail — finalidade e remetente', () => {
  it('as finalidades de acesso à conta, e só elas, saem da caixa da Luminaris', () => {
    expect(PURPOSES.filter((p) => EMAIL_PURPOSE_SENDER[p] === 'PLATFORM').sort()).toEqual([
      'PASSWORD_CHANGED_NOTICE',
      'PASSWORD_RELEASE_NOTICE',
      'PASSWORD_RESET',
      'RECOVERY_PHONE_NOTICE',
      'SECOND_FACTOR_RESET_NOTICE',
    ]);
  });

  it.each(PURPOSES)('%s: aceita o remetente dela e recusa o outro', (purpose) => {
    const right = EMAIL_PURPOSE_SENDER[purpose];
    const wrong = right === 'PLATFORM' ? 'TENANT' : 'PLATFORM';
    expect(SendEmailRequestSchema.safeParse(request(purpose, right)).success).toBe(true);
    const refused = SendEmailRequestSchema.safeParse(request(purpose, wrong));
    expect(refused.success).toBe(false);
    expect(refused.error?.issues.map((i) => i.path.join('.'))).toEqual(['sender']);
  });

  it('finalidade fora da tabela, campo desconhecido e destinatário inválido são recusados', () => {
    const ok = request('PASSWORD_RESET', 'PLATFORM');
    expect(SendEmailRequestSchema.safeParse(ok).success).toBe(true);
    expect(SendEmailRequestSchema.safeParse({ ...ok, purpose: 'PROMOCAO' }).success).toBe(false);
    expect(SendEmailRequestSchema.safeParse({ ...ok, body: 'texto' }).success).toBe(false);
    expect(SendEmailRequestSchema.safeParse({ ...ok, to: [] }).success).toBe(false);
    expect(SendEmailRequestSchema.safeParse({ ...ok, to: ['sem-arroba'] }).success).toBe(false);
    expect(SendEmailRequestSchema.safeParse({ ...ok, to: Array(21).fill('p@example.com') }).success).toBe(false);
  });
});

import { CreateUserSchema, UpdateUserSchema } from '../UserDto';
import { PasswordResetConfirmSchema, PasswordResetRequestSchema } from '../PasswordResetDto';

const token = 'a'.repeat(43);

describe('PasswordResetConfirmSchema', () => {
  it.each([
    ['Senha123', true],
    ['Abc12', false],
    ['senha123', false],
    ['SENHA123', false],
    ['SenhaForte', false],
  ])('senha %s: mesma decisão ao criar, editar e redefinir (%s)', (password, accepted) => {
    const user = { username: 'maria', email: 'maria@example.com' };
    expect(PasswordResetConfirmSchema.safeParse({ token, newPassword: password }).success).toBe(accepted);
    expect(CreateUserSchema.safeParse({ ...user, password }).success).toBe(accepted);
    expect(UpdateUserSchema.safeParse({ password }).success).toBe(accepted);
  });

  it('token malformado passa pelo formato: quem recusa é o serviço, com a mesma resposta do link vencido', () => {
    expect(PasswordResetConfirmSchema.safeParse({ token: 'curto', newPassword: 'Senha123' }).success).toBe(true);
    expect(PasswordResetConfirmSchema.safeParse({ token: '', newPassword: 'Senha123' }).success).toBe(false);
    expect(PasswordResetConfirmSchema.safeParse({ token: 'a'.repeat(101), newPassword: 'Senha123' }).success).toBe(false);
  });

  it('campo a mais é recusado, inclusive o usuário: quem manda é o link', () => {
    expect(PasswordResetConfirmSchema.safeParse({ token, newPassword: 'Senha123', userId: 'x' }).success).toBe(false);
  });
});

describe('PasswordResetRequestSchema', () => {
  it('tira os espaços das pontas e recusa vazio, texto longo e campo a mais', () => {
    expect(PasswordResetRequestSchema.parse({ loginId: '  maria ' })).toEqual({ loginId: 'maria' });
    expect(PasswordResetRequestSchema.safeParse({ loginId: '   ' }).success).toBe(false);
    expect(PasswordResetRequestSchema.safeParse({ loginId: 'a'.repeat(255) }).success).toBe(false);
    expect(PasswordResetRequestSchema.safeParse({ loginId: 'maria', email: 'x@example.com' }).success).toBe(false);
  });
});

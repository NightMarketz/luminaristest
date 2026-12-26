import { z } from 'zod';
import { Role } from '../models/User.model';
import { RecoveryPhoneSchema } from '../models/RecoveryContact.model';

/** Regra de senha, uma só para criar, editar e redefinir. */
export const PasswordSchema = z.string()
  .min(6, 'Password must be at least 6 characters long')
  .regex(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{6,}$/,
    'Password must contain at least one uppercase letter, one lowercase letter, and one number'
  );

/**
 * Schema for updating user
 * @openapi
 * components:
 *   schemas:
 *     UpdateUser:
 *       type: object
 *       properties:
 *         name: { type: string, maxLength: 100 }
 *         password: { type: string, minLength: 6 }
 *         role: { type: string, enum: [USER, ADMIN] }
 *         currentPassword: { type: string, description: Required to change one's own password or email }
 */
export const UpdateUserSchema = z.object({
  name: z.string()
    .max(100, 'Name cannot exceed 100 characters')
    .optional(),
  username: z.string()
    .min(3, 'Username must be at least 3 characters long')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores and hyphens')
    .optional(),
  email: z.string().email('Invalid email address').optional(),
  password: PasswordSchema.optional(),
  role: z.nativeEnum(Role, { message: 'Invalid role' }).optional(),
  locale: z.enum(['en', 'pt']).optional(),
  currency: z.enum(['BRL', 'USD', 'EUR']).optional(),
  currentPassword: z.string().optional(),
});

/**
 * Schema for creating user
 * @openapi
 * components:
 *   schemas:
 *     CreateUser:
 *       type: object
 *       required: [name, username, email, password]
 *       properties:
 *         name: { type: string, maxLength: 100 }
 *         username: { type: string, minLength: 3, maxLength: 30 }
 *         email: { type: string, format: email }
 *         password: { type: string, minLength: 6 }
 *         role: { type: string, enum: [USER, ADMIN] }
 */
export const CreateUserSchema = z.object({
  name: z.string()
    .max(100, 'Name cannot exceed 100 characters')
    .optional(),
  username: z.string()
    .min(3, 'Username must be at least 3 characters long')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores and hyphens'),
  email: z.string().email('Invalid email address'),
  password: PasswordSchema,
  role: z.nativeEnum(Role, { message: 'Invalid role' }).optional(),
});

/**
 * Cadastro público (`POST /api/auth/register`): a conta e o telefone de recuperação, obrigatório
 * (BE-INCR-RECUPERAR-SENHA, item 32). O telefone entra com ou sem máscara e sai só com dígitos.
 */
export const RegisterSchema = CreateUserSchema.extend({ recoveryPhone: RecoveryPhoneSchema });

/**
 * Query schema for the paginated user list. Caps `limit` to protect against unbounded reads.
 */
export const ListUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});
export type ListUsersQuery = z.infer<typeof ListUsersQuerySchema>;

/**
 * Schema for the authenticated user's own preferences update (locale/currency).
 */
export const UpdatePreferencesSchema = z.object({
  locale: z.enum(['en', 'pt']).optional(),
  currency: z.enum(['BRL', 'USD', 'EUR']).optional(),
});
export type UpdatePreferencesDto = z.infer<typeof UpdatePreferencesSchema>;

/**
 * Schema for login. `identifier` is a username OR email; `username`/`email` are accepted as aliases
 * for backward compatibility. At least one identifier plus a password is required.
 */
export const LoginSchema = z
  .object({
    identifier: z.string().trim().min(1).optional(),
    username: z.string().trim().min(1).optional(),
    email: z.string().trim().min(1).optional(),
    password: z.string().min(1, 'Password is required'),
    rememberMe: z.boolean().optional(),
  })
  .refine((d) => Boolean(d.identifier || d.username || d.email), {
    message: 'identifier, username or email is required',
    path: ['identifier'],
  });
export type LoginDto = z.infer<typeof LoginSchema>;

// Types derived from schemas
export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;
export type CreateUserDto = z.infer<typeof CreateUserSchema>;
export type RegisterDto = z.infer<typeof RegisterSchema>;
/**
 * Prazo da sessão no servidor: sem "lembrar-me" = 24 h (igual ao cookie da tela), com "lembrar-me" = 30 dias,
 * sessão reemitida mantém o prazo da anterior. O valor padrão é medido com a variável JWT_EXPIRES_IN ausente:
 * o resultado não depende do .env da máquina.
 */
import jwt from 'jsonwebtoken';

type JwtModulo = typeof import('../jwt');

const HORA = 60 * 60;
const DIA = 24 * HORA;
const PAYLOAD = { id: 'u1', username: 'ana', role: 'USER', tokenVersion: 0 };

/** Carrega lib/jwt do zero com a variável no valor pedido (undefined = ausente) e restaura o ambiente depois. */
async function carregaJwt(valor: string | undefined): Promise<JwtModulo> {
  const anterior = process.env.JWT_EXPIRES_IN;
  if (valor === undefined) delete process.env.JWT_EXPIRES_IN;
  else process.env.JWT_EXPIRES_IN = valor;
  try {
    let modulo!: JwtModulo;
    await jest.isolateModulesAsync(async () => {
      modulo = await import('../jwt');
    });
    return modulo;
  } finally {
    if (anterior === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = anterior;
  }
}

const duracao = (token: string) => {
  const { iat, exp } = jwt.decode(token) as { iat: number; exp: number };
  return exp - iat;
};

describe('prazo da sessão (lib/jwt)', () => {
  it('sem "lembrar-me" e sem variável de ambiente: 24 h exatas', async () => {
    const { generateToken } = await carregaJwt(undefined);
    expect(duracao(generateToken(PAYLOAD))).toBe(DIA);
    expect(duracao(generateToken(PAYLOAD, { rememberMe: false }))).toBe(DIA);
  });

  it('variável vazia vale como ausente: 24 h exatas', async () => {
    const { generateToken } = await carregaJwt('');
    expect(duracao(generateToken(PAYLOAD))).toBe(DIA);
  });

  it('com "lembrar-me": 30 dias, com ou sem variável', async () => {
    for (const valor of [undefined, '2h']) {
      const { generateToken } = await carregaJwt(valor);
      expect(duracao(generateToken(PAYLOAD, { rememberMe: true }))).toBe(30 * DIA);
    }
  });

  it('a variável de ambiente continua mandando quando é definida', async () => {
    const { generateToken } = await carregaJwt('2h');
    expect(duracao(generateToken(PAYLOAD))).toBe(2 * HORA);
  });

  it('sessão reemitida com prazo fixo não passa do prazo original', async () => {
    const { generateToken, verifyToken } = await carregaJwt(undefined);
    const original = generateToken(PAYLOAD);
    const { exp } = jwt.decode(original) as { exp: number };

    const reemitido = generateToken({ ...PAYLOAD, tokenVersion: 1 }, { expiresAt: exp });

    expect(verifyToken(reemitido).exp).toBe(exp);
    expect(duracao(reemitido)).toBeLessThanOrEqual(DIA);
  });
});

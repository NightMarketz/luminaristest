/** Nome e atributos do cookie de sessão por ambiente (BE-INCR-FIX-AUTH-CONTA-19, escolhas 1 e 2). */
import type { Response } from 'express';

function load(nodeEnv: string) {
  const saved = process.env.NODE_ENV;
  process.env.NODE_ENV = nodeEnv;
  try {
    let mod!: typeof import('../sessionCookie');
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('../sessionCookie');
    });
    return mod;
  } finally {
    process.env.NODE_ENV = saved;
  }
}

describe.each([
  ['production', '__Host-lumi_session', true],
  ['development', 'lumi_session', false],
  ['test', 'lumi_session', false],
])('NODE_ENV=%s', (nodeEnv, name, secure) => {
  it(`grava e apaga ${name} com os mesmos atributos, sem Domain`, () => {
    const { setSessionCookie, clearSessionCookie } = load(nodeEnv);
    const res = { cookie: jest.fn(), clearCookie: jest.fn() };
    const exp = Math.floor(Date.now() / 1000) + 3600;

    setSessionCookie(res as unknown as Response, 't', exp);
    clearSessionCookie(res as unknown as Response);

    const attributes = { httpOnly: true, path: '/', sameSite: 'strict', secure };
    expect(res.cookie).toHaveBeenCalledWith(name, 't', { ...attributes, maxAge: expect.any(Number) });
    expect(res.cookie.mock.calls[0][2].maxAge).toBeGreaterThanOrEqual(3_598_000);
    expect(res.cookie.mock.calls[0][2].maxAge).toBeLessThanOrEqual(3_600_000);
    expect(res.clearCookie).toHaveBeenCalledWith(name, attributes);
  });
});

/** Servidor falso das rotas do segundo fator: só o `fetch` é trocado, o `apiClient` é o de verdade. */
export const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
export const ok = (data?: unknown) => reply(200, data === undefined ? { success: true } : { success: true, data });

export const WORDS = 'abacate abdomen abelha aberto abismo abotoar abranger abreviar abrigar abrupto absinto absoluto'.split(' ');
export const PHRASE = { recoveryPhrase: WORDS, confirmPositions: [2, 5, 11] };
export const SETUP = {
  secret: 'JBSWY3DPEHPK3PXP',
  otpauthUri: 'otpauth://totp/Luminaris:ana?secret=JBSWY3DPEHPK3PXP&issuer=Luminaris',
  ...PHRASE,
};
export const OFF = { enabled: false, enabledAt: null, recoveryPhraseCreatedAt: null, setupPending: false, phoneLast4: null };
export const ON = {
  ...OFF,
  enabled: true,
  enabledAt: '2026-12-20T12:00:00.000Z',
  recoveryPhraseCreatedAt: '2026-12-20T12:00:00.000Z',
  phoneLast4: '7777',
};

import { EMAIL_PURPOSE_SENDER, type EmailPurpose } from '../dtos/EmailDto';
import { EMAIL_TEMPLATES, PLACEHOLDER, renderEmail } from '../domain/templates';

const KEYS = Object.keys(EMAIL_TEMPLATES);
const variables = (t: { subject: string; lines: readonly string[] }) =>
  [...[t.subject, ...t.lines].join('\n').matchAll(PLACEHOLDER)].map((m) => m[1]).sort();

describe('modelos de e-mail (item 10)', () => {
  it('há um modelo para cada finalidade PLATFORM', () => {
    const platform = (Object.keys(EMAIL_PURPOSE_SENDER) as EmailPurpose[])
      .filter((p) => EMAIL_PURPOSE_SENDER[p] === 'PLATFORM')
      .map((p) => p.toLowerCase().replace(/_/g, '-'));
    expect([...KEYS].sort()).toEqual(platform.sort());
  });

  it.each(KEYS)('%s: pt e en têm as mesmas chaves, linhas e variáveis', (key) => {
    const { pt, en } = EMAIL_TEMPLATES[key];
    expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort());
    expect(en.lines).toHaveLength(pt.lines.length);
    expect(variables(en)).toEqual(variables(pt));
    expect(en.subject).not.toBe(pt.subject);
  });

  it('só a troca de senha tem link; o valor é escapado no HTML e o texto fica cru', () => {
    const link = 'https://app.example.com/users/reset-password#t=a&b="<x>';
    const body = renderEmail('password-reset', 'pt', { link });
    expect(body.text).toContain(link);
    expect(body.html).not.toContain('<x>');
    expect(body.html).toContain('<a href="https://app.example.com/users/reset-password#t=a&#38;b=&#34;&#60;x&#62;">');
    for (const key of KEYS.filter((k) => k !== 'password-reset')) {
      expect(variables(EMAIL_TEMPLATES[key].pt)).not.toContain('link');
      const vars = { changedAt: 'x', availableAt: 'x', phoneLast4: '1234' };
      expect(renderEmail(key, 'en', vars).html).not.toMatch(/<a |<img/);
    }
  });

  it('modelo desconhecido ou variável que falta lança, sem valor na mensagem', () => {
    expect(() => renderEmail('toString', 'pt', {})).toThrow('Modelo de e-mail desconhecido');
    expect(() => renderEmail('recovery-phone-notice', 'pt', { outro: 'segredo-9999' })).toThrow(/falta a variável phoneLast4$/);
  });
});

/**
 * Modelos de mensagem (item 10): um arquivo por `templateKey`, pt e en. Texto e HTML sem imagem; o único link é a
 * linha `{{link}}` da troca de senha. Modelo novo entra em `EMAIL_TEMPLATES`; o teste cobra a paridade.
 */
import { passwordChangedNotice } from './passwordChangedNotice';
import { passwordReleaseNotice } from './passwordReleaseNotice';
import { passwordReset } from './passwordReset';
import { recoveryPhoneNotice } from './recoveryPhoneNotice';
import { secondFactorResetNotice } from './secondFactorResetNotice';

export type EmailLocale = 'pt' | 'en';

export interface EmailTemplate {
  pt: { subject: string; lines: readonly string[] };
  en: { subject: string; lines: readonly string[] };
}

export interface EmailBody {
  subject: string;
  text: string;
  html: string;
}

export const EMAIL_TEMPLATES: Readonly<Record<string, EmailTemplate>> = {
  'password-reset': passwordReset,
  'password-changed-notice': passwordChangedNotice,
  'second-factor-reset-notice': secondFactorResetNotice,
  'password-release-notice': passwordReleaseNotice,
  'recovery-phone-notice': recoveryPhoneNotice,
};

export const PLACEHOLDER = /\{\{(\w+)\}\}/g;

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Modelo ou variável que falta é erro de programação. A mensagem do erro leva só os nomes, nunca os valores. */
export function renderEmail(
  templateKey: string,
  locale: EmailLocale,
  vars: Readonly<Record<string, string | number>>,
): EmailBody {
  if (!Object.hasOwn(EMAIL_TEMPLATES, templateKey)) {
    throw new Error(`Modelo de e-mail desconhecido: ${templateKey}`);
  }
  const { subject, lines } = EMAIL_TEMPLATES[templateKey][locale];
  const fill = (line: string): string =>
    line.replace(PLACEHOLDER, (_match, name: string) => {
      if (!Object.hasOwn(vars, name)) throw new Error(`Modelo de e-mail ${templateKey}: falta a variável ${name}`);
      return String(vars[name]);
    });

  return {
    subject: fill(subject).replace(/[\r\n]+/g, ' '),
    text: lines.map(fill).join('\n\n'),
    html: lines
      .map((line) => {
        const safe = escapeHtml(fill(line));
        return line === '{{link}}' ? `<p><a href="${safe}">${safe}</a></p>` : `<p>${safe}</p>`;
      })
      .join(''),
  };
}

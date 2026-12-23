import type { EmailTemplate } from '.';

export const recoveryPhoneNotice: EmailTemplate = {
  pt: {
    subject: 'Telefone de recuperação da sua conta',
    lines: [
      'O telefone de recuperação da sua conta foi registrado. Final do número: {{phoneLast4}}.',
      'Se não foi você, troque a sua senha e fale com a equipe de suporte.',
    ],
  },
  en: {
    subject: 'Recovery phone of your account',
    lines: [
      'The recovery phone of your account was saved. Number ending in {{phoneLast4}}.',
      'If it was not you, change your password and contact the support team.',
    ],
  },
};

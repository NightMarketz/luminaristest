import type { EmailTemplate } from '.';

export const passwordChangedNotice: EmailTemplate = {
  pt: {
    subject: 'A senha da sua conta foi trocada',
    lines: [
      'A senha da sua conta foi trocada em {{changedAt}}.',
      'Se não foi você, fale com a equipe de suporte agora.',
    ],
  },
  en: {
    subject: 'The password of your account was changed',
    lines: [
      'The password of your account was changed on {{changedAt}}.',
      'If it was not you, contact the support team now.',
    ],
  },
};

import type { EmailTemplate } from '.';

export const passwordReleaseNotice: EmailTemplate = {
  pt: {
    subject: 'Pedido de liberação da senha da sua conta',
    lines: [
      'A equipe de suporte abriu um pedido para liberar a troca da senha da sua conta. A liberação só pode ser feita a partir de {{availableAt}}.',
      'Se não foi você, entre na sua conta com a sua senha: isso cancela o pedido. Depois fale com a equipe de suporte.',
    ],
  },
  en: {
    subject: 'Request to release the password of your account',
    lines: [
      'The support team opened a request to release a password change for your account. It can only be completed from {{availableAt}}.',
      'If it was not you, sign in with your password: that cancels the request. Then contact the support team.',
    ],
  },
};

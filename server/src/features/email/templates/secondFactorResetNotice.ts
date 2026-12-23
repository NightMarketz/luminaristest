import type { EmailTemplate } from '.';

export const secondFactorResetNotice: EmailTemplate = {
  pt: {
    subject: 'Pedido para desligar o segundo fator da sua conta',
    lines: [
      'Foi aberto um pedido para desligar o segundo fator da sua conta. Ele só pode ser atendido a partir de {{availableAt}}.',
      'Se não foi você, entre na sua conta, cancele o pedido e fale com a equipe de suporte.',
    ],
  },
  en: {
    subject: 'Request to turn off the second factor of your account',
    lines: [
      'A request was opened to turn off the second factor of your account. It can only be completed from {{availableAt}}.',
      'If it was not you, sign in to your account, cancel the request and contact the support team.',
    ],
  },
};

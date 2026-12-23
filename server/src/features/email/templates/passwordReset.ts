import type { EmailTemplate } from '.';

export const passwordReset: EmailTemplate = {
  pt: {
    subject: 'Troca de senha da sua conta',
    lines: [
      'Recebemos um pedido para trocar a senha da sua conta. Para escolher a senha nova, abra o link abaixo.',
      '{{link}}',
      'O link vale por 1 hora e serve uma vez. Se você não pediu, ignore esta mensagem: a sua senha não muda.',
    ],
  },
  en: {
    subject: 'Change the password of your account',
    lines: [
      'We received a request to change the password of your account. To choose a new password, open the link below.',
      '{{link}}',
      'The link is valid for 1 hour and works once. If you did not ask for it, ignore this message: your password stays the same.',
    ],
  },
};

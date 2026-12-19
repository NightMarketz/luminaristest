import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup } from '@testing-library/react';
import { createInstance } from 'i18next';
import { I18nContext } from 'next-i18next';
import { PollErro } from '../PollErro';
import pt from '../../../../../public/locales/pt/accounting.json';
import en from '../../../../../public/locales/en/accounting.json';

/** As mensagens são as que `FiscalDocumentLifecycleService` grava em `pollLastError`. */
const DENEGADA =
  'dfe_denegada_sem_protocolo:110 — a SEFAZ respondeu que a nota está denegada, mas não enviou o protocolo que comprova isso ' +
  '(cStat 110: Uso Denegado (emitente)). O número continua reservado.';
const RECUSADA = 'dfe_consulta_invalida:562 — a SEFAZ recusou a consulta (cStat 562: Rejeicao: Codigo Numerico difere)';

const CHAVE = '35261211222333000181650010000000021645656088';
/** 539: com a chave legível, e sem ela. O `porque` pode trazer outro cStat entre parênteses. */
const OUTRA_CHAVE = (chave: string | null) =>
  `dfe_duplicidade_outra_chave:539 — a SEFAZ já tem este número com outra chave de acesso${chave ? ` (${chave})` : ''}, e a consulta dela não confirmou (cStat 217: nao consta). ` +
  'Esta nota não foi autorizada, o número segue reservado e o sistema não emite outra sozinho. Resposta da SEFAZ: Rejeicao: Duplicidade';

async function mostrar(lng: 'pt' | 'en', erro: string) {
  const i18n = createInstance();
  await i18n.init({ lng, resources: { pt: { accounting: pt }, en: { accounting: en } }, interpolation: { escapeValue: false } });
  render(<I18nContext.Provider value={{ i18n }}><PollErro erro={erro} /></I18nContext.Provider>);
  const caixa = screen.getByTestId('fiscal-doc-poll-erro');
  return {
    tudo: caixa.textContent ?? '',
    frase: caixa.querySelector(':scope > p')?.textContent ?? '',
    chave: screen.queryByTestId('fiscal-doc-poll-chave'),
    detalhe: caixa.querySelector('details > p')?.textContent ?? null,
  };
}

describe('PollErro: por que a consulta da nota parou', () => {
  afterEach(cleanup);

  it.each([
    ['pt', DENEGADA, 'A SEFAZ respondeu que esta nota está denegada, mas não enviou o protocolo que comprova isso. O número continua reservado. Código da SEFAZ: 110.', 'Uso Denegado (emitente)'],
    ['en', DENEGADA, 'SEFAZ (the tax authority) replied that this invoice was denied, but did not send the protocol that proves it. The number remains reserved. SEFAZ code: 110.', 'Uso Denegado (emitente)'],
    ['pt', RECUSADA, 'A SEFAZ recusou a consulta desta nota. Código da SEFAZ: 562.', 'Rejeicao: Codigo Numerico difere'],
    ['en', RECUSADA, 'SEFAZ (the tax authority) refused the status check of this invoice. SEFAZ code: 562.', 'Rejeicao: Codigo Numerico difere'],
  ] as const)('%s: %s', async (lng, erro, frase, detalhe) => {
    const r = await mostrar(lng, erro);
    expect(r.frase).toBe(frase);
    expect(r.detalhe).toBe(detalhe);
    expect(r.tudo).not.toContain('dfe_');
  });

  it.each([
    ['pt', pt.dfe.poll.erro.desconhecido],
    ['en', en.dfe.poll.erro.desconhecido],
  ] as const)('%s: erro desconhecido usa o texto genérico e mantém o detalhe', async (lng, generico) => {
    const transporte = await mostrar(lng, 'sefaz_http: HTTP 503');
    expect(transporte.frase).toBe(generico);
    expect(transporte.detalhe).toBe('sefaz_http: HTTP 503');
    cleanup();
    const interno = await mostrar(lng, 'dfe_erro_novo:999 — texto do servidor');
    expect(interno.frase).toContain(generico);
    expect(interno.frase).toContain('999');
    expect(interno.detalhe).toBe('erro_novo — texto do servidor');
    expect(interno.tudo).not.toContain('dfe_');
  });

  it.each([
    ['pt', 'Esta nota não foi autorizada, e o número segue reservado. Antes de emitir de novo, confira a chave no portal da SEFAZ e fale com o contador. Código da SEFAZ: 539.', 'Chave informada pela SEFAZ: '],
    ['en', 'This invoice was not authorized, and the number remains reserved. Before issuing again, check the key on the SEFAZ portal and talk to your accountant. SEFAZ code: 539.', 'Access key reported by SEFAZ: '],
  ] as const)('%s: 539 diz o que fazer e mostra a chave fora do detalhe, com quebra de linha', async (lng, fim, rotulo) => {
    const com = await mostrar(lng, OUTRA_CHAVE(CHAVE));
    expect(com.frase).toContain(fim);
    expect(com.chave?.textContent).toBe(rotulo + CHAVE);
    expect(com.chave?.closest('details')).toBeNull();
    expect(com.chave?.querySelector('span')).toHaveClass('break-all');
    expect(com.detalhe).toContain('não confirmou (cStat 217: nao consta)');
    expect(com.detalhe).toContain('Resposta da SEFAZ: Rejeicao: Duplicidade');
    expect(com.tudo).not.toContain('dfe_');
    cleanup();
    const sem = await mostrar(lng, OUTRA_CHAVE(null));
    expect(sem.frase).toBe(com.frase);
    expect(sem.chave).toBeNull();
    expect(sem.tudo).not.toContain('dfe_');
  });

  it.each([
    ['pt', pt.dfe.poll.erro.semAssinatura],
    ['en', en.dfe.poll.erro.semAssinatura],
  ] as const)('%s: duplicidade sem assinatura pede para reconectar, fora do detalhe', async (lng, frase) => {
    const r = await mostrar(lng, 'dfe_duplicidade_sem_assinatura: a nota de uma tentativa anterior desta venda está autorizada na SEFAZ; reconecte a assinatura.');
    expect(r.frase).toBe(frase);
    expect(r.tudo).not.toContain('dfe_');
  });

  it.each([
    ['pt', pt.dfe.poll.erro.desconhecido],
    ['en', en.dfe.poll.erro.desconhecido],
  ] as const)('%s: falha de assinatura mantém o nome do erro e a exceção no detalhe', async (lng, generico) => {
    for (const excecao of ['TypeError', 'TimeoutError']) {
      const r = await mostrar(lng, `dfe_assinatura_psc_indisponivel: ${excecao}`);
      expect(r.frase).toBe(generico);
      expect(r.detalhe).toBe(`assinatura_psc_indisponivel: ${excecao}`);
      expect(r.tudo).not.toContain('dfe_');
      cleanup();
    }
  });

  it.each(['pt', 'en'] as const)('%s: mensagem que é só o código não deixa o detalhe vazio', async (lng) => {
    const r = await mostrar(lng, 'dfe_ambiente_divergente');
    expect(r.detalhe).toBe('ambiente_divergente');
    expect(r.tudo).not.toContain('dfe_');
  });

  it('mensagem cortada em 500 caracteres: a frase e o código continuam, e o detalhe não some', async () => {
    const r = await mostrar('pt', 'dfe_consulta_invalida:562 — a SEFAZ recusou a consulta (cStat 562: Rejeicao muito lon');
    expect(r.frase).toBe('A SEFAZ recusou a consulta desta nota. Código da SEFAZ: 562.');
    expect(r.detalhe).toContain('Rejeicao muito lon');
    expect(r.tudo).not.toContain('dfe_');
  });
});

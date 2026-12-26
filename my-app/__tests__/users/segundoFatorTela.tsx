import React from 'react';
import { expect, vi } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { SecondFactorSection } from '@/features/users/security/SecondFactorSection';
import { ok, reply, WORDS } from './segundoFatorServidor';

(globalThis as unknown as { React: typeof React }).React = React;

/** Cada arquivo de teste declara os `vi.mock`; aqui ficam os passos da seção, sobre o `fetch` falso dele. */
export function sectionDriver(apiFetch: ReturnType<typeof vi.fn>) {
  const routes: Record<string, Array<() => Response | Promise<Response>>> = {};
  const answer = (path: string, ...responses: Array<() => Response | Promise<Response>>) => {
    routes[path] = responses;
  };
  apiFetch.mockImplementation(async (path: string) => {
    const queue = routes[path];
    if (!queue?.length) return reply(404, { message: `sem resposta para ${path}` });
    return (queue.length > 1 ? queue.shift()! : queue[0])();
  });

  const bodies = (path: string) =>
    apiFetch.mock.calls.filter(([route]) => route === path).map(([, init]) => JSON.parse(init.body));
  const click = async (name: string) => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }));
    });
  };
  const fill = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const form = () => document.querySelector('form')!;
  const submit = async () => {
    await act(async () => {
      fireEvent.submit(form());
    });
  };
  const mount = async (status: object, actorKind = 'OWNER') => {
    answer('/auth/second-factor', () => ok(status));
    answer('/tenant/me', () => ok({ actorKind }));
    // Com o fator ligado a seção lê os aparelhos; quem testa a lista responde antes de montar.
    if (!routes['/auth/second-factor/devices']) answer('/auth/second-factor/devices', () => ok([]));
    const view = render(<SecondFactorSection />);
    await act(async () => {});
    return view;
  };
  /** Digita as 3 palavras pedidas (posições 2, 5 e 11). */
  const fillWords = (words = [WORDS[1], WORDS[4], WORDS[10]]) => {
    [2, 5, 11].forEach((position, i) => fill(`Palavra ${position}`, words[i]));
  };
  const noPhraseAnywhere = () => {
    const dump = [document.body.innerHTML, JSON.stringify(window.localStorage), JSON.stringify(window.sessionStorage), window.location.href].join(' ');
    WORDS.forEach((word) => expect(dump).not.toContain(word));
  };

  return { answer, bodies, click, fill, form, submit, mount, fillWords, noPhraseAnywhere };
}

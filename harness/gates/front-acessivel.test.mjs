// node --import tsx --test "gates/*.test.mjs"  (de dentro de harness/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { semAxe, semMarca, textosFixos } from './front-acessivel.mjs';

test('texto fixo: JSX e atributos de texto contam; tradução, número e classe não', () => {
  const tsx = `export const A = () => (
  <div className="flex" title="Salvar">
    Olá mundo
    {'Cancelar'}
    <input placeholder={t('x')} aria-label={'Nome'} />
    <p>{t('chave')} 42 &nbsp;</p>
  </div>
);`;
  assert.deepEqual(textosFixos(tsx, 'a.tsx').sort(), [2, 3, 4, 5]);
});

test('axe: exige teste que importe o componente e chame o axe', () => {
  const alvo = ['my-app/features/x/Botao.tsx'];
  const com = "import axe from 'axe-core';\nimport { Botao } from '../Botao';\nawait axe.run(container);";
  assert.deepEqual(semAxe(alvo, new Map([['my-app/features/x/__tests__/b.test.tsx', com]])), []);
  assert.deepEqual(semAxe(alvo, new Map([['my-app/features/x/b.test.tsx', com.replace('../Botao', '@/features/x/Botao')]])), []);
  assert.deepEqual(semAxe(alvo, new Map([['my-app/features/x/__tests__/b.test.tsx', "import { Botao } from '../Botao';"]])), alvo);
  assert.deepEqual(semAxe(alvo, new Map([['my-app/features/x/__tests__/b.test.tsx', com.replace('../Botao', '../Outro')]])), alvo);
});

test('branded: só a linha adicionada com Cents: number', () => {
  const diff = 'diff --git a/s.ts b/s.ts\n+++ b/s.ts\n@@ -0,0 +2 @@\n+  totalCents: number;\n';
  const textos = new Map([['s.ts', 'x\n  totalCents: number;\n  outroCents: number;']]);
  assert.deepEqual(semMarca(diff, textos), [{ arquivo: 's.ts', linha: 2 }]);
});

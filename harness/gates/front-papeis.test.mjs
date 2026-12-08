import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FrontCobertura } from '../schemas/front-cobertura.ts';
import { barril, classificarFront, lerConfig, soTipos, soVisual, soVisualQueDecide, validarConfig } from './front-papeis.mjs';

const json = () => JSON.parse(readFileSync(new URL('./front-cobertura.json', import.meta.url), 'utf8'));

test('o JSON passa no esquema e no validador; chave desconhecida reprova nos dois (CF-1.1)', () => {
  assert.equal(FrontCobertura.safeParse(json()).success, true);
  assert.deepEqual(validarConfig(json()), lerConfig());
  const topo = { ...json(), extra: 1 };
  const dentro = json();
  dentro.papeis[0].extra = 1;
  for (const ruim of [topo, dentro]) {
    assert.equal(FrontCobertura.safeParse(ruim).success, false);
    assert.throws(() => validarConfig(ruim), /fora da forma/);
  }
});

const papel = (caminho, texto) => {
  const r = classificarFront(caminho, texto);
  return r === null ? null : r.medido ? `${r.papel}:${r.regra}` : `fora:${r.fora}`;
};

test('papéis, e o primeiro que casa vale (CF-1.2)', () => {
  const codigo = 'export const x = 1;';
  assert.equal(papel('my-app/features/a/hooks/dados.ts', codigo), 'hook:teste-direto');
  assert.equal(papel('my-app/components/ui/useDialogFocus.ts', codigo), 'hook:teste-direto');
  assert.equal(papel('my-app/lib/users.ts', codigo), 'logica:teste-direto');
  assert.equal(papel('my-app/types/Role.ts', "export const Role = { ADMIN: 'a' };"), 'logica:teste-direto');
  assert.equal(papel('my-app/pages/_document.tsx', codigo), 'pagina:alcance');
  assert.equal(papel('my-app/features/a/Tela.tsx', codigo), 'componente:alcance');
  assert.equal(papel('my-app/next.config.js', codigo), null);
});

test('o que fica fora, e por qual prova (CF-1.2)', () => {
  assert.equal(papel('my-app/types/dto/x.gen.ts', 'export const a = 1;'), 'fora:gerado');
  assert.equal(papel('my-app/lib/__tests__/a.test.ts', ''), 'fora:teste');
  assert.equal(papel('my-app/types/User.ts', "import type { A } from './a';\nexport interface User { a?: A }"), 'fora:so-tipos');
  assert.equal(papel('my-app/lib/index.ts', "export * from './a';\nexport { b } from './b';"), 'fora:barril');
  assert.equal(papel('my-app/lib/index.ts', "export * from './a';\nexport function f() {}"), 'logica:teste-direto');
  assert.equal(soTipos("import { A } from './a';\nexport type B = A;"), false);
  assert.equal(soTipos('registrar();'), false);
  assert.equal(barril("export * from './a';", 'my-app/lib/tudo.ts'), false);
});

test('só visual é lista mais predicado; listado que decide é medido e reprova (CF-1.2)', () => {
  const botao = 'export function B({ a }: P) {\n  return <button className={a} />;\n}';
  assert.equal(soVisual(botao), true);
  assert.equal(papel('my-app/components/ui/Button.tsx', botao), 'fora:so-visual');
  assert.equal(papel('my-app/components/ui/Outro.tsx', botao), 'componente:alcance');
  const ternario = 'export const B = ({ a }) => (a ? <b /> : <i />);';
  assert.equal(papel('my-app/components/ui/Button.tsx', ternario), 'componente:alcance');
  assert.deepEqual(soVisualQueDecide(new Map([['my-app/components/ui/Button.tsx', ternario], ['my-app/lib/a.ts', ternario]])), ['my-app/components/ui/Button.tsx']);
  for (const decide of ['useState(0)', 'if (a) {}', 'a && b', 'a ?? b', 'a?.b', 'l.map((x) => x)', 'const f = () => { g(); };', 'function f() { g(); }']) {
    assert.equal(soVisual(decide), false, decide);
  }
});

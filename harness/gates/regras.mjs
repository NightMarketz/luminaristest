// Regras sob ratchet (E2), de lint ou próprias do harness (`harness/…`, produzidas pelo ratchet.mjs): cada uma tem um
// baseline próprio, que só encolhe. Entrada nova aqui entra com o baseline medido no mesmo PR; o nome literal `<lado>:<regra>` é o que o ratchet procura na base para saber se a regra
// já existia lá.
export const REGISTRO = [
  'server:complexity',
  'my-app:complexity',
  'server:luminaris/sem-date-now',
  'server:luminaris/env-fora-de-config',
  'server:luminaris/fetch-fora-de-adapter',
  'my-app:luminaris/sem-date-now',
  'my-app:luminaris/env-fora-de-config',
  'my-app:luminaris/fetch-fora-de-adapter',
  'server:harness/invariante-sem-propriedade',
  'my-app:harness/sem-teste-direto',
  'my-app:harness/sem-alcance-de-teste',
  'my-app:harness/texto-fixo',
];

export const LADOS = {
  server: { alvos: ['src'], config: 'eslint.config.mjs', sonda: 'src/app.ts' },
  'my-app': { alvos: ['pages', 'features', 'components', 'lib', 'types'], config: 'eslint.config.mjs', sonda: 'pages/_app.tsx' },
};

export function partes(nome) {
  const i = nome.indexOf(':');
  return { nome, lado: nome.slice(0, i), regra: nome.slice(i + 1) };
}

export const baselineDe = (nome) => `harness/gates/baselines/${partes(nome).lado}.${partes(nome).regra.replace(/^.*\//, '')}.json`;

// Relógio fixo do gate de teste novo (teste-novo-3x.mjs): só o Date é falso; começa em GATE_RELOGIO e anda.
jest.useFakeTimers({
  now: new Date(process.env.GATE_RELOGIO),
  advanceTimers: true,
  doNotFake: [
    'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
    'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
    'setTimeout', 'clearTimeout',
  ],
});
// O --seed do jest fixa a ordem dos testes, não os valores que uma propriedade gera: a semente do fast-check também.
const fc = require('fast-check');
fc.configureGlobal({ ...fc.readConfigureGlobal(), seed: Number(process.env.GATE_SEMENTE) });

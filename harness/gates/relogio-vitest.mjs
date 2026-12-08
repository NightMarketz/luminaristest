// Relógio fixo do gate de teste novo (teste-novo-3x.mjs): só o Date é falso; começa em GATE_RELOGIO e anda.
// Usa o `vi` global (o vitest do my-app roda com globals: true).
globalThis.vi.useFakeTimers({ now: new Date(process.env.GATE_RELOGIO), toFake: ['Date'], shouldAdvanceTime: true });

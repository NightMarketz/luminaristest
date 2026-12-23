// Semáforo de trabalho pesado por máquina (dono, chat, 2026-11-04: "Me da um prompt para implementar todas as 7
// sugestões"). Medido em 03–04/11: ~7 sessões em paralelo somaram 46 processos node (7,1 GB), o git falhou com "Out
// of memory" e o app caiu 3 vezes. Jest de integração, `next build` e o runner Puppeteer dos runbooks pegam uma vaga
// antes de rodar; sem vaga, esperam e mostram quem está ocupando. Regra R3 de D-2026-11-04-RECURSOS-LOCAIS.
//
// Vagas: $LUMINARIS_HEAVY_SLOTS; sem ela, `vagas_pesadas` de harness/limits.json. Arquivo ausente ou inválido: sai com 1,
// sem valor embutido (BRIEF HARNESS C-9). Travas: um arquivo por vaga em os.tmpdir()/luminaris-heavy-slots (ou
// $LUMINARIS_HEAVY_SLOTS_DIR), criado com `wx` (atômico) e com o PID do dono. Trava de processo morto, ou mais velha
// que 6 h (PID reaproveitado pelo Windows), é órfã e é tomada. No CI (`CI` setado) não faz nada.
//
// Uso:  node scripts/heavy-slot.cjs run [--label <nome>] -- <comando> [args...]   pega vaga, roda, libera
//       node scripts/heavy-slot.cjs status                                     lista quem ocupa
//       require('./heavy-slot.cjs').acquire({ label })                         → Promise<release()>
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_AGE_MS = 6 * 60 * 60_000;
// Quem já está dentro de uma vaga (ex.: `run -- npm run build`, cujo build pede vaga de novo) não pede outra.
const HELD_ENV = 'LUMINARIS_HEAVY_SLOT_HELD';
const ARQUIVO_LIMITES = path.join(__dirname, '..', 'harness', 'limits.json');

class LimitesInvalidos extends Error {}
class ArgumentoRecusado extends Error {} // sai 1 como LimitesInvalidos: o comando não rodou

function vagasPadrao() {
  let dados;
  try {
    dados = JSON.parse(fs.readFileSync(ARQUIVO_LIMITES, 'utf8'));
  } catch (e) {
    throw new LimitesInvalidos(`[heavy-slot] limites ausentes ou ilegíveis em ${ARQUIVO_LIMITES}: ${e.message}`);
  }
  if (dados?.versao !== 1 || !(Number.isInteger(dados.vagas_pesadas) && dados.vagas_pesadas > 0)) {
    throw new LimitesInvalidos(`[heavy-slot] limites inválidos em ${ARQUIVO_LIMITES}: esperado versao 1 e vagas_pesadas inteiro positivo`);
  }
  return dados.vagas_pesadas;
}

function config(env = process.env) {
  const n = Number.parseInt(env.LUMINARIS_HEAVY_SLOTS ?? '', 10);
  const g = Number.parseFloat(env.LUMINARIS_HEAVY_MIN_FREE_GB ?? '');
  return {
    slots: Number.isInteger(n) && n > 0 ? n : vagasPadrao(),
    dir: env.LUMINARIS_HEAVY_SLOTS_DIR || path.join(os.tmpdir(), 'luminaris-heavy-slots'),
    // Piso de memória virtual livre para entrar (0 desliga). Dono, chat, 07/11: "smepre que roda sabotagem no meu pc ele
    // trava". O log do Windows (Resource-Exhaustion-Detector, id 2004) marcou memória virtual insuficiente 20+ vezes de
    // 06/11 23:19 a 07/11 09:31, com RAM física sobrando: o limite é o de commit (RAM + pagefile = 46,8 GB), e com a
    // máquina parada já havia 39,3 GB comprometidos. Duas vagas cheias não bastam; falta olhar a memória.
    minFreeGb: Number.isFinite(g) && g >= 0 ? g : 6,
  };
}

// Memória virtual livre (commit) em GB. No Windows é FreeVirtualMemory (o que acaba antes da RAM física); fora dele,
// os.freemem(). Consulta no máximo a cada 10 s (cada consulta abre um powershell). Falha ao medir → não bloqueia.
let memCache = { at: 0, gb: Infinity };
function livreGbReal() {
  if (Date.now() - memCache.at < 10_000) return memCache.gb;
  let gb = Infinity;
  if (process.platform === 'win32') {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory'], { encoding: 'utf8', timeout: 15_000, windowsHide: true });
    const kb = Number.parseInt(String(r.stdout).trim(), 10);
    if (Number.isFinite(kb)) gb = kb / 1024 / 1024;
  } else {
    gb = os.freemem() / 1024 ** 3;
  }
  memCache = { at: Date.now(), gb };
  return gb;
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM'; // existe, mas é de outro usuário
  }
}

// No Windows, criar, ler ou apagar a trava enquanto outro processo a tem aberta dá EPERM por instantes
// (L-20261217-000208-ac73). Insiste, como harness/engine/armazem.ts; persistindo, o erro sobe.
function insistir(fn) {
  for (let vez = 1; ; vez++) {
    try {
      return fn();
    } catch (e) {
      if (vez >= 20 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
}

/** `undefined` = sumiu ou não deu para ler; `null` = há trava e o conteúdo é ilegível (sendo escrita ou corrompida). */
function readLock(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return e instanceof SyntaxError ? null : undefined;
  }
}

const isOrphan = (info, now = Date.now()) => !info || !isAlive(info.pid) || now - info.since > MAX_AGE_MS;

// Trava ausente ou que não deu para ler não é órfã: apagar ali derrubaria a de quem chegou no meio
// (L-20261216-123745-aafb). Arquivo recém-criado e ainda vazio só é órfão se continuar ilegível depois de 2 s.
function travaOrfa(file) {
  const atual = readLock(file);
  if (atual === undefined) return false;
  if (atual === null) return Date.now() - (insistir(() => fs.statSync(file, { throwIfNoEntry: false }))?.mtimeMs ?? Infinity) >= 2000;
  return isOrphan(atual);
}

function criar(file, info) {
  try {
    insistir(() => fs.writeFileSync(file, JSON.stringify(info), { flag: 'wx' }));
    return true;
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    return false;
  }
}

// Só apaga se a trava ainda é nossa. Vencida (6 h), pode estar sendo retomada agora: fica para quem a retomar.
function soltar(file, info) {
  insistir(() => {
    const atual = readLock(file); // a cada tentativa: entre uma e outra a trava pode ter trocado de dono
    if (atual?.pid === info.pid && atual.since === info.since && !isOrphan(atual)) fs.rmSync(file, { force: true });
  });
}

/**
 * Pega a trava. A órfã só é apagada por quem tem `<trava>.retomada`, e depois de conferir de novo: sem isso dois
 * processos apagam e criam por cima um do outro e ficam os dois com a vaga (L-20261217-005804-74ff). A `.retomada` é
 * uma trava igual às outras, então a de um processo morto também é retomada.
 */
function ocupar(file, info) {
  if (criar(file, info)) return true;
  if (!travaOrfa(file)) return false;
  const vez = `${file}.retomada`;
  const daVez = { ...info, since: Date.now() };
  if (!ocupar(vez, daVez)) return false;
  try {
    if (!travaOrfa(file)) return false;
    insistir(() => fs.rmSync(file, { force: true }));
    return criar(file, info);
  } finally {
    soltar(vez, daVez);
  }
}

/** Uma tentativa em todas as vagas: devolve o arquivo pego ou null. */
function tryTake({ slots, dir }, info) {
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < slots; i++) {
    const file = path.join(dir, `slot-${i}.lock`);
    if (ocupar(file, info)) return file;
  }
  return null;
}

function holders(cfg = config()) {
  const out = [];
  for (let i = 0; i < cfg.slots; i++) {
    const info = readLock(path.join(cfg.dir, `slot-${i}.lock`));
    if (info && !isOrphan(info)) out.push({ slot: i, ...info });
  }
  return out;
}

const describe = (h) =>
  `  vaga ${h.slot}: PID ${h.pid} · ${h.label} · ${h.cwd} · há ${Math.round((Date.now() - h.since) / 60_000)} min`;

/**
 * Pega uma vaga; resolve com release(). Espera sem prazo, avisando quem ocupa a cada `noticeMs`.
 * No CI, ou dentro de outra vaga, resolve na hora com release() vazio.
 */
async function acquire({
  label = 'trabalho pesado', env = process.env, pollMs = 2000, noticeMs = 60_000, timeoutMs = Infinity, log = console.error,
  livreGb = livreGbReal,
} = {}) {
  if (env.CI || env[HELD_ENV]) return () => {};
  const cfg = config(env);
  const info = { pid: process.pid, label, cwd: process.cwd(), since: Date.now() };
  const deadline = Date.now() + timeoutMs;
  let livre = Infinity;
  const temMemoria = () => cfg.minFreeGb <= 0 || (livre = livreGb()) >= cfg.minFreeGb;
  let file = temMemoria() ? tryTake(cfg, info) : null;
  let lastNotice = 0;
  while (!file) {
    if (Date.now() > deadline) throw new Error(`[heavy-slot] ${label}: sem vaga em ${timeoutMs} ms`);
    if (Date.now() - lastNotice >= noticeMs) {
      lastNotice = Date.now();
      if (livre < cfg.minFreeGb) {
        log(`[heavy-slot] ${label}: só ${livre.toFixed(1)} GB de memória virtual livre (piso ${cfg.minFreeGb} GB); ` +
          'esperando. Feche o que não usa (dev server parado, `wsl --shutdown`) ou ajuste LUMINARIS_HEAVY_MIN_FREE_GB.');
      } else {
        log(`[heavy-slot] ${label}: as ${cfg.slots} vagas de trabalho pesado estão ocupadas; esperando.`);
      }
      for (const h of holders(cfg)) log(describe(h));
    }
    await new Promise((r) => setTimeout(r, pollMs));
    file = temMemoria() ? tryTake(cfg, info) : null;
  }
  env[HELD_ENV] = String(process.pid);
  let solto = false;
  const release = () => {
    if (solto) return;
    solto = true;
    delete env[HELD_ENV];
    soltar(file, info);
  };
  process.once('exit', release);
  return release;
}

// No Windows, `npx`/`next` são .cmd e só rodam pelo cmd.exe; cada argumento vai citado e com `^` nos metacaracteres,
// como o cross-spawn faz. Sem isso o `>` de um `node -e "…=>…"` vira redirecionamento. No POSIX, sem shell.
const META = /([()\][%!^"`<>&|;, *?])/g;
const quoteWin = (a) => `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\*)$/, '$1$1')}"`.replace(META, '^$1');
const linhaWin = (cmd) => {
  // Executável com espaço (C:\Program Files\nodejs\node.exe) vai entre aspas: o cmd.exe não aceita `^ ` no nome.
  const exe = /\s/.test(cmd[0]) ? `"${cmd[0]}"` : cmd[0].replace(META, '^$1');
  return [exe, ...cmd.slice(1).map(quoteWin)].join(' ');
};

// Programa que o cmd.exe acharia para `nome`: a pasta atual e depois o PATH, com as extensões do PATHEXT.
function alvoWin(nome, env, cwd) {
  if (/[\\/]/.test(nome) || path.extname(nome)) return nome;
  const exts = (env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const chavePath = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  // o Windows acha `npx` em `npx.cmd` e `NPX.CMD` igual: a comparação ignora a caixa, como a do sistema de arquivos dele
  for (const dir of [cwd, ...String(chavePath ? env[chavePath] : '').split(';').filter(Boolean)]) {
    let nomes;
    try {
      nomes = fs.readdirSync(dir);
    } catch {
      continue;
    }
    const porCaixa = new Map(nomes.map((n) => [n.toLowerCase(), n]));
    for (const ext of exts) {
      const real = porCaixa.get((nome + ext).toLowerCase());
      if (real !== undefined) return path.join(dir, real);
    }
  }
  return nome;
}

/**
 * Argumento que o cmd.exe leria duas vezes (L-20261204-224440-293a). A linha acima cita cada argumento para UMA leitura
 * do cmd.exe; um `.cmd`/`.bat` (shim do npm, `npx`, `next`) repassa `%*` e o cmd relê: a aspa dupla do argumento fecha
 * a citação (`a" & outro & "b` roda `outro`), `%` e `!` expandem variável e a quebra de linha corta o comando. Esses
 * argumentos são recusados quando o alvo não é um `.exe`/`.com`; com o `.exe` direto (`node.exe`), passam. Devolve o
 * motivo ou null.
 *
 * Por que `%` e `!` continuam recusados (L-20261217-005805-eb34): por `npx` e pelo shim comum do npm eles chegaram
 * intactos (medido em 17/12), mas um `.cmd` que usa `call` ou expansão atrasada os expande de novo, e daqui não dá para
 * saber o que o `.cmd` faz por dentro. Recusar custa trocar pelo `.exe`; deixar passar pode trocar o argumento calado.
 */
function argumentoQueOCmdRele(cmd, { platform = process.platform, env = process.env, cwd = process.cwd() } = {}) {
  if (platform !== 'win32') return null;
  const alvo = alvoWin(cmd[0], env, cwd);
  if (/\.(?:exe|com)$/i.test(alvo)) return null;
  const a = cmd.slice(1).find((x) => /["%!\r\n]/.test(x));
  return a === undefined ? null
    : `heavy-slot: o argumento ${JSON.stringify(a)} tem ${JSON.stringify(/["%!\r\n]/.exec(a)[0])}, e ${path.basename(alvo)} não é .exe: ` +
      'o cmd.exe relê a linha no .cmd e o argumento viraria outro comando. Chame o programa pelo .exe (node.exe …) ou tire o caractere.';
}

function spawnCmd(cmd) {
  if (process.platform !== 'win32') return spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: process.env });
  return spawn(process.env.comspec || 'cmd.exe', ['/d', '/s', '/c', `"${linhaWin(cmd)}"`], {
    stdio: 'inherit', env: process.env, windowsVerbatimArguments: true,
  });
}

/** `run -- <comando>`: pega vaga, roda o comando, libera e devolve o exit code. */
async function run(argv) {
  const sep = argv.indexOf('--');
  const opts = sep === -1 ? [] : argv.slice(0, sep);
  const cmd = sep === -1 ? argv : argv.slice(sep + 1);
  if (!cmd.length) throw new Error('uso: node scripts/heavy-slot.cjs run [--label <nome>] -- <comando> [args...]');
  const recusa = argumentoQueOCmdRele(cmd);
  if (recusa) throw new ArgumentoRecusado(recusa);
  const li = opts.indexOf('--label');
  const release = await acquire({ label: li !== -1 ? opts[li + 1] : cmd.join(' ') });
  const child = spawnCmd(cmd);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
  const code = await new Promise((r) => child.on('exit', (c, s) => r(c ?? (s ? 1 : 0))));
  release();
  return code;
}

module.exports = { acquire, holders, config, run, HELD_ENV, argumentoQueOCmdRele, linhaWin };

if (require.main === module) {
  const [sub, ...rest] = process.argv.slice(2);
  if (sub === 'run') {
    run(rest).then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(e instanceof LimitesInvalidos || e instanceof ArgumentoRecusado ? 1 : 2); });
  } else if (sub === 'status') {
    let cfg;
    try {
      cfg = config();
    } catch (e) {
      console.error(e.message);
      process.exit(1);
    }
    const hs = holders(cfg);
    console.log(`${hs.length}/${cfg.slots} vagas ocupadas (${cfg.dir})`);
    for (const h of hs) console.log(describe(h));
  } else {
    console.error('uso: node scripts/heavy-slot.cjs run [--label <nome>] -- <comando>  |  status');
    process.exit(2);
  }
}

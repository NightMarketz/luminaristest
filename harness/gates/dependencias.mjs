#!/usr/bin/env node
// Cadeia de suprimento (E3, fase E-3 item 1): três travas sobre o lockfile único, sem instalar nada.
//   node harness/gates/dependencias.mjs sca         advisory high/critical fora da allowlist (ou com prazo vencido)
//   node harness/gates/dependencias.mjs licencas    licença fora da allowlist
//   node harness/gates/dependencias.mjs diretas     dependência direta fora da allowlist
// A allowlist é harness/gates/dependencias.json; mudar ela é PR vermelho (harness/**).
// Registro de pacotes fora do ar no `sca` avisa e sai 0, como o SAST: rede instável não trava o merge.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../..', import.meta.url));
export const MANIFESTOS = ['package.json', 'server/package.json', 'my-app/package.json', 'harness/package.json'];
const CAMPOS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const GRAVES = new Set(['high', 'critical']);

/** Advisories high/critical do `npm audit --json`: [{ id, pacote, severidade }], um por par advisory × pacote. */
export function advisories(auditoria) {
  const saida = new Map();
  for (const v of Object.values(auditoria.vulnerabilities ?? {})) {
    for (const via of v.via) {
      if (typeof via === 'string' || !GRAVES.has(via.severity)) continue;
      const id = via.url?.split('/').pop() ?? String(via.source);
      saida.set(`${id} ${via.name}`, { id, pacote: via.name, severidade: via.severity });
    }
  }
  return [...saida.values()].sort((a, b) => `${a.pacote}${a.id}`.localeCompare(`${b.pacote}${b.id}`));
}

export function julgarSca(achados, allowlist, hoje) {
  const falhas = [];
  for (const a of achados) {
    const e = allowlist.find((x) => x.id === a.id && x.pacote === a.pacote);
    if (!e) falhas.push(`${a.severidade} ${a.pacote} ${a.id}: fora da allowlist`);
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(e.prazo ?? '') || e.prazo < hoje) falhas.push(`${a.severidade} ${a.pacote} ${a.id}: prazo vencido ou inválido (${e.prazo})`);
  }
  const vivos = new Set(achados.map((a) => `${a.id} ${a.pacote}`));
  const sobras = allowlist.filter((e) => !vivos.has(`${e.id} ${e.pacote}`)).map((e) => `${e.pacote} ${e.id}`);
  return { falhas, sobras };
}

/** Expressão SPDX: `A OR B` basta um lado; `A AND B` exige os dois. Parênteses só em volta de um nível. */
export function licencaAceita(expressao, aceitas) {
  const limpa = expressao.replace(/[()]/g, ' ').trim();
  return limpa.split(/\s+OR\s+/i).some((lado) => lado.split(/\s+AND\s+/i).every((l) => aceitas.includes(l.trim())));
}

export function julgarLicencas(lock, { licencas, excecoes }) {
  const falhas = [];
  for (const [caminho, p] of Object.entries(lock.packages)) {
    if (!caminho.includes('node_modules/') || p.link) continue;
    const nome = caminho.split('node_modules/').pop();
    const licenca = p.license ?? '';
    // exceção (nome exato, ou prefixo terminado em `-`) vale para o pacote COM aquela licença: se ele trocar de licença, volta a falhar
    if (excecoes.some((e) => (e.pacote.endsWith('-') ? nome.startsWith(e.pacote) : nome === e.pacote) && e.licenca === licenca)) continue;
    if (!licenca || !licencaAceita(licenca, licencas)) falhas.push(`${nome}@${p.version}: licença ${licenca || '(sem)'}`);
  }
  return [...new Set(falhas)].sort();
}

export const diretasDe = (manifestos) =>
  [...new Set(manifestos.flatMap((m) => CAMPOS.flatMap((c) => Object.keys(m[c] ?? {}))))].sort();

const ler = (caminho) => JSON.parse(readFileSync(resolve(RAIZ, caminho), 'utf8'));

function main([modo]) {
  const regras = ler('harness/gates/dependencias.json');
  if (modo === 'diretas') {
    const novas = diretasDe(MANIFESTOS.map(ler)).filter((d) => !regras.diretas.includes(d));
    for (const d of novas) console.error(`FAIL dependência nova fora da allowlist: ${d} (harness/gates/dependencias.json)`);
    if (!novas.length) console.log('dependências diretas: ok');
    return novas.length ? 1 : 0;
  }
  if (modo === 'licencas') {
    const falhas = julgarLicencas(ler('package-lock.json'), regras);
    for (const f of falhas) console.error(`FAIL ${f}`);
    if (!falhas.length) console.log('licenças: ok');
    return falhas.length ? 1 : 0;
  }
  if (modo === 'sca') {
    // npm audit sai 1 quando acha algo: quem decide é o JSON
    const r = spawnSync('npm audit --json --package-lock-only', { cwd: RAIZ, encoding: 'utf8', shell: true, maxBuffer: 64 * 1024 * 1024 });
    let auditoria;
    try {
      auditoria = JSON.parse(r.stdout);
      if (!auditoria.vulnerabilities) throw new Error(auditoria.message ?? 'sem campo vulnerabilities');
    } catch (e) {
      console.log(`::warning title=SCA NÃO RODOU::npm audit não respondeu (${e.message}); nenhuma dependência foi conferida nesta run.`);
      return 0;
    }
    const { falhas, sobras } = julgarSca(advisories(auditoria), regras.advisories, new Date().toISOString().slice(0, 10));
    for (const f of falhas) console.error(`FAIL ${f}`);
    if (sobras.length) console.log(`allowlist com ${sobras.length} advisory que já não aparece: ${sobras.join(', ')}`);
    if (!falhas.length) console.log(`SCA: ok (${regras.advisories.length} na allowlist)`);
    return falhas.length ? 1 : 0;
  }
  console.error('uso: node harness/gates/dependencias.mjs <sca|licencas|diretas>');
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}

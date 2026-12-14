#!/usr/bin/env node
// Instala o pacote de skills do harness num projeto (ou no diretório global do usuário).
//   node instalar.mjs --alvo <dir-do-projeto> [--aplicar] [--forcar]     skills em <alvo>/.claude/skills (gates ficam em _harness/gates até o nível pedir)
//   node instalar.mjs --global [--aplicar] [--forcar]                      skills em ~/.claude/skills (valem para todo projeto)
// Sem --aplicar é SIMULAÇÃO (lista o que copiaria). Sem --forcar não sobrescreve arquivo existente.
// O que vai para onde:
//   skills/<nome>/            → .claude/skills/<nome>/                (a orquestradora e as 12 skills de camada)
//   _harness/                 → .claude/skills/_harness/              (templates, referências, schema, bin/ de apoio)
//   gates/*                   → .claude/skills/_harness/gates/        (embarcados; vão para scripts/ pela `_harness/bin/instalar-gates.mjs`, SÓ os que o nível pede)
// Nada é executado; nada fora do alvo é tocado. Saída: 0 ok · 1 conflito (arquivo existe) · 2 uso errado.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

function arquivos(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? arquivos(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));
}

export function plano(alvoSkills) {
  const itens = [];
  const skills = path.join(AQUI, 'skills');
  for (const s of fs.readdirSync(skills, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    for (const rel of arquivos(path.join(skills, s.name))) itens.push({ de: path.join(skills, s.name, rel), para: path.join(alvoSkills, s.name, rel) });
  }
  for (const rel of arquivos(path.join(AQUI, '_harness'))) itens.push({ de: path.join(AQUI, '_harness', rel), para: path.join(alvoSkills, '_harness', rel) });
  for (const rel of arquivos(path.join(AQUI, 'gates'))) itens.push({ de: path.join(AQUI, 'gates', rel), para: path.join(alvoSkills, '_harness', 'gates', rel) });
  return itens;
}

function main(argv) {
  const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
  const global = argv.includes('--global');
  const alvo = opt('--alvo');
  if (global === Boolean(alvo)) { console.error('uso: instalar.mjs (--alvo <dir> | --global) [--aplicar] [--forcar]'); return 2; }
  const raiz = global ? null : path.resolve(alvo);
  if (raiz && !fs.existsSync(raiz)) { console.error(`alvo não existe: ${raiz}`); return 2; }
  const itens = plano(global ? path.join(os.homedir(), '.claude', 'skills') : path.join(raiz, '.claude', 'skills'));
  const aplicar = argv.includes('--aplicar');
  const forcar = argv.includes('--forcar');
  const conflitos = itens.filter((i) => fs.existsSync(i.para));
  if (conflitos.length && !forcar) {
    console.error(`CONFLITO: ${conflitos.length} arquivo(s) já existem (use --forcar):\n- ${conflitos.slice(0, 15).map((c) => c.para).join('\n- ')}`);
    return 1;
  }
  for (const i of itens) {
    if (aplicar) { fs.mkdirSync(path.dirname(i.para), { recursive: true }); fs.copyFileSync(i.de, i.para); }
  }
  console.log(`${aplicar ? 'COPIADOS' : 'SIMULAÇÃO (nada escrito)'}: ${itens.length} arquivos${global ? ' → ~/.claude/skills' : ` → ${raiz}`}`);
  if (!aplicar) for (const i of itens.slice(0, 12)) console.log(`  ${path.relative(AQUI, i.de)}  →  ${i.para}`);
  if (!aplicar && itens.length > 12) console.log(`  … +${itens.length - 12}`);
  if (aplicar) console.log('Próximo passo: abra uma sessão no projeto e peça "/harness-orquestradora" (ela copia para scripts/ só os gates do nível escolhido).');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));

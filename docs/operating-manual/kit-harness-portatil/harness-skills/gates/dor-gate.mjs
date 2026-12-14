#!/usr/bin/env node
// Conferência mecânica do DoR em BRIEF/spec novo (docs/operating-manual/DOR-GATE-MECANICO-brief.md,
// F-DOR-1..8 ratificados pelo dono em 08/12/2026). As regras estão em docs/operating-manual/DOR-TEMPLATE.md.
//
// Julga o alvo que o PR cria, edita ou renomeia e que não existia no CORTE (o squash do #1538 na main):
// seção `## Critérios de aceite (DoR)` com 3 critérios válidos, linha `**Não funcional:**` com número
// (ou `não se aplica — motivo`) e `## Fora de escopo` com item. `DoR: dispensado — <tipo> — <motivo>` dispensa.
//
// O que NÃO pega (declarado no BRIEF): qualidade do critério, feature sem BRIEF nenhum, emenda dentro de
// BRIEF anterior ao corte, e cópia de BRIEF antigo que apaga o original (o git vê renomeação).
//
// Uso:
//   node scripts/dor-gate.mjs --base <ref> [--corte <sha>]   julga o que HEAD mudou contra <ref>
//   node scripts/dor-gate.mjs --arquivo <caminho...>         julga arquivos locais, sem olhar alcance
//   node scripts/dor-gate.mjs --imprime-corte                o CI busca esse commit antes de julgar
// Saída: 0 = passou ou nada a julgar · 1 = reprovado · 2 = uso errado ou base/corte/template ilegível.
// Teste: node --test scripts/dor-gate.test.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// [harness-kit] ALTERAÇÃO sobre o original do Luminaris: o corte (último commit anterior ao gate) e o mínimo de critérios
// vêm de `harness.config.json` (qualidade.dor_corte, qualidade.dor_min_criterios) ou de $HARNESS_DOR_CORTE.
// O sha abaixo é o do Luminaris: num projeto novo ele NÃO existe, e o gate sai com 2 até o corte ser definido.
const CFG_DOR = (() => { try { return JSON.parse(readFileSync('harness.config.json', 'utf8'))?.qualidade ?? {}; } catch { return {}; } })();
export const CORTE = process.env.HARNESS_DOR_CORTE ?? CFG_DOR.dor_corte ?? '7e5491eaac0ea928a8e9a4f9d3a2e65aa1a60c93';
export const TEMPLATE = 'docs/operating-manual/DOR-TEMPLATE.md';
const TIPOS = ['correcao', 'refatoracao', 'documental', 'bump'];
const MINIMO = CFG_DOR.dor_min_criterios ?? 3;

const normalizar = (texto) => texto.replace(/^\uFEFF/, '').normalize('NFC').replace(/\r\n?/g, '\n');

/** Arquivo `.md` sob `docs/`, fora das decisões, com `brief` ou `spec` (ou o plural) como palavra do nome. */
export function ehAlvo(caminho) {
  if (!caminho.startsWith('docs/') || !caminho.endsWith('.md') || caminho.startsWith('docs/plano/decisoes/')) return false;
  const nome = caminho.slice(caminho.lastIndexOf('/') + 1, -'.md'.length);
  return /(^|[^a-z])(briefs?|specs?)($|[^a-z])/i.test(nome);
}

/** Os `[...]` do bloco ```markdown do template. Caixa de checklist e link não são placeholder. */
export function placeholdersDoTemplate(template) {
  const bloco = normalizar(template).match(/^```markdown[ \t]*\n([\s\S]*?)^```[ \t]*$/m);
  if (!bloco) return [];
  const achados = [...bloco[1].matchAll(/\[[^[\]\n]+\](?!\()/g)].map((m) => m[0]);
  return [...new Set(achados)].filter((p) => !/^\[[ xX]\]$/.test(p));
}

/** Linhas do documento sem blocos cercados nem comentários HTML. */
function linhasVisiveis(texto) {
  const saida = [];
  let cerca = null;
  let comentario = false;
  for (const linha of normalizar(texto).split('\n')) {
    if (cerca) {
      const fecha = linha.match(/^\s*(`{3,}|~{3,})\s*$/);
      if (fecha && fecha[1][0] === cerca[0] && fecha[1].length >= cerca.length) cerca = null;
      saida.push('');
      continue;
    }
    const abre = comentario ? null : linha.match(/^\s*(`{3,}(?=[^`]*$)|~{3,})/);
    if (abre) {
      cerca = abre[1];
      saida.push('');
      continue;
    }
    let resto = linha;
    let fica = '';
    while (resto) {
      if (comentario) {
        const fim = resto.indexOf('-->');
        if (fim < 0) break;
        resto = resto.slice(fim + 3);
        comentario = false;
        continue;
      }
      // código em linha é consumido inteiro: um `<!--` citado nele não abre comentário
      const m = resto.match(/(`+)[\s\S]*?\1|<!--/);
      if (!m) {
        fica += resto;
        break;
      }
      comentario = m[0] === '<!--';
      fica += resto.slice(0, comentario ? m.index : m.index + m[0].length);
      resto = resto.slice(m.index + m[0].length);
    }
    saida.push(fica);
  }
  return saida;
}

/** Linhas da seção `## <titulo>` (numerada ou não) até o próximo `#` ou `##`; `null` se não existe. */
function secao(linhas, titulo) {
  const cabecalho = new RegExp(`^##[ \\t]+(?:\\d+(?:\\.\\d+)*[.)]?[ \\t]+)?${titulo.replace(/[()]/g, '\\$&')}[ \\t]*$`);
  const inicio = linhas.findIndex((l) => cabecalho.test(l));
  if (inicio < 0) return null;
  const fim = linhas.findIndex((l, i) => i > inicio && /^#{1,2}(\s|$)/.test(l));
  return linhas.slice(inicio + 1, fim < 0 ? undefined : fim);
}

const MARCADOR = /^(?:[-*+]|\d+[.)])(?:[ \t]+|$)/;

/** Item = linha de lista sem recuo mais as linhas recuadas abaixo dela, numa string só. */
function itens(linhas) {
  const saida = [];
  let atual = null;
  for (const linha of linhas) {
    if (MARCADOR.test(linha)) {
      atual = [linha];
      saida.push(atual);
    } else if (atual && /^[ \t]+\S/.test(linha)) {
      atual.push(linha.trim());
    } else if (linha.trim()) {
      atual = null;
    }
  }
  return saida.map((partes) => partes.join(' '));
}

function corpoDoItem(item) {
  const semMarcador = item.replace(MARCADOR, '');
  const caixa = /^[-*+]/.test(item) ? semMarcador.match(/^\[[ xX]\](?:[ \t]+|$)/) : null;
  return { texto: caixa ? semMarcador.slice(caixa[0].length) : semMarcador, caixa: Boolean(caixa) };
}

const semVerificacao = (texto) => texto.split(/[*_]{0,2}Verificação:/i)[0].replace(/[\s—–-]+$/, '');

/** Texto que não diz nada: vazio, reticências, TBD, TODO, "a definir" ou `<campo>` sem preencher. */
const vazio = (texto) => /^(?:|\.\.\.|…|tbd|todo|a definir|<[^>]*>)[.;]?$/i.test(texto.replace(/[*_`]/g, '').trim());

const temPlaceholder = (texto, placeholders) => placeholders.some((p) => texto.includes(p));

const palavra = (p) => `(?<![\\p{L}\\p{N}_])${p}(?![\\p{L}\\p{N}_])`;
const DADO_QUANDO_ENTAO = new RegExp([palavra('dad[oa]s?'), palavra('quando'), palavra('então')].join('[\\s\\S]*?'), 'iu');

function criterioValido(item, placeholders) {
  const { texto, caixa } = corpoDoItem(item);
  const nucleo = semVerificacao(texto);
  if (temPlaceholder(item, placeholders) || vazio(nucleo)) return false;
  return caixa || DADO_QUANDO_ENTAO.test(nucleo);
}

const LINHA_NF = /^([ \t]*)(?:(?:[-*+]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?\*\*Não funcional:\*\*(.*)$/i;

/** Toda linha `**Não funcional:**` da seção precisa trazer número ou `não se aplica — motivo`. */
function motivosNaoFuncional(linhas, placeholders) {
  const motivos = [];
  let achou = false;
  linhas.forEach((linha, i) => {
    const m = linha.match(LINHA_NF);
    if (!m) return;
    achou = true;
    const partes = [m[2]];
    for (const seguinte of linhas.slice(i + 1)) {
      if (!seguinte.trim() || seguinte.search(/\S/) <= m[1].length) break;
      partes.push(seguinte.trim());
    }
    const completo = partes.join(' ');
    if (temPlaceholder(completo, placeholders)) {
      motivos.push('a linha `**Não funcional:**` ainda tem placeholder do template');
      return;
    }
    const requisito = semVerificacao(completo).trim();
    const dispensada = requisito.match(/^não se aplica(?![\p{L}])(.*)$/iu);
    if (dispensada) {
      const motivo = dispensada[1].match(/^\s*[—–:-]+(.*)$/);
      if (!motivo || vazio(motivo[1])) motivos.push('`não se aplica` sem motivo (`não se aplica — motivo`)');
    } else if (!/\d/.test(requisito)) {
      motivos.push('requisito não funcional sem número (ou `não se aplica — motivo`)');
    }
  });
  if (!achou) motivos.push('falta a linha `**Não funcional:**` dentro da seção de critérios');
  return motivos;
}

function lerDispensa(linhas, placeholders) {
  let dispensa = null;
  const motivos = [];
  for (const linha of linhas) {
    const m = linha.match(/^(?:\*\*)?DoR:(?:\*\*)?[ \t]+dispensado(?![\p{L}])(.*)$/u);
    if (!m) continue;
    const campos = m[1].match(/^[ \t]*[—–-]+[ \t]*`?([a-z]+)`?[ \t]*[—–-]+(.*)$/);
    const motivo = campos?.[2].trim() ?? '';
    if (!campos || !TIPOS.includes(campos[1]) || vazio(motivo) || temPlaceholder(motivo, placeholders)) {
      motivos.push(`linha \`DoR: dispensado\` inválida: use \`DoR: dispensado — <${TIPOS.join('|')}> — <motivo>\``);
    } else {
      dispensa ??= { tipo: campos[1], motivo };
    }
  }
  return { dispensa, motivos };
}

/** @returns {{ ok: boolean, criterios: number, motivos: string[], dispensa: { tipo: string, motivo: string } | null }} */
export function avaliar(texto, placeholders) {
  const linhas = linhasVisiveis(texto);
  const dor = secao(linhas, 'Critérios de aceite (DoR)');
  const criterios = dor ? itens(dor).filter((item) => criterioValido(item, placeholders)).length : 0;

  const { dispensa, motivos } = lerDispensa(linhas, placeholders);
  if (motivos.length) return { ok: false, criterios, motivos, dispensa: null };
  if (dispensa) return { ok: true, criterios, motivos, dispensa };

  if (!dor) {
    motivos.push('falta a seção `## Critérios de aceite (DoR)`');
  } else {
    if (criterios < MINIMO) {
      motivos.push(
        `a seção tem ${criterios} critério(s) válido(s); o mínimo é ${MINIMO} ` +
          '(checklist `- [ ]` ou `Dado / quando / então`, sem placeholder)',
      );
    }
    motivos.push(...motivosNaoFuncional(dor, placeholders));
  }
  const fora = secao(linhas, 'Fora de escopo');
  if (!fora) {
    motivos.push('falta a seção `## Fora de escopo`');
  } else if (!itens(fora).some((item) => !temPlaceholder(item, placeholders) && !vazio(corpoDoItem(item).texto))) {
    motivos.push('`## Fora de escopo` sem item preenchido');
  }
  return { ok: motivos.length === 0, criterios, motivos, dispensa: null };
}

function git(raiz, ...args) {
  return execFileSync('git', args, {
    cwd: raiz,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** `git diff --name-status` de `de` até HEAD, só `docs/`. Renomeação devolve o caminho novo. */
function mudancas(raiz, de) {
  const campos = git(raiz, 'diff', '--name-status', '-M', '-l0', '-z', de, 'HEAD', '--', 'docs').split('\0');
  const saida = [];
  for (let i = 0; campos[i]; ) {
    const status = campos[i][0];
    const largura = status === 'R' || status === 'C' ? 3 : 2;
    saida.push({ status, caminho: campos[i + largura - 1] });
    i += largura;
  }
  return saida;
}

/** Alvos que o PR cria, edita ou renomeia (contra `base`) e que não existiam no `corte`. */
function alvosDoPr(raiz, base, corte) {
  for (const [nome, ref] of [['base', base], ['corte', corte]]) {
    try {
      git(raiz, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
    } catch {
      throw new Error(`não consigo ler o ${nome} "${ref}"; sem ele o gate não julga, e não passa por omissão`);
    }
  }
  const nascidos = new Set(mudancas(raiz, corte).filter((m) => m.status === 'A').map((m) => m.caminho));
  return mudancas(raiz, base)
    .filter((m) => m.status !== 'D' && nascidos.has(m.caminho) && ehAlvo(m.caminho))
    .map((m) => m.caminho);
}

function lerArgs(argv) {
  if (argv.length === 1 && argv[0] === '--imprime-corte') return { imprimeCorte: true };
  if (argv[0] === '--arquivo') {
    const arquivos = argv.slice(1);
    return arquivos.length && arquivos.every((a) => !a.startsWith('--')) ? { arquivos } : null;
  }
  const opcoes = {};
  for (let i = 0; i < argv.length; i += 2) {
    const [chave, valor] = [argv[i], argv[i + 1]];
    if (!['--base', '--corte'].includes(chave) || !valor || valor.startsWith('-') || opcoes[chave]) return null;
    opcoes[chave] = valor;
  }
  return opcoes['--base'] ? { base: opcoes['--base'], corte: opcoes['--corte'] ?? CORTE } : null;
}

const escapar = (texto) => texto.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escaparPropriedade = (texto) => escapar(texto).replace(/:/g, '%3A').replace(/,/g, '%2C');

function main(argv) {
  const args = lerArgs(argv);
  if (!args) {
    console.error('uso: node scripts/dor-gate.mjs --base <ref> [--corte <sha>] | --arquivo <caminho...> | --imprime-corte');
    return 2;
  }
  if (args.imprimeCorte) {
    console.log(CORTE);
    return 0;
  }
  let julgados;
  let placeholders;
  try {
    const raiz = git(process.cwd(), 'rev-parse', '--show-toplevel').trim();
    const template = args.arquivos ? readFileSync(join(raiz, TEMPLATE), 'utf8') : git(raiz, 'show', `HEAD:${TEMPLATE}`);
    placeholders = placeholdersDoTemplate(template);
    if (!placeholders.length) throw new Error(`${TEMPLATE} sem o bloco \`\`\`markdown com placeholders`);
    julgados = args.arquivos
      ? args.arquivos.map((caminho) => ({ caminho, texto: readFileSync(resolve(caminho), 'utf8') }))
      : alvosDoPr(raiz, args.base, args.corte).map((caminho) => ({ caminho, texto: git(raiz, 'show', `HEAD:${caminho}`) }));
  } catch (e) {
    console.error(`dor-gate: ${e.message}`);
    return 2;
  }
  if (!julgados.length) {
    console.log('dor-gate: nada a julgar (nenhum BRIEF/spec novo criado, editado ou renomeado).');
    return 0;
  }
  let reprovados = 0;
  for (const { caminho, texto } of julgados) {
    const r = avaliar(texto, placeholders);
    if (r.ok) {
      const dispensa = r.dispensa ? ` · dispensado (${r.dispensa.tipo}): ${r.dispensa.motivo}` : '';
      console.log(`dor-gate: ok ${caminho} · ${r.criterios} critério(s)${dispensa}`);
      continue;
    }
    reprovados += 1;
    for (const motivo of r.motivos) console.log(`::error file=${escaparPropriedade(caminho)}::${escapar(motivo)}`);
  }
  if (reprovados) console.log(`dor-gate: ${reprovados} arquivo(s) reprovado(s). Modelo da seção em ${TEMPLATE}.`);
  return reprovados ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}

#!/usr/bin/env node
// Caixa de lacunas: o caminho de toda lacuna, débito ou achado fora de escopo que uma sessão encontra até o
// maestro, que abre a sessão que o resolve (dono, chat, 2026-11-11: "se as sessões que estão realizando tarefas
// acharem lacunas, elas precisam enviar essas lacunas já direto pro orquestrador e o orquestrador já vai lançar
// outras sessões que vão resolver essas lacunas"). Regra: docs/plano/decisoes/D-2026-11-11-LACUNA-VAI-AO-MAESTRO.md.
//
// Onde fica: <git-common-dir>/lacunas/<id>.json — o `.git` da checkout principal, visível de toda worktree da
// máquina e nunca versionado. Um arquivo por lacuna (criado com `wx`), então sessões em paralelo não colidem.
// $LUMINARIS_LACUNAS_DIR troca a pasta (teste).
//
// Alcance: este arquivo só existe em worktree cortada depois de 11/11 (#1233). `instalar` copia o script para
// ~/.claude/tools/lacunas/lacunas.mjs, e a cópia serve a worktree antiga e a qualquer outro repositório git da máquina
// (cada repositório tem a sua caixa, no próprio .git):
//   node "$HOME/.claude/tools/lacunas/lacunas.mjs" add …     (mesmos comandos, mesma caixa)
// Mudou o script? Suba VERSAO e rode `node scripts/lacunas.mjs instalar`; enquanto a cópia global estiver atrás, todo
// comando rodado daqui avisa no stderr. No sentido inverso (este script atrás da cópia global, isto é, worktree
// desatualizada), `tomar` e `set` são recusados (sai com 1, "RECUSADO cópia velha: …"); ler, `add` e `soltar` seguem.
// $LACUNAS_TOOLS_DIR troca a pasta da cópia (teste).
//
// Uso:
//   node scripts/lacunas.mjs add --local <arquivo:linha> --classe <classe> --o-que "<o que falta/está errado>"
//        --evidencia "<o que foi lido ou rodado>" [--como-provar "<teste ou comando que falharia>"]
//        [--no <NÓ>] [--pr <n>] [--pai <id da lacuna que originou esta sessão>]
//        [--rodada <nome>]   (achado de rodada de revisão autorizada, não do caminho de uma tarefa)
//   node scripts/lacunas.mjs list [--abertas] [--paradas [dias]] [--por-arquivo] [--grupos] [--backlog] [--expansao] [--json]
//        --expansao: a caixa de expansão (D-2026-12-01), visão derivada: lacuna com matriz, G1–G4, que o maestro não despacha
//        (fora da meta, não é fork nem gate, não admitida). --backlog é a parte `aberta` dela. `add --pai` não recusa mais
//        a filha fora da meta: ela entra e cai aqui, sem pasta nova nem campo digitado (cada worktree roda a sua versão do script)
//        --grupos: lacunas não finais ligadas por arquivo ou rodada em comum — cada grupo de 2+ vai a planejamento macro
//        --paradas: tempo no estado atual acima do limite (aberta 3 d · em-sessao 2 d · com-dono 3 d · em-pr 7 d)
//        --por-arquivo: lacunas não finais agrupadas por arquivo (o maestro não abre duas sessões no mesmo arquivo)
//   node scripts/lacunas.mjs show <id>
//   node scripts/lacunas.mjs set <id> --estado <estado> --destino "<sessão / PR / pergunta / motivo>" [--pr <n>]
//        (mesmo estado e sem --classe: só regrava o destino; não zera o relógio de --paradas nem conta como despacho)
//        (--estado em-pr exige --pr, ou um pr já gravado na lacuna) [--classe <classe>]
//        (fork respondido: `set <id> --estado aberta --classe <a que a resposta definiu> --destino "dono, <data>: <resposta>"`)
//        (--estado em-sessao não marca mais a lacuna: é recusado sem posse própria. Quem abre sessão usa `tomar`; com a
//        posse, `set <id> --estado em-sessao --destino "…" --sessao "<a mesma sessão>"` só regrava o destino)
//   node scripts/lacunas.mjs tomar <id> --ferramenta <desktop|t3> --rotina <rotina> --sessao "<sessão>" [--correcao]
//        (D-2026-12-02: posse por lacuna, 12 h. Sai com 0 e imprime "posse: <id> · <ferramenta>/<rotina>: <sessão> até <ISO>";
//        posse viva de outro: sai com 3 e "RECUSADO posse viva: <ferramenta>/<rotina>: <sessão> desde <ISO>". Abra a sessão
//        só depois do 0. Sem --correcao: aberta → em-sessao. Com --correcao: a lacuna segue em-pr e ganha dono (correção
//        sobre PR que já existe). A corrida entre duas rotinas se decide na criação da trava <id>.<n>.posse, na pasta da caixa.
//        Só o `tomar` conta despacho (campo `despachos`, que `show` e `list --json` imprimem). Teto de 3 despachos a SESSÃO
//        (a correção com --correcao conta no `despachos`, mas só no teto do PR, da rotina: dono, 04/12, pergunta 7 da
//        D-2026-12-03; --correcao nunca manda a lacuna a com-dono pelo teto). O 4º pedido de sessão não abre sessão, sai com 4 e "RECUSADO teto de tentativas (3): <id> → com-dono", e a lacuna vai a com-dono com o
//        destino "teto de tentativas (3): …"; o dono devolve com `set <id> --estado aberta` e a conta de 3 recomeça)
//   node scripts/lacunas.mjs soltar <id>   (a sessão não abriu, ou terminou sem PR: em-sessao volta a aberta; em correção,
//        só a marca sai. Sempre sai com 0. A tentativa continua contando)
//   node scripts/lacunas.mjs triar [--simular]   (fork, gate e geração > 2 abertos → com-dono; o passo 0 do maestro;
//        a regra da geração vale só para lacuna despachável: a de expansão fica na caixa de expansão)
//   node scripts/lacunas.mjs sincronizar [--simular]   (lê o GitHub com `gh`: PR mergeado que toca o arquivo → resolvida;
//        mergeado sem tocar → só avisa; fechado sem merge → aberta; em-sessao com PR aberto → em-pr;
//        posse vencida (12 h sem PR novo) → em-sessao volta a aberta e a marca de correção sai da em-pr; a tentativa
//        continua contando)
//   node scripts/lacunas.mjs pulso [--marcar-dreno] [--rotina <rotina>]   (1ª linha: estados, paradas, dias desde o
//        último despacho a em-sessao; 2ª linha, sempre: "LOTE <n>/5 · mais velho <d> d · SO-DRENA|ABERTO", contando os
//        itens aprovar-merge abertos em <git-common-dir>/turno/dono-*.md — mais de 5, ou o mais velho há mais de 2 dias,
//        é SO-DRENA: a rotina não abre sessão nova, só corrige ou integra o que já está na fila ($LUMINARIS_TURNO_DIR
//        troca a pasta); com --rotina, "SESSOES HOJE <n>/8": os `tomar` de hoje daquela rotina, nas duas ferramentas;
//        e, se for preciso propor o cartão "Drenar a caixa", a linha DRENO; --marcar-dreno grava que o cartão foi
//        proposto, e por 1 dia nenhuma outra sessão o propõe de novo)
//   node scripts/lacunas.mjs instalar
//
// --local é caminho relativo à raiz do repositório onde o achado está. Caminho de fora dele (`../outra-worktree/…` ou
// absoluto alheio) é recusado: a lacuna vai na caixa da checkout onde o arquivo vive, ou no texto, sem caminho inventado.
//
// Classes: defeito · debito · spec (o BRIEF pedia e não foi feito) · feature (frente nova, sem spec) ·
//          fork (escolha de produto, lei, arquitetura ou irreversível) · gate (humano ou dado externo)
// Estados: aberta → em-sessao → em-pr → resolvida | com-dono | descartada (descartada exige o motivo no destino)
//
// Matriz (obrigatória no add; D-2026-11-25-MATRIZ-DE-LACUNAS, que substitui o rótulo único da CRITERIO-DE-ENTRADA):
//   --dominio <fiscal|contabil|dados|operacao|produto|engenharia>
//   --gravidade <G1..G5> (classe defeito/debito: dano de ter) ou --impacto <G1..G5> (spec/feature/fork/gate: custo de não ter)
//   --exposicao <E1..E4> --deteccao <silencioso|ruidoso> --certeza <verificado|inferido|assumido>
//   [--gatilho regressao,norma,vazamento,persistido]   (qualquer gatilho dá piso P1)
//   G5 (nit/estilo) só pede o domínio: fica na caixa, fora da contagem, sem paradas nem grupos.
//   Prioridade P0–P3 derivada (nunca digitada); meta do dreno = P0 + P1 + P2 do domínio fiscal; prazo P0 1 d · P1 7 d · P2 30 d.
//   node scripts/lacunas.mjs classificar <id> --motivo "<por quê>" [eixos]   (reclassifica; não muda estado nem relógio)
//   node scripts/lacunas.mjs list [--abertas] --prioridade <P0|P1|P2|P3|meta|sem|atrasada>

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

export const VERSAO = 11;
const EU = fileURLToPath(import.meta.url);
export const CLASSES = ['defeito', 'debito', 'spec', 'feature', 'fork', 'gate'];
export const ESTADOS = ['aberta', 'em-sessao', 'em-pr', 'resolvida', 'com-dono', 'descartada'];
export const FINAIS = ['resolvida', 'descartada'];
// Geração além disto (lacuna da lacuna…) não abre sessão sozinha: vai ao dono como "repensar".
// Era 3; a D-2026-11-25-MATRIZ-DE-LACUNAS §8b baixou para 2.
export const GERACAO_MAX = 2;
// Lacuna `aberta` há mais dias que isto sem destino é "parada": o maestro a lista no resumo com o motivo (OPS-007).
export const DIAS_PARADA = 3;
// Dias no estado atual (desde a última transição, não desde a criação) até a lacuna contar como parada.
// em-sessao 2: sessão que morreu sem PR. com-dono 3: pergunta sem resposta, ou respondida e não devolvida à fila.
// em-pr 7: PR que não anda (o `sincronizar` cobre o PR mergeado ou fechado).
export const LIMITES_DIAS = { aberta: DIAS_PARADA, 'em-sessao': 2, 'com-dono': 3, 'em-pr': 7 };
// Estas classes nunca abrem sessão sozinhas: o destino é sempre o dono (tabela §2 da D-2026-11-11).
export const CLASSES_DO_DONO = ['fork', 'gate'];
// Matriz de 6 eixos (dono, 25/11 — D-2026-11-25-MATRIZ-DE-LACUNAS). A natureza é a `classe`; os outros cinco vêm aqui.
const REGRA = 'D-2026-11-25-MATRIZ-DE-LACUNAS';
export const DOMINIOS = ['fiscal', 'contabil', 'dados', 'operacao', 'produto', 'engenharia'];
export const NIVEIS = ['G1', 'G2', 'G3', 'G4', 'G5'];
export const EXPOSICOES = ['E1', 'E2', 'E3', 'E4'];
export const DETECCOES = ['silencioso', 'ruidoso'];
export const CERTEZAS = ['verificado', 'inferido', 'assumido'];
export const GATILHOS = ['regressao', 'norma', 'vazamento', 'persistido'];
// Defeito e débito medem o dano de ter (`gravidade`); o resto mede o custo de não ter (`impacto`), na mesma escala (R6).
export const CLASSES_DE_DANO = ['defeito', 'debito'];
export const campoDoNivel = (classe) => (CLASSES_DE_DANO.includes(classe) ? 'gravidade' : 'impacto');
export const PRAZO_DIAS = { P0: 1, P1: 7, P2: 30 };
export const EIXOS = ['dominio', 'gravidade', 'impacto', 'exposicao', 'deteccao', 'certeza', 'gatilhos'];
// Regra de despacho da Linha (dono, 02/12 — D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE; mecânica M1..M7 do BRIEF
// docs/operating-manual/LINHA-CUSTO-TRAVA-LOTE-brief.md). Decide se a rotina abre sessão, como o heavy-slot decide a
// vaga: não julga código nem barra merge.
export const TETO_DESPACHOS = 3;    // despachos a sessão por lacuna; o 4º `tomar` manda a com-dono
export const PRAZO_POSSE_H = 12;    // horas até a posse vencer
export const TETO_SESSOES_DIA = 8;  // sessões por dia de uma rotina (`pulso --rotina`)
export const LIMITE_LOTE = 5;       // itens `aprovar-merge` abertos na fila do dono
export const IDADE_LOTE_D = 2;      // dias do item mais velho; acima de um dos dois a rotina só drena
export const FERRAMENTAS = ['desktop', 't3'];
export const MODOS_POSSE = ['sessao', 'correcao'];
// O estado em que cada modo de posse vale: sessão nova marca `em-sessao`; correção sobre PR que já existe fica em `em-pr`.
const ESTADO_DO_MODO = { sessao: 'em-sessao', correcao: 'em-pr' };
// Janela em que a trava recém-criada vale sem o registro confirmar: o `tomar` cria a trava e só depois grava o JSON.
const CARENCIA_TOMADA_MS = 60_000;

export const nivelDe = (l) => (NIVEIS.includes(l[campoDoNivel(l.classe)]) ? l[campoDoNivel(l.classe)] : null);
// G5 = nit/estilo: na caixa, fora da contagem.
export const contaNaCaixa = (l) => nivelDe(l) !== 'G5';

// §3 da decisão: tabela gravidade × exposição; silencioso sobe só P3→P2 e P2→P1, e não em E4 (R1); G1 nunca abaixo de
// P1 (R2, já na tabela); qualquer gatilho dá piso P1 (R3). G5 e lacuna sem matriz não têm prioridade (null).
export function prioridade(l) {
  const g = nivelDe(l);
  if (!g || g === 'G5' || !EXPOSICOES.includes(l.exposicao)) return null;
  const perto = l.exposicao === 'E1' || l.exposicao === 'E2';
  let p = { G1: perto ? 0 : 1, G2: perto ? 1 : 2, G3: 2, G4: 3 }[g];
  if (l.deteccao === 'silencioso' && l.exposicao !== 'E4' && p >= 2) p -= 1;
  if ((l.gatilhos ?? []).length && p > 1) p = 1;
  return `P${p}`;
}

// Meta do dreno: P0 + P1 + P2 do domínio fiscal. Lacuna sem matriz (caixa legada) conta como meta até ser classificada.
export function ehMeta(l) {
  if (!nivelDe(l)) return true;
  const p = prioridade(l);
  return p === 'P0' || p === 'P1' || (p === 'P2' && l.dominio === 'fiscal');
}

// Prazo contado da última classificação (ou do registro). P3 e G5 não têm prazo.
export function atrasada(l, agora = new Date()) {
  const dias = PRAZO_DIAS[prioridade(l)];
  if (!dias || FINAIS.includes(l.estado)) return false;
  const desde = new Date(l.classificacoes?.at(-1)?.em ?? l.criada);
  return agora - desde > dias * 86_400_000;
}

function lista(v) {
  if (v === undefined || v === '' || v === true) return [];
  return (Array.isArray(v) ? v : String(v).split(',')).map((x) => x.trim()).filter(Boolean);
}

// Valida a matriz completa de uma lacuna (já mesclada). Devolve os eixos normalizados.
export function validarMatriz(m, classe) {
  const campo = campoDoNivel(classe);
  const outro = campo === 'gravidade' ? 'impacto' : 'gravidade';
  if (m[outro] !== undefined && m[outro] !== '') {
    throw new Error(`classe ${classe} usa --${campo}, não --${outro} (dano de ter × custo de não ter; ${REGRA} R6)`);
  }
  const nivel = m[campo];
  if (!NIVEIS.includes(nivel)) throw new Error(`falta --${campo} <${NIVEIS.join('|')}> ou valor inválido (${nivel ?? 'vazio'}; ${REGRA})`);
  if (!DOMINIOS.includes(m.dominio)) throw new Error(`falta --dominio <${DOMINIOS.join('|')}> ou valor inválido (${m.dominio ?? 'vazio'})`);
  if (classe === 'defeito' && nivel === 'G5') throw new Error('classe defeito não aceita G5: sem efeito de comportamento é debito');
  const gatilhos = lista(m.gatilhos);
  for (const g of gatilhos) if (!GATILHOS.includes(g)) throw new Error(`gatilho inválido: ${g} (use ${GATILHOS.join(' · ')})`);
  const out = { dominio: m.dominio, [campo]: nivel };
  if (nivel === 'G5') return out;
  for (const [k, vals] of [['exposicao', EXPOSICOES], ['deteccao', DETECCOES], ['certeza', CERTEZAS]]) {
    if (!vals.includes(m[k])) throw new Error(`falta --${k} <${vals.join('|')}> ou valor inválido (${m[k] ?? 'vazio'}; ${REGRA})`);
    out[k] = m[k];
  }
  out.gatilhos = gatilhos;
  return out;
}

// Só os eixos presentes em `campos` (CLI ou chamada), sem `true` de flag vazia.
function eixosDe(campos) {
  const o = {};
  for (const k of EIXOS) {
    const v = k === 'gatilhos' ? (campos.gatilhos ?? campos.gatilho) : campos[k];
    if (v !== undefined && v !== true) o[k] = v;
  }
  return o;
}

function git(args) {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return ''; }
}

export function pasta() {
  if (process.env.LUMINARIS_LACUNAS_DIR) return process.env.LUMINARIS_LACUNAS_DIR;
  const common = git(['rev-parse', '--git-common-dir']);
  if (!common) throw new Error('fora de um repositório git: defina LUMINARIS_LACUNAS_DIR');
  return join(resolve(common), 'lacunas');
}

const dormir = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Outra cópia do script (v9 e anteriores) grava o registro sem troca atômica: leitura no meio da escrita vê JSON
// cortado. Tenta de novo antes de falhar; arquivo que não existe falha na hora.
function ler(dir, id) {
  for (let i = 0; ; i++) {
    const txt = readFileSync(join(dir, `${id}.json`), 'utf8');
    try { return JSON.parse(txt); } catch (e) { if (i >= 5) throw e; dormir(20); }
  }
}

// Grava o registro por arquivo temporário + rename: quem lê em paralelo vê o registro antigo ou o novo, nunca a metade.
// O temporário não termina em `.json` (o `listar` de qualquer versão o ignora).
function gravar(dir, l) {
  const alvo = join(dir, `${l.id}.json`);
  const tmp = `${alvo}.tmp-${process.pid}-${randomBytes(3).toString('hex')}`;
  writeFileSync(tmp, JSON.stringify(l, null, 2));
  for (let i = 0; ; i++) {
    try { renameSync(tmp, alvo); return; } catch (e) {
      // Windows: rename sobre arquivo que outro processo está lendo dá EPERM/EBUSY/EACCES por instantes
      if (i >= 50 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { rmSync(tmp, { force: true }); throw e; }
      dormir(10);
    }
  }
}

// ── Posse (M1) ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Quem está com a lacuna é um campo próprio, `posse`, separado de `estado` (assim a correção sobre `em-pr` também tem
// dono). A trava é o arquivo `<id>.<n>.posse`, criado com `wx` pelo `tomar`; o campo `posse` do registro é o espelho.
// `<n>` é o número do despacho: retomar posse vencida cria a trava seguinte em vez de apagar a velha (apagar e recriar
// deixaria dois ganharem), e versão antiga do script não enxerga o arquivo (o `listar` só lê `.json`).
export function validarPosse(p) {
  const erro = (m) => { throw new Error(`posse inválida: ${m}`); };
  if (!p || typeof p !== 'object') erro('não é objeto');
  if (!FERRAMENTAS.includes(p.ferramenta)) erro(`ferramenta ${p.ferramenta} (use ${FERRAMENTAS.join(' · ')})`);
  for (const k of ['rotina', 'sessao']) if (typeof p[k] !== 'string' || !p[k].trim()) erro(`${k} vazio`);
  if (/[:/\s]/.test(p.rotina)) erro(`rotina "${p.rotina}" (sem espaço, ":" nem "/")`);
  for (const k of ['desde', 'ate']) if (typeof p[k] !== 'string' || Number.isNaN(Date.parse(p[k]))) erro(`${k} não é data ISO`);
  if (!(Date.parse(p.ate) > Date.parse(p.desde))) erro('ate não é depois de desde');
  if (!MODOS_POSSE.includes(p.modo)) erro(`modo ${p.modo} (use ${MODOS_POSSE.join(' · ')})`);
  return { ferramenta: p.ferramenta, rotina: p.rotina, sessao: p.sessao, desde: p.desde, ate: p.ate, modo: p.modo };
}

export const quemDaPosse = (p) => `${p.ferramenta}/${p.rotina}: ${p.sessao}`;
// A marca que vai ao `destino` e ao `historico`, no formato da ponte (OPS-007 item 8 de 02/12): versão antiga do
// script e a contagem derivada leem a mesma coisa.
export const marcaDaPosse = (p) => `${p.ferramenta}/${p.rotina}: ${p.modo === 'correcao' ? 'correção ' : ''}${p.sessao} · desde ${p.desde}`;
const RE_MARCA = /^(desktop|t3)\/([^:/\s]+): (correção )?(.*?) · desde (\S+)$/;

// Travas na pasta: id → [{ n, arquivo }] em ordem crescente de n.
function travas(dir) {
  const m = new Map();
  let nomes = [];
  try { nomes = readdirSync(dir); } catch { return m; }
  for (const nome of nomes) {
    const x = /^(.+)\.(\d+)\.posse$/.exec(nome);
    if (x) m.set(x[1], [...(m.get(x[1]) ?? []), { n: Number(x[2]), arquivo: join(dir, nome) }]);
  }
  for (const v of m.values()) v.sort((a, b) => a.n - b.n);
  return m;
}

// O conteúdo de uma trava. Recém-criada pode estar vazia (o `wx` cria e depois escreve): espera um pouco.
function lerTrava(arquivo) {
  for (let i = 0; i < 6; i++) {
    let txt;
    try { txt = readFileSync(arquivo, 'utf8'); } catch { return null; }
    try { return validarPosse(JSON.parse(txt)); } catch { dormir(20); }
  }
  return null;
}

// A posse da lacuna agora, ou null. Fontes, nesta ordem:
//   1. a trava de maior número, se o registro a confirma (`posse.desde` igual e estado do modo) ou se acabou de ser
//      criada (carência: o `tomar` ainda não gravou o registro);
//   2. sem trava válida, a marca legada: `em-sessao` posta por `set` de cópia antiga vale como posse implícita desde a
//      última transição, e a marca de correção da ponte em `em-pr` vale desde a data que ela traz.
// Devolve { ...Posse, viva, n?, implicita? }: `viva` = `ate` no futuro. Trava que o registro não confirma depois da
// carência é órfã (sessão que morreu no meio do `tomar`, ou cópia antiga que moveu a lacuna) e não é posse.
export function posseDe(l, dir, agora = new Date(), mapa = travas(dir)) {
  const t = (mapa.get(l.id) ?? []).at(-1);
  if (t) {
    const p = lerTrava(t.arquivo);
    let idade = p ? agora - new Date(p.desde) : Infinity;
    if (!p) { try { idade = Date.now() - statSync(t.arquivo).mtimeMs; } catch { /* sumiu: não é posse */ } }
    // o registro já traz esta trava: o `tomar` terminou, e a carência não se aplica (se o estado saiu do modo, é órfã)
    const jaGravada = !!p && l.posse?.desde === p.desde;
    // em módulo: o `agora` de quem lê é fixado no começo do `tomar`, e o vizinho que começou 1 ms depois pode ter criado
    // a trava antes; `desde` à frente do meu relógio também é tomada em andamento, não sobra (L-20261203-061619-e661)
    const emTomada = !jaGravada && Math.abs(idade) < CARENCIA_TOMADA_MS;
    // …e nenhuma cópia antiga despachou a lacuna de novo depois dela (`set --estado em-sessao` da v9 não mexe em trava)
    const confirmada = jaGravada && l.estado === ESTADO_DO_MODO[p.modo] && !((l.historico ?? []).filter(ehDespacho).at(-1)?.em > p.desde);
    if (p && (confirmada || emTomada)) return { ...p, n: t.n, viva: new Date(p.ate) > agora };
    // ilegível e recente: alguém está no meio do `tomar`
    if (!p && emTomada) {
      return { ferramenta: '?', rotina: '?', sessao: '(tomada em andamento)', desde: agora.toISOString(),
        ate: new Date(+agora + CARENCIA_TOMADA_MS).toISOString(), modo: 'sessao', n: t.n, viva: true };
    }
  }
  const implicita = (desdeIso, quem, modo) => {
    const ate = new Date(+new Date(desdeIso) + PRAZO_POSSE_H * 3_600_000);
    return { ...quem, desde: desdeIso, ate: ate.toISOString(), modo, implicita: true, viva: ate > agora };
  };
  const marca = RE_MARCA.exec(String(l.destino ?? ''));
  const quem = marca
    ? { ferramenta: marca[1], rotina: marca[2], sessao: marca[4] }
    : { ferramenta: '?', rotina: '?', sessao: String(l.destino ?? '').trim() || '(sem destino)' };
  if (l.estado === 'em-sessao') return implicita(desde(l).toISOString(), quem, 'sessao');
  if (l.estado === 'em-pr' && marca?.[3] && !Number.isNaN(Date.parse(marca[5]))) return implicita(new Date(marca[5]).toISOString(), quem, 'correcao');
  return null;
}

// ── Tomada atômica (M2) ────────────────────────────────────────────────────────────────────────────────────────────
// Recusa com código de saída próprio (BRIEF §4): 3 = posse viva de outro · 4 = teto de tentativas.
export class Recusa extends Error {
  constructor(codigo, mensagem) { super(mensagem); this.codigo = codigo; }
}

const RE_CORRECAO = /^(desktop|t3)\/[^:/\s]+: correção /;
// A marca de correção só existe sobre `em-pr`: em `em-sessao`, "correção …" é o nome livre que a sessão deu a si mesma.
const ehCorrecao = (h) => h.estado === 'em-pr' && RE_CORRECAO.test(String(h.destino ?? ''));
// Entrada do histórico que é um despacho a sessão: transição para `em-sessao`, ou marca de correção sobre `em-pr`
// (D-2026-12-02 §1.4). Devolução, `soltar` e regravação de destino não são: o destino delas não começa pela marca.
const ehDespacho = (h) => (h.estado === 'em-sessao' && !h.semTransicao) || ehCorrecao(h);
// O contador (M4) é o campo `despachos`, que só o `tomar` incrementa. Registro antigo não traz o campo, e cópia antiga
// do script despacha sem mexer nele: por isso vale o maior entre o campo e o que o histórico mostra.
export const despachosDe = (l) => Math.max(Number.isInteger(l.despachos) && l.despachos > 0 ? l.despachos : 0,
  (l.historico ?? []).filter(ehDespacho).length);
const DESTINO_TETO = `teto de tentativas (${TETO_DESPACHOS}):`;
// Correção sobre PR que já existe conta no teto de 3 do PR (rotina "Correção de PR"), não no teto da lacuna (dono, 04/12,
// pergunta 7 da D-2026-12-03). O teto da lacuna conta só os despachos a sessão: o total menos as marcas de correção.
const correcoesAte = (l, fim) => (l.historico ?? []).slice(0, fim).filter(ehCorrecao).length;
export const sessoesDe = (l) => Math.max(0, despachosDe(l) - correcoesAte(l, Infinity));
// `tetoBase` é gravado em despachos (total). Em sessões, desconta as correções feitas até a ida ao dono pelo teto.
const baseSessoes = (l) => {
  if (!l.tetoBase) return 0;
  const i = (l.historico ?? []).findLastIndex((h) => h.estado === 'com-dono' && String(h.destino ?? '').startsWith(DESTINO_TETO));
  return Math.max(0, l.tetoBase - correcoesAte(l, i < 0 ? Infinity : i));
};
const recusaTeto = (id) => new Recusa(4, `RECUSADO teto de tentativas (${TETO_DESPACHOS}): ${id} → com-dono`);

function apagarTravas(dir, id, { abaixoDe = Infinity } = {}) {
  for (const t of travas(dir).get(id) ?? []) if (t.n < abaixoDe) rmSync(t.arquivo, { force: true });
}

const mesmoDono = (a, b) => a.ferramenta === b.ferramenta && a.rotina === b.rotina && a.sessao === b.sessao && a.modo === b.modo;

// Tira a posse da lacuna. Modo sessão: volta a `aberta` (a sessão não vai entregar). Modo correção: a lacuna segue
// `em-pr` e só a marca sai. Não mexe na contagem de despachos: a tentativa já foi contada no `tomar`.
function devolver(l, p, rotulo, sufixo, dir, agora) {
  const quem = `${quemDaPosse(p)} desde ${p.desde}`;
  const pr = l.pr ? { pr: l.pr } : {};
  if (p.modo === 'sessao') {
    l.estado = 'aberta'; l.destino = `${rotulo}: ${quem}${sufixo}`;
    l.historico.push({ em: agora.toISOString(), estado: 'aberta', destino: l.destino, ...pr });
  } else {
    l.destino = `${rotulo} (correção): ${quem}${sufixo}`;
    l.historico.push({ em: agora.toISOString(), estado: l.estado, destino: l.destino, ...pr, semTransicao: true });
  }
  delete l.posse;
  gravar(dir, l);
  apagarTravas(dir, l.id);
  return l;
}

// Toma a lacuna para uma sessão. A corrida se decide na criação da trava `<id>.<n>.posse` com `wx` (como a vaga do
// scripts/heavy-slot.cjs): dois `tomar` ao mesmo tempo calculam o mesmo <n>, e só um cria o arquivo.
// <n> = (maior entre os despachos já contados e o número da última trava) + 1: nunca volta atrás, então quem chega com
// a leitura velha cria um número que não é mais o esperado, percebe ao reler e desiste.
//   modo sessão (padrão): `aberta` → `em-sessao`; `em-sessao` com posse vencida é retomada (passa por `aberta` no
//   histórico, para a retomada contar como despacho);
//   --correcao: a lacuna fica `em-pr` (correção sobre PR que já existe) e ganha dono.
// Mesma sessão tomando de novo a posse viva que já é dela: devolve a posse, sem contar outro despacho.
export function tomar(id, { ferramenta, rotina, sessao, correcao = false } = {}, dir = pasta(), agora = new Date()) {
  const modo = correcao ? 'correcao' : 'sessao';
  const minha = validarPosse({ ferramenta, rotina, sessao: typeof sessao === 'string' ? sessao.trim() : sessao,
    desde: agora.toISOString(), ate: new Date(+agora + PRAZO_POSSE_H * 3_600_000).toISOString(), modo });
  for (let volta = 0; volta < 25; volta++) {
    const l = ler(dir, id);
    const mapa = travas(dir);
    const atual = posseDe(l, dir, agora, mapa);
    if (atual?.viva) {
      if (!atual.implicita && mesmoDono(atual, minha) && l.posse?.desde === atual.desde) return { l, posse: validarPosse(atual), repetida: true };
      throw new Recusa(3, `RECUSADO posse viva: ${quemDaPosse(atual)} desde ${atual.desde}`);
    }
    // já foi ao dono pelo teto: o pedido repetido sai com o mesmo código, sem gravar de novo
    if (l.estado === 'com-dono' && String(l.destino ?? '').startsWith(DESTINO_TETO)) throw recusaTeto(id);
    const aceitos = modo === 'sessao' ? ['aberta', 'em-sessao'] : ['em-pr'];
    if (!aceitos.includes(l.estado)) {
      throw new Error(`tomar ${id}: a lacuna está ${l.estado}; ${modo === 'sessao'
        ? 'sessão nova só sobre aberta (ou em-sessao com posse vencida); correção sobre PR que já existe usa --correcao'
        : '--correcao só sobre em-pr'}`);
    }
    // Teto (D-2026-12-02 §1.1): a lacuna recebe 3 despachos a sessão; o 4º pedido não abre sessão e manda a lacuna ao
    // dono. `tetoBase` guarda quantos despachos havia quando ela foi ao dono: se ele a devolver à fila, a conta de 3
    // recomeça dali. A correção (--correcao) não passa por aqui: o teto dela é o do PR (pergunta 7 da D-2026-12-03).
    const feitos = despachosDe(l);
    const sessoes = sessoesDe(l);
    if (modo === 'sessao' && sessoes - baseSessoes(l) >= TETO_DESPACHOS) {
      l.estado = 'com-dono';
      l.destino = `${DESTINO_TETO} ${sessoes - baseSessoes(l)} despachos a sessão sem fechar a lacuna; replanejar com o planejador`;
      l.historico.push({ em: agora.toISOString(), estado: 'com-dono', destino: l.destino, ...(l.pr ? { pr: l.pr } : {}) });
      l.despachos = feitos; l.tetoBase = feitos;
      delete l.posse;
      gravar(dir, l);
      apagarTravas(dir, id);
      throw recusaTeto(id);
    }
    const n = Math.max(feitos, ...(mapa.get(id) ?? []).map((t) => t.n)) + 1;
    const arquivo = join(dir, `${id}.${n}.posse`);
    try { writeFileSync(arquivo, JSON.stringify(minha), { flag: 'wx' }); } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      dormir(15);   // outro `tomar` criou a mesma trava: relê e, se ela está viva, sai com 3
      continue;
    }
    // A trava é minha. Confere que a leitura em que me baseei ainda vale (outro `tomar` pode ter tomado e soltado, ou
    // outro comando pode ter movido a lacuna, entre a minha leitura e a criação da trava).
    const l2 = ler(dir, id);
    const outras = (travas(dir).get(id) ?? []).filter((t) => t.n !== n).map((t) => t.n);
    if (Math.max(despachosDe(l2), ...outras) + 1 !== n || l2.estado !== l.estado || l2.historico.length !== l.historico.length) {
      rmSync(arquivo, { force: true });
      continue;
    }
    const em = agora.toISOString();
    const pr = l2.pr ? { pr: l2.pr } : {};
    l2.despachos = despachosDe(l2) + 1;
    if (l2.estado === 'em-sessao') {
      const velha = atual ? `${quemDaPosse(atual)} desde ${atual.desde}` : 'sem dono';
      l2.historico.push({ em, estado: 'aberta', destino: `posse vencida: ${velha} (retomada no tomar)`, ...pr });
    }
    l2.estado = ESTADO_DO_MODO[modo]; l2.destino = marcaDaPosse(minha); l2.posse = minha;
    l2.historico.push({ em, estado: l2.estado, destino: l2.destino, ...pr, ...(modo === 'correcao' ? { semTransicao: true } : {}) });
    gravar(dir, l2);
    apagarTravas(dir, id, { abaixoDe: n });
    return { l: l2, posse: minha };
  }
  throw new Error(`tomar ${id}: a caixa não parou de mudar em 25 tentativas; rode de novo`);
}

// Libera a posse (a sessão não abriu, ou terminou sem PR). Sem posse, não faz nada. Trava de `tomar` em andamento de
// outro processo não é tocada.
export function soltar(id, dir = pasta(), agora = new Date()) {
  const l = ler(dir, id);
  const p = posseDe(l, dir, agora);
  if (p && l.estado === ESTADO_DO_MODO[p.modo] && (p.implicita || l.posse?.desde === p.desde)) {
    return { l: devolver(l, p, 'posse solta', '', dir, agora), solta: p };
  }
  if (!p) {
    if (l.posse) { delete l.posse; gravar(dir, l); }
    apagarTravas(dir, id);   // resto de trava órfã
  }
  return { l, solta: null };
}

export function listar(dir = pasta(), { abertas = false } = {}) {
  let nomes = [];
  try { nomes = readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { return []; }
  const todas = nomes.map((n) => ler(dir, n.slice(0, -5))).sort((a, b) => a.criada.localeCompare(b.criada));
  return abertas ? todas.filter((l) => !FINAIS.includes(l.estado)) : todas;
}

export function validarLocal(local, raiz = git(['rev-parse', '--show-toplevel'])) {
  const t = String(local).trim();
  if (/^\.\.([\\/]|$)/.test(t)) {
    throw new Error(`--local fora do repositório: ${t} (use caminho relativo à raiz; achado em outra checkout vai na caixa dela)`);
  }
  if (raiz && /^([a-zA-Z]:[\\/]|\/)/.test(t)) {
    const norm = (x) => x.replace(/\\/g, '/').toLowerCase();
    if (!norm(t).startsWith(norm(raiz).replace(/\/$/, '') + '/')) {
      throw new Error(`--local fora do repositório: ${t} (raiz: ${raiz})`);
    }
  }
}

// O arquivo de `local`, sem linha, função ou comentário: "a/b.ts:10" → "a/b.ts"; "x.html (aba 4)" → "x.html".
export function arquivoDe(local) {
  return String(local).trim().replace(/\\/g, '/').replace(/\s+\(.*$/, '').replace(/^([a-zA-Z]:)?([^:]*):.*$/, '$1$2');
}

// Nada aqui bloqueia o registro (a fraqueza da regra é a lacuna que não entra): só avisa e anota.
function avisosDoAdd(campos, dir, raiz) {
  const avisos = [];
  let arq = arquivoDe(campos.local);
  // absoluto dentro da raiz (validarLocal já recusou o de fora): compara como relativo
  const r = raiz ? raiz.replace(/\\/g, '/').replace(/\/$/, '') + '/' : '';
  if (r && arq.toLowerCase().startsWith(r.toLowerCase())) arq = arq.slice(r.length);
  if (raiz && !existsSync(join(raiz, arq))) {
    avisos.push(`o arquivo ${arq} não existe nesta checkout (trabalho não commitado?): quem pegar a lacuna precisa da branch de origem`);
  }
  const vizinhas = listar(dir, { abertas: true }).filter((l) => arquivoDe(l.local) === arq);
  if (vizinhas.length) {
    avisos.push(`já há ${vizinhas.length} lacuna(s) não final(is) em ${arq}: ${vizinhas.map((l) => l.id).join(', ')} — a mesma sessão deve pegá-las`);
  }
  if (['defeito', 'debito'].includes(campos.classe) && !String(campos.comoProvar ?? '').trim()) {
    avisos.push('sem --como-provar: a sessão de correção vai ter de achar o teste ou comando que falha');
  }
  return { avisos, rastreado: raiz ? existsSync(join(raiz, arq)) : null };
}

export function adicionar(campos, dir = pasta(), agora = new Date()) {
  const faltam = ['local', 'classe', 'oQue', 'evidencia'].filter((k) => !campos[k] || !String(campos[k]).trim());
  if (faltam.length) throw new Error(`faltam campos: ${faltam.join(', ')} (lacuna sem evidência não entra)`);
  if (!CLASSES.includes(campos.classe)) throw new Error(`classe inválida: ${campos.classe} (use ${CLASSES.join(' · ')})`);
  const matriz = validarMatriz(eixosDe(campos), campos.classe);
  const raiz = campos.raiz ?? git(['rev-parse', '--show-toplevel']);
  validarLocal(campos.local, raiz);
  mkdirSync(dir, { recursive: true });
  const dup = listar(dir, { abertas: true }).find((l) => l.local === campos.local && l.classe === campos.classe);
  if (dup) return { ...dup, duplicada: true, avisos: [] };
  const { avisos, rastreado } = avisosDoAdd(campos, dir, raiz);
  let geracao = 1;
  if (campos.pai) {
    try { geracao = (ler(dir, campos.pai).geracao ?? 1) + 1; } catch { throw new Error(`pai inexistente: ${campos.pai}`); }
    // D-2026-12-01: a filha fora da meta não é mais recusada (era a regra do §8b): é registrada e cai na caixa de expansão.
  }
  const stamp = agora.toISOString().replace(/[-:]/g, '').slice(0, 15).replace('T', '-');
  const id = idLivre(dir, stamp);
  const l = {
    id, criada: agora.toISOString(), estado: 'aberta', geracao,
    local: campos.local, classe: campos.classe, ...matriz, oQue: campos.oQue, evidencia: campos.evidencia,
    comoProvar: campos.comoProvar ?? '', no: campos.no ?? '', pr: campos.pr ?? '', pai: campos.pai ?? '',
    rodada: campos.rodada && campos.rodada !== true ? String(campos.rodada) : '',
    origem: { branch: campos.branch ?? git(['rev-parse', '--abbrev-ref', 'HEAD']), cwd: campos.cwd ?? process.cwd() },
    ...(rastreado === false ? { arquivoForaDaCheckout: true } : {}),
    destino: '', historico: [{ em: agora.toISOString(), estado: 'aberta' }],
  };
  writeFileSync(join(dir, `${id}.json`), JSON.stringify(l, null, 2), { flag: 'wx' });
  return { ...l, avisos };
}

// Id = timestamp (s) + 2 bytes aleatórios. Duas lacunas no mesmo segundo podiam sortear o mesmo sufixo e o `wx` dava
// EEXIST (L-…-42c9: derrubou o CI 'Scripts – node --test' no #1405). Sorteia de novo até achar um nome livre na pasta.
export function idLivre(dir, stamp, sorteio = () => randomBytes(2).toString('hex')) {
  for (let i = 0; i < 64; i++) {
    const id = `L-${stamp}-${sorteio()}`;
    if (!existsSync(join(dir, `${id}.json`))) return id;
  }
  throw new Error(`sem id livre para ${stamp} depois de 64 sorteios`);
}

// Desde quando a lacuna está no estado atual: a última transição do histórico, não a criação. Entrada `semTransicao`
// (só regravou o destino no mesmo estado, L-…-d68b) não zera o relógio.
function desde(l) {
  const h = (l.historico ?? []).filter((x) => !x.semTransicao);
  return new Date(h.at(-1)?.em ?? l.criada);
}

// `dias` sobrescreve o limite de todos os estados; sem ele, vale LIMITES_DIAS.
export function paradas(dir = pasta(), { dias, agora = new Date(), limites = LIMITES_DIAS } = {}) {
  return listar(dir)
    // expansão `aberta` está parada por regra (D-2026-12-01), não por esquecimento; com-dono e em-sessao seguem contando
    .filter((l) => l.estado in limites && contaNaCaixa(l) && !(l.estado === 'aberta' && ehExpansao(l)))
    .map((l) => ({ ...l, idadeDias: Math.floor((agora - desde(l)) / 86_400_000) }))
    .filter((l) => l.idadeDias >= (dias ?? limites[l.estado]));
}

export function porArquivo(dir = pasta()) {
  const g = new Map();
  for (const l of listar(dir, { abertas: true })) {
    const a = arquivoDe(l.local);
    g.set(a, [...(g.get(a) ?? []), l]);
  }
  return [...g.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
}

// Grupos (dono, 21/11: "Planeja como resolver tudo no macro em vez de vários remendos"): lacunas não finais ligadas por
// arquivo em comum ou pela mesma rodada, fechadas transitivamente. Grupo de 2+ vai a uma sessão de planejamento do
// grupo; lacuna sozinha segue a tabela §2 como antes.
// nit e estilo não formam grupo: vão de carona no PR que tocar o arquivo (D-2026-11-25 §3).
export function grupos(dir = pasta()) {
  const ls = listar(dir, { abertas: true }).filter(contaNaCaixa);
  const pai = ls.map((_, i) => i);
  const raiz = (i) => (pai[i] === i ? i : (pai[i] = raiz(pai[i])));
  const une = (a, b) => { pai[raiz(a)] = raiz(b); };
  const primeiro = new Map();
  ls.forEach((l, i) => {
    for (const chave of [`arq:${arquivoDe(l.local)}`, l.rodada ? `rod:${l.rodada}` : '']) {
      if (!chave) continue;
      if (primeiro.has(chave)) une(i, primeiro.get(chave)); else primeiro.set(chave, i);
    }
  });
  const g = new Map();
  ls.forEach((l, i) => g.set(raiz(i), [...(g.get(raiz(i)) ?? []), l]));
  return [...g.values()]
    .filter((m) => m.length > 1)
    .map((m) => ({
      membros: m,
      arquivos: [...new Set(m.map((l) => arquivoDe(l.local)))].sort(),
      rodadas: [...new Set(m.map((l) => l.rodada).filter(Boolean))].sort(),
    }))
    .sort((a, b) => b.membros.length - a.membros.length);
}

// O número do PR: o campo `pr` ou, nas lacunas antigas (antes da v3 o `set --pr` não gravava), o 1º "#n" do destino,
// aceito só se o PR existir no GitHub.
export function prDaLacuna(l, prs) {
  if (l.pr) return String(l.pr);
  for (const m of String(l.destino ?? '').matchAll(/#(\d{2,6})\b/g)) if (prs.has(m[1])) return m[1];
  return '';
}

// prs: Map(número → { state: OPEN|MERGED|CLOSED, mergedAt }); arquivosDoPr(n) → caminhos que o PR toca;
// integrados: Set dos números de PR citados em commits de integração da main (um PR de ramo fechado sem merge cujo
// conteúdo entrou na main pelo PR `integração: …` de cima — L-…-cbc8 e L-…-2969 foram reabertos por engano).
// PR mergeado só resolve a lacuna se tocar o arquivo dela: o #1240 mergeou sem tocar o arquivo da L-…-8a05 e ela teve
// de ser reaberta à mão. Mergeado sem tocar fica como está e sai em `conferir`.
// Também olha a `aberta` que já traz o campo `pr` (L-…-a82c): se o PR mergeou, a lacuna sai em `conferir` (não resolve
// sozinha: o `pr` dela pode ser o PR onde o achado nasceu).
export function sincronizar(dir, { prs, arquivosDoPr, integrados = new Set(), simular = false, agora = new Date() }) {
  const r = { resolvidas: [], reabertas: [], promovidas: [], conferir: [], semPr: [], devolvidas: [] };
  for (const l of listar(dir).filter((x) => x.estado === 'em-pr' || x.estado === 'em-sessao' || (x.estado === 'aberta' && x.pr))) {
    const n = prDaLacuna(l, prs);
    if (!n) { if (l.estado !== 'aberta') r.semPr.push(l.id); continue; }
    const p = prs.get(n);
    if (!p) continue;
    const arq = arquivoDe(l.local);
    const porIntegracao = p.state === 'CLOSED' && integrados.has(n);
    let mud = null;
    if ((p.state === 'MERGED' || porIntegracao) && l.estado === 'aberta') {
      // `pr` numa lacuna `aberta` costuma ser o PR onde o achado apareceu ("resto fora do PR"), não o que o corrige:
      // mergeou, então um humano confere o diff; resolver sozinho fecharia lacuna que o PR citou e não tocou.
      r.conferir.push({ id: l.id, pr: n, arquivo: arq });
    } else if (p.state === 'MERGED' || porIntegracao) {
      if (arquivosDoPr(n).includes(arq)) {
        mud = porIntegracao
          ? { estado: 'resolvida', destino: `PR #${n} integrado na main por commit de integração (sincronizar)` }
          : { estado: 'resolvida', destino: `PR #${n} mergeado em ${String(p.mergedAt ?? '').slice(0, 10)} (sincronizar)` };
        r.resolvidas.push(l.id);
      } else r.conferir.push({ id: l.id, pr: n, arquivo: arq });
    } else if (p.state === 'CLOSED' && l.estado !== 'aberta') {
      mud = { estado: 'aberta', destino: `PR #${n} fechado sem merge (sincronizar): volta à fila` };
      r.reabertas.push(l.id);
    } else if (p.state === 'OPEN' && l.estado === 'em-sessao') {
      mud = { estado: 'em-pr', destino: `PR #${n} aberto (sincronizar)` };
      r.promovidas.push(l.id);
    }
    if (mud && !simular) mudar(l.id, { ...mud, pr: n }, dir, agora);
  }
  // M3 — posse vencida (D-2026-12-02 §2.4): `em-sessao` que não ganhou PR e passou do prazo de 12 h volta a `aberta`;
  // marca de correção vencida sai de cima da `em-pr`, que segue `em-pr`. Lacuna que esta rodada já moveu (ou mandou a
  // `conferir`) fica como está. A tentativa continua contando: quem conta é o `tomar`, e a devolução não mexe nisso.
  const mexidas = new Set([...r.resolvidas, ...r.reabertas, ...r.promovidas, ...r.conferir.map((c) => c.id)]);
  const mapa = travas(dir);
  const vivas = new Map();   // id → número da trava que é a posse viva (ou tomada em andamento) da lacuna
  for (const l of listar(dir)) {
    const p = (l.estado === 'em-sessao' || l.estado === 'em-pr' || mapa.has(l.id)) ? posseDe(l, dir, agora, mapa) : null;
    if (p?.viva && p.n !== undefined) vivas.set(l.id, p.n);
    if (!p || p.viva || mexidas.has(l.id) || (l.estado !== 'em-sessao' && l.estado !== 'em-pr')) continue;
    r.devolvidas.push({ id: l.id, modo: p.modo, quem: quemDaPosse(p), desde: p.desde });
    if (!simular) devolver(l, p, 'posse vencida', ' (sincronizar)', dir, agora);
  }
  // Trava que sobrou sem ser a posse de ninguém (tomar que morreu no meio, cópia antiga que moveu a lacuna): sai depois
  // do prazo. Antes disso fica: pode ser de um `tomar` em andamento.
  if (!simular) {
    for (const [id, ts] of travas(dir)) {
      for (const t of ts) {
        if (vivas.get(id) === t.n) continue;
        let idade = 0;
        try { idade = Date.now() - statSync(t.arquivo).mtimeMs; } catch { continue; }
        if (idade > PRAZO_POSSE_H * 3_600_000) rmSync(t.arquivo, { force: true });
      }
    }
  }
  return r;
}

// Números de PR citados nos títulos de commit que começam por "integração" (squash de um PR de integração).
export function integradosDosTitulos(titulos) {
  const out = new Set();
  for (const t of titulos) {
    if (!/^integra[cç][aã]o\b/i.test(t)) continue;
    for (const m of t.matchAll(/#(\d{2,6})\b/g)) out.add(m[1]);
  }
  return out;
}

// ── Fila do lote (M5, D-2026-12-02 §3) ─────────────────────────────────────────────────────────────────────────────
// A fila do lote são os itens `aprovar-merge` abertos na fila do dono, `<git-common-dir>/turno/dono-AAAA-MM-DD.md`
// (formato da skill fila-do-dono: "## <tipo> · <alvo> · … · aberto por <rotina> em <HH:MM>[ de <DD/MM>]"; item fechado
// vira "## RESOLVIDO <AAAA-MM-DD> · <tipo> · <alvo> …"). Só lê arquivo: não pergunta ao GitHub se o PR já entrou.
// A pasta fica ao lado da caixa; caixa trocada por variável (teste) procura `turno/` dentro dela, para nunca ler a
// fila real. `$LUMINARIS_TURNO_DIR` troca a pasta.
export function pastaTurno(dir = pasta()) {
  if (process.env.LUMINARIS_TURNO_DIR) return process.env.LUMINARIS_TURNO_DIR;
  return basename(resolve(dir)) === 'lacunas' ? join(resolve(dir), '..', 'turno') : join(dir, 'turno');
}

const RE_ARQUIVO_DONO = /^dono-(\d{4})-(\d{2})-(\d{2})\.md$/;
const RE_HORA_ITEM = /aberto por .*? em (\d{1,2}):(\d{2})(?: de (\d{1,2})\/(\d{1,2}))?/;

// Com mais de 5 itens, ou com o mais velho parado há mais de 2 dias, a rotina que despacha só drena.
// Idade do item: a data do arquivo com a hora do cabeçalho ("em 19:13"), ou o dia escrito nele ("em 02:57 de 02/12"),
// em hora local. Mesmo alvo aberto em dois arquivos conta uma vez, pelo mais velho.
export function lote(turnoDir, agora = new Date()) {
  let nomes = [];
  try { nomes = readdirSync(turnoDir).filter((n) => RE_ARQUIVO_DONO.test(n)).sort(); } catch { /* sem pasta: fila vazia */ }
  const abertos = new Map();      // alvo → { alvo, desde, arquivo }
  const resolvidos = new Map();   // alvo → dia (AAAA-MM-DD) do último RESOLVIDO
  for (const nome of nomes) {
    const [, ano, mes, dia] = RE_ARQUIVO_DONO.exec(nome);
    let texto = '';
    try { texto = readFileSync(join(turnoDir, nome), 'utf8'); } catch { continue; }
    for (const cab of texto.split(/\r?\n/).filter((x) => x.startsWith('## '))) {
      const partes = cab.slice(3).split(' · ').map((x) => x.trim());
      const res = /^RESOLVIDO (\d{4}-\d{2}-\d{2})$/.exec(partes[0]);
      if (res && partes[1] === 'aprovar-merge' && partes[2]) {
        if (!(resolvidos.get(partes[2]) > res[1])) resolvidos.set(partes[2], res[1]);
        continue;
      }
      if (partes[0] !== 'aprovar-merge' || !partes[1]) continue;
      const h = RE_HORA_ITEM.exec(cab);
      let desde = new Date(Number(ano), Number(h?.[4] ?? mes) - 1, Number(h?.[3] ?? dia), Number(h?.[1] ?? 0), Number(h?.[2] ?? 0));
      // "de 02/01" num arquivo de 31/12: o item é do ano seguinte
      if (h?.[4] && Number(h[4]) < Number(mes)) desde = new Date(Number(ano) + 1, Number(h[4]) - 1, Number(h[3]), Number(h[1]), Number(h[2]));
      const ja = abertos.get(partes[1]);
      if (!ja || desde < ja.desde) abertos.set(partes[1], { alvo: partes[1], desde, arquivo: nome });
    }
  }
  const diaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // item que um arquivo fechou depois de aberto (RESOLVIDO no mesmo dia ou em dia posterior) sai da fila
  const itens = [...abertos.values()].filter((i) => !(resolvidos.get(i.alvo) >= diaLocal(i.desde))).sort((a, b) => a.desde - b.desde);
  const maisVelho = itens[0]?.desde ?? null;
  const idadeMs = maisVelho ? Math.max(0, agora - maisVelho) : 0;
  return { n: itens.length, limite: LIMITE_LOTE, maisVelho: maisVelho ? maisVelho.toISOString() : null, dias: Math.floor(idadeMs / 86_400_000),
    soDrena: itens.length > LIMITE_LOTE || idadeMs > IDADE_LOTE_D * 86_400_000,
    itens: itens.map((i) => ({ alvo: i.alvo, desde: i.desde.toISOString(), arquivo: i.arquivo })) };
}

// Pulso do despacho: a caixa só anda se uma sessão maestro rodar o passo 3b. O último `em-sessao` gravado é o sinal
// mais barato de que isso aconteceu.
// Dono, 21/11 ("Cartão de dreno"): sem despacho há 1 dia ou mais e com lacuna aberta, a sessão que registra propõe UM
// cartão "Drenar a caixa". A marca evita que cada sessão do dia proponha o seu.
const MARCA_DRENO = '_dreno.marca';
export function marcarDreno(dir = pasta(), agora = new Date()) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, MARCA_DRENO), agora.toISOString());
}

// `rotina` (M4): quantas sessões a rotina abriu hoje (dia local de `agora`), nas duas ferramentas. Conta o que o
// histórico mostra, então sessão aberta por cópia antiga com a marca "<ferramenta>/<rotina>: …" também entra, e a
// devolução por posse vencida não desconta. O teto de 8 (D-2026-12-02 §1.2) é da rotina: aqui só se imprime a conta.
export function pulso(dir = pasta(), agora = new Date(), { rotina, turnoDir = pastaTurno(dir) } = {}) {
  const todas = listar(dir);
  const hoje = agora.toDateString();
  const sessoesHoje = rotina
    ? todas.flatMap((l) => (l.historico ?? []).filter((h) => ehDespacho(h) && new Date(h.em).toDateString() === hoje
      && RE_MARCA.exec(String(h.destino ?? ''))?.[2] === rotina)).length
    : null;
  const conta = {};
  for (const l of todas) conta[l.estado] = (conta[l.estado] ?? 0) + 1;
  const despachos = todas.flatMap((l) => (l.historico ?? []).filter((h) => h.estado === 'em-sessao' && !h.semTransicao).map((h) => h.em));
  const ultimo = despachos.sort().at(-1) ?? null;
  const diasSemDespacho = ultimo ? Math.floor((agora - new Date(ultimo)) / 86_400_000) : null;
  let marca = null;
  try { marca = new Date(readFileSync(join(dir, MARCA_DRENO), 'utf8').trim()); } catch { /* sem marca: nunca proposto */ }
  const marcaRecente = marca && !Number.isNaN(+marca) && agora - marca < 86_400_000;
  // Meta do dreno (dono, 25/11, D-2026-11-25-MATRIZ-DE-LACUNAS §3): P0 + P1 + fiscal P2 não finais, não a caixa
  // inteira. `com-dono` conta (gate humano só zera quando o dono responde), mas só `aberta` de meta pede cartão.
  // Dano (gravidade) e falta (impacto) saem em contagens separadas (R6).
  const naoFinais = todas.filter((l) => !FINAIS.includes(l.estado));
  const metaLs = naoFinais.filter(ehMeta);
  const semMatriz = naoFinais.filter((l) => !nivelDe(l)).length;
  const metaDano = metaLs.filter((l) => nivelDe(l) && campoDoNivel(l.classe) === 'gravidade').length;
  const metaFalta = metaLs.filter((l) => nivelDe(l) && campoDoNivel(l.classe) === 'impacto').length;
  const foraDaConta = naoFinais.filter((l) => !contaNaCaixa(l)).length;
  const atrasadas = naoFinais.filter((l) => atrasada(l, agora)).length;
  const metaAberta = todas.filter((l) => l.estado === 'aberta' && ehMeta(l)).length;
  const precisaDreno = metaAberta > 0 && (diasSemDespacho === null || diasSemDespacho >= 1) && !marcaRecente;
  // Caixa principal = o que o maestro despacha ou o dono responde: tudo menos a expansão (D-2026-12-01). `conta` segue sendo a soma.
  const contaPrincipal = {};
  for (const l of todas.filter((x) => !ehExpansao(x))) contaPrincipal[l.estado] = (contaPrincipal[l.estado] ?? 0) + 1;
  return { conta, contaPrincipal, meta: metaLs.length, metaDano, metaFalta, metaAberta, semMatriz, foraDaConta, atrasadas, backlog: backlog(todas).length,
    expansao: expansao(todas).length, paradas: paradas(dir, { agora }).length, ultimoDespacho: ultimo, diasSemDespacho, precisaDreno, sessoesHoje, lote: lote(turnoDir, agora) };
}

// Passo 0 do maestro, sem julgamento: o que a tabela §2 manda ao dono vai ao dono já no primeiro ciclo.
export function triar(dir = pasta(), { simular = false, agora = new Date() } = {}) {
  const feitas = [];
  for (const l of listar(dir).filter((x) => x.estado === 'aberta')) {
    let destino = '';
    // D-2026-12-01: só lacuna despachável é "repensada" pelo dono; expansão fica na caixa de expansão, sem encher a fila dele
    if (l.geracao > GERACAO_MAX && despachavel(l)) destino = 'geração > 2: repensar a abordagem (a cadeia não está convergindo)';
    else if (l.classe === 'fork') destino = 'fork: pergunta única do dia (AskUserQuestion com contexto)';
    else if (l.classe === 'gate') destino = 'gate humano ou dado externo: "Parado em mim"';
    if (!destino) continue;
    feitas.push({ id: l.id, classe: l.classe, destino });
    if (!simular) mudar(l.id, { estado: 'com-dono', destino }, dir, agora);
  }
  return feitas;
}

// `classe`: fork ou gate respondido pelo dono volta à fila com a classe que a resposta definiu (defeito, feature…).
// `em-sessao` não se marca mais por aqui (M2): quem abre sessão usa `tomar`, que decide a corrida. O `set` só regrava
// o destino de uma posse viva que é de quem chama (`sessao` = a sessão da posse). Sair do estado da posse a encerra.
export function mudar(id, { estado, destino, pr, classe, sessao }, dir = pasta(), agora = new Date()) {
  if (!ESTADOS.includes(estado)) throw new Error(`estado inválido: ${estado} (use ${ESTADOS.join(' · ')})`);
  if (!destino || !String(destino).trim()) throw new Error('--destino é obrigatório (sessão, PR, pergunta ou motivo)');
  if (classe !== undefined && !CLASSES.includes(classe)) throw new Error(`classe inválida: ${classe} (use ${CLASSES.join(' · ')})`);
  const l = ler(dir, id);
  if (estado === 'em-sessao') {
    const p = posseDe(l, dir, agora);
    const propria = p?.viva && !p.implicita && p.modo === 'sessao' && l.posse?.desde === p.desde
      && typeof sessao === 'string' && sessao.trim() === p.sessao;
    if (!propria) {
      throw new Error(`RECUSADO: em-sessao só com posse própria (${p?.viva ? `a posse é de ${quemDaPosse(p)} desde ${p.desde}` : 'a lacuna está sem posse viva'})`
        + ` — rode: node scripts/lacunas.mjs tomar ${id} --ferramenta <desktop|t3> --rotina <rotina> --sessao "<sessão>"`
        + ' (para regravar o destino de uma posse sua: set … --sessao "<a mesma sessão>")');
    }
  }
  if (classe !== undefined) l.classe = classe;
  if (pr !== undefined && pr !== true) {
    const n = String(pr).replace(/^#/, '').trim();
    if (!/^\d+$/.test(n)) throw new Error(`--pr inválido: ${pr} (número do PR)`);
    l.pr = n;
  }
  if (estado === 'em-pr' && !l.pr) throw new Error('em-pr exige --pr <n>: sem o número a lacuna não se liga ao PR');
  // Mesmo estado e mesma classe: só regrava o destino (d68b). A entrada fica no histórico, mas não conta como transição.
  const semTransicao = estado === l.estado && classe === undefined;
  l.estado = estado; l.destino = destino;
  l.historico.push({ em: agora.toISOString(), estado, destino, ...(l.pr ? { pr: l.pr } : {}), ...(classe ? { classe } : {}), ...(semTransicao ? { semTransicao: true } : {}) });
  // A lacuna saiu do estado da posse (abriu PR, voltou à fila, foi ao dono…): a posse acabou. Só apaga trava quando
  // havia posse gravada: trava sem campo pode ser de um `tomar` em andamento, que percebe a mudança ao reler.
  const largou = !!l.posse && estado !== ESTADO_DO_MODO[l.posse.modo];
  if (largou) delete l.posse;
  gravar(dir, l);
  if (largou) apagarTravas(dir, id);
  return l;
}

// Matriz de lacuna já gravada (caixa legada, ou reclassificação): mescla os eixos dados sobre os que a lacuna tem e
// valida o resultado inteiro. Não muda estado nem relógio das paradas, por isso vai a `classificacoes` e não ao
// `historico`; cada entrada guarda o de → para só dos eixos que mudaram. O prazo da prioridade recomeça daqui.
// Valor que não é da matriz (ex.: `gravidade: 'bug'` do rótulo único) é descartado na mescla: conta como sem matriz.
export function classificar(id, campos, dir = pasta(), agora = new Date()) {
  const { motivo } = campos;
  if (!motivo || motivo === true || !String(motivo).trim()) throw new Error('--motivo é obrigatório (por que esta classificação)');
  const l = ler(dir, id);
  const atual = {};
  for (const k of EIXOS) if (l[k] !== undefined) atual[k] = l[k];
  for (const k of ['gravidade', 'impacto']) if (atual[k] !== undefined && !NIVEIS.includes(atual[k])) delete atual[k];
  // Classe trocada por `set --classe` (fork respondido vira defeito…): o nível do outro lado não vale mais.
  delete atual[campoDoNivel(l.classe) === 'gravidade' ? 'impacto' : 'gravidade'];
  const pedido = eixosDe(campos);
  const nova = validarMatriz({ ...atual, ...pedido }, l.classe);
  const mudou = {};
  for (const k of EIXOS) {
    const de = l[k] ?? null; const para = nova[k] ?? null;
    if (JSON.stringify(de) !== JSON.stringify(para)) mudou[k] = { de, para };
    if (para === null) delete l[k]; else l[k] = para;
  }
  if (campos.admitir) {
    if (!ehMeta(l) && !admitida(l)) mudou.admitida = { de: null, para: true };
    l.admitida = { em: agora.toISOString(), motivo: String(motivo) };
  }
  l.classificacoes = [...(l.classificacoes ?? []), { em: agora.toISOString(), mudou, motivo: String(motivo) }];
  gravar(dir, l);
  return l;
}

// §7 Admissão: o maestro despacha só a meta e fork/gate (que vão ao dono). O resto `aberta` de G1–G4 é backlog, fora
// do despacho, ordenado por P; o dono o revê por semana e promove com `classificar --admitir --motivo`. G5 vai de carona.
export const admitida = (l) => !!l.admitida;
export const despachavel = (l) => ehMeta(l) || admitida(l) || CLASSES_DO_DONO.includes(l.classe);
// Caixa de expansão (dono, 01/12, D-2026-12-01-CAIXA-DE-EXPANSAO): visão derivada na leitura, como a prioridade — nenhum
// campo digitado, pasta nova ou arquivo movido. Achado de expansão = lacuna com matriz, de G1–G4, que o maestro não
// despacha (fora da meta, não é fork nem gate, não admitida).
export const ehExpansao = (l) => !!nivelDe(l) && contaNaCaixa(l) && !despachavel(l);
const porPrioridade = (a, b) => (prioridade(a) ?? 'P9').localeCompare(prioridade(b) ?? 'P9') || a.criada.localeCompare(b.criada);
// A caixa de expansão: achados de expansão ainda não finais, ordenados por P.
export function expansao(ls) {
  return ls.filter((l) => !FINAIS.includes(l.estado) && ehExpansao(l)).sort(porPrioridade);
}
// O backlog é a parte `aberta` da expansão (resultado igual ao da v8; o maestro e skills fora do repositório o leem).
export function backlog(ls) {
  return ls.filter((l) => l.estado === 'aberta' && ehExpansao(l)).sort(porPrioridade);
}

export function filtrarPrioridade(ls, p, agora = new Date()) {
  if (!p || p === true) return ls;
  if (p === 'sem') return ls.filter((l) => !nivelDe(l));
  if (p === 'meta') return ls.filter(ehMeta);
  if (p === 'atrasada') return ls.filter((l) => atrasada(l, agora));
  if (!['P0', 'P1', 'P2', 'P3'].includes(p)) throw new Error(`--prioridade inválida: ${p} (use P0 · P1 · P2 · P3 · meta · sem · atrasada)`);
  return ls.filter((l) => prioridade(l) === p);
}

export function rotuloMatriz(l) {
  const g = nivelDe(l);
  if (!g) return 'sem matriz';
  if (g === 'G5') return `G5 · ${l.dominio}`;
  const gat = (l.gatilhos ?? []).length ? ` · gatilho ${l.gatilhos.join('+')}` : '';
  return `${prioridade(l)} (${g}·${l.exposicao}·${l.deteccao}·${l.certeza}·${l.dominio}${gat})`;
}

export function pastaGlobal() {
  return process.env.LACUNAS_TOOLS_DIR || join(homedir(), '.claude', 'tools', 'lacunas');
}

// 0 = não há cópia (ou não é este script).
function versaoDe(arquivo) {
  try { return Number(/^export const VERSAO = (\d+);/m.exec(readFileSync(arquivo, 'utf8'))?.[1] ?? 0); } catch { return 0; }
}

function mesmoArquivo(a, b) {
  try { return realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase(); } catch { return false; }
}

export function instalar(dir = pastaGlobal()) {
  const alvo = join(dir, 'lacunas.mjs');
  if (mesmoArquivo(alvo, EU)) return alvo;
  const la = versaoDe(alvo);
  if (la > VERSAO) throw new Error(`a cópia global é mais nova (v${la}) que este script (v${VERSAO}): instale de uma worktree atualizada`);
  mkdirSync(dir, { recursive: true });
  copyFileSync(EU, alvo);
  return alvo;
}

function avisoCopiaGlobal() {
  const alvo = join(pastaGlobal(), 'lacunas.mjs');
  const la = versaoDe(alvo);
  if (la && la < VERSAO && !mesmoArquivo(alvo, EU)) {
    console.error(`aviso: a cópia global (${alvo}) está na v${la} e este script na v${VERSAO} — rode: node scripts/lacunas.mjs instalar`);
  }
}

// M7 (BRIEF LINHA-CUSTO-TRAVA-LOTE §3): cópia velha não toma nem muda estado. A cópia global só anda para a frente
// (`instalar` não rebaixa), então script atrás dela é script de worktree desatualizada: a regra de posse que ele aplica
// pode já ter mudado, e a trava só vale se todo mundo que a disputa segue a mesma regra. Ler e registrar (`add`, `list`,
// `show`, `pulso`, `soltar`) segue liberado. O sentido inverso (cópia global atrás) continua só aviso: quem está atrás
// ali é a cópia, e recusar aqui pararia justamente o script que respeita a trava.
function recusarCopiaVelha(cmd) {
  const alvo = join(pastaGlobal(), 'lacunas.mjs');
  const la = versaoDe(alvo);
  if (la > VERSAO && !mesmoArquivo(alvo, EU)) {
    throw new Recusa(1, `RECUSADO cópia velha: este script está na v${VERSAO} e a cópia global (${alvo}) na v${la} — \`${cmd}\` só roda na versão mais nova: atualize a worktree ou use node "${alvo}" ${cmd} …`);
  }
}

function flags(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    const k = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; }
  }
  return o;
}

// O que `show` e `list --json` imprimem: o registro mais o contador de despachos já calculado (registro antigo não o traz).
const visao = (l) => ({ ...l, despachos: despachosDe(l) });

function linha(l) {
  const alerta = (l.geracao > GERACAO_MAX && despachavel(l) ? ' ⚠ geração > 2: ao dono' : '') + (l.rodada ? ` · rodada ${l.rodada}` : '');
  const atraso = atrasada(l) ? ' · ⏰ prazo vencido' : '';
  return `${l.id} · ${l.estado} · ${l.classe} ${rotuloMatriz(l)} · ${l.local} · ger ${l.geracao}${alerta}${atraso}\n    ${l.oQue}` +
    (l.destino ? `\n    → ${l.destino}` : '');
}

function main() {
  const [cmd, ...resto] = process.argv.slice(2);
  const f = flags(resto);
  if (cmd === 'add') {
    const l = adicionar({ local: f.local, classe: f.classe, oQue: f.oQue, evidencia: f.evidencia,
      comoProvar: f.comoProvar, no: f.no, pr: f.pr, pai: f.pai, rodada: f.rodada, ...eixosDe(f) });
    console.log(l.duplicada ? `já estava na caixa: ${l.id}` : `na caixa: ${l.id}` + (ehExpansao(l) ? ' · foi para a caixa de expansão (fora da meta: o maestro não despacha; o dono admite com classificar --admitir)' : ''));
    for (const a of l.avisos ?? []) console.error(`aviso: ${a}`);
  } else if (cmd === 'list') {
    if (f.paradas) {
      const ps = paradas(pasta(), { dias: f.paradas === true ? undefined : Number(f.paradas) });
      console.log(ps.length ? ps.map((l) => `${linha(l)}\n    ⏱ ${l.estado} há ${l.idadeDias} dia(s)`).join('\n') : '(nenhuma parada)');
      avisoCopiaGlobal();
      return;
    }
    if (f.grupos) {
      const gs = grupos(pasta());
      console.log(gs.length ? gs.map((g) => `grupo de ${g.membros.length} · ${g.arquivos.join(', ')}` +
        (g.rodadas.length ? ` · rodada ${g.rodadas.join(', ')}` : '') +
        `\n    ${g.membros.map((l) => `${l.id} ${l.estado} ${l.classe}`).join('\n    ')}`).join('\n') : '(nenhum grupo: só lacunas isoladas)');
      avisoCopiaGlobal();
      return;
    }
    if (f.porArquivo) {
      const g = porArquivo(pasta());
      console.log(g.length ? g.map(([a, ls]) => `${ls.length} · ${a}\n    ${ls.map((l) => `${l.id.slice(-4)} ${l.estado} ${l.classe}`).join(' · ')}`).join('\n') : '(caixa vazia)');
      avisoCopiaGlobal();
      return;
    }
    if (f.expansao) {
      const e = expansao(listar(pasta()));
      console.log(e.length ? e.map(linha).join('\n') : '(caixa de expansão vazia)');
      avisoCopiaGlobal();
      return;
    }
    if (f.backlog) {
      const b = backlog(listar(pasta()));
      console.log(b.length ? b.map(linha).join('\n') : '(backlog vazio)');
      avisoCopiaGlobal();
      return;
    }
    if (f.gravidade !== undefined && f.prioridade === undefined) {
      throw new Error('list --gravidade saiu na v7: use --prioridade <P0|P1|P2|P3|meta|sem|atrasada> (D-2026-11-25-MATRIZ-DE-LACUNAS)');
    }
    const ls = filtrarPrioridade(listar(pasta(), { abertas: !!f.abertas }), f.prioridade);
    if (f.json) console.log(JSON.stringify(ls.map(visao), null, 2));
    else console.log(ls.length ? ls.map(linha).join('\n') : '(caixa vazia)');
  } else if (cmd === 'show') {
    console.log(JSON.stringify(visao(ler(pasta(), f._[0])), null, 2));
  } else if (cmd === 'set') {
    recusarCopiaVelha(cmd);
    console.log(linha(mudar(f._[0], { estado: f.estado, destino: f.destino, pr: f.pr, classe: f.classe, sessao: f.sessao })));
  } else if (cmd === 'tomar' || cmd === 'soltar') {
    if (!f._[0]) {
      console.error(`uso: node scripts/lacunas.mjs ${cmd} <id>${cmd === 'tomar' ? ' --ferramenta <desktop|t3> --rotina <rotina> --sessao "<sessão>" [--correcao]' : ''}`);
      process.exit(2);
    }
    if (cmd === 'tomar') {
      recusarCopiaVelha(cmd);
      const { posse } = tomar(f._[0], { ferramenta: f.ferramenta, rotina: f.rotina, sessao: f.sessao, correcao: !!f.correcao });
      console.log(`posse: ${f._[0]} · ${quemDaPosse(posse)} até ${posse.ate}`);
    } else {
      const { solta } = soltar(f._[0]);
      console.log(solta ? `solta: ${f._[0]} · ${quemDaPosse(solta)} desde ${solta.desde}` : `sem posse: ${f._[0]}`);
    }
  } else if (cmd === 'classificar') {
    console.log(linha(classificar(f._[0], { ...eixosDe(f), motivo: f.motivo, admitir: !!f.admitir })));
  } else if (cmd === 'triar') {
    const fs = triar(pasta(), { simular: !!f.simular });
    console.log(fs.length ? fs.map((x) => `${x.id} · ${x.classe} → com-dono · ${x.destino}`).join('\n') + (f.simular ? '\n(simulação: nada gravado)' : '') : '(nada a triar)');
  } else if (cmd === 'sincronizar') {
    const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const lista = JSON.parse(gh(['pr', 'list', '--state', 'all', '--limit', '1000', '--json', 'number,state,mergedAt']));
    const prs = new Map(lista.map((p) => [String(p.number), p]));
    const cache = new Map();
    const arquivosDoPr = (n) => {
      if (!cache.has(n)) cache.set(n, gh(['pr', 'diff', n, '--name-only']).split(/\r?\n/).filter(Boolean));
      return cache.get(n);
    };
    // Commits de integração da main citam os PRs de ramo no título ("integração: Onda 4 (#1345, #1349) (#1378)").
    let integrados = new Set();
    try {
      const subj = execFileSync('git', ['log', 'origin/main', '--since=60.days', '--format=%s'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      integrados = integradosDosTitulos(subj.split(/\r?\n/));
    } catch { /* sem origin/main: só o estado do GitHub decide */ }
    const r = sincronizar(pasta(), { prs, arquivosDoPr, integrados, simular: !!f.simular });
    console.log(`resolvidas ${r.resolvidas.length} · reabertas ${r.reabertas.length} · em-sessao→em-pr ${r.promovidas.length}` +
      ` · sem número de PR ${r.semPr.length} · posse vencida ${r.devolvidas.length}${f.simular ? ' (simulação: nada gravado)' : ''}`);
    for (const d of r.devolvidas) {
      console.log(`posse vencida: ${d.id} · ${d.quem} desde ${d.desde} → ${d.modo === 'sessao' ? 'aberta' : 'em-pr sem a marca de correção'}`);
    }
    for (const c of r.conferir) console.log(`conferir: ${c.id} · PR #${c.pr} mergeado sem tocar ${c.arquivo}`);
    for (const id of r.semPr) console.log(`sem PR: ${id}`);
  } else if (cmd === 'pulso') {
    if (f.marcarDreno) marcarDreno(pasta());
    if (f.rotina === true) throw new Error('pulso --rotina pede o nome da rotina (ex.: --rotina linha)');
    const p = pulso(pasta(), new Date(), { rotina: f.rotina });
    const c = Object.entries(p.contaPrincipal).map(([k, v]) => `${k} ${v}`).join(' · ');
    const d = p.diasSemDespacho === null ? 'nenhum despacho a em-sessao registrado' : `último despacho a em-sessao há ${p.diasSemDespacho} dia(s)`;
    console.log(`caixa principal: ${c} · meta ${p.meta} (dano ${p.metaDano} · falta ${p.metaFalta} · sem matriz ${p.semMatriz}) · atrasadas ${p.atrasadas}` +
      ` · backlog ${p.backlog} · G5 ${p.foraDaConta} · paradas ${p.paradas} · ${d}` +
      ` · caixa de expansão (à parte): expansão ${p.expansao}`);
    console.log(`LOTE ${p.lote.n}/${p.lote.limite} · mais velho ${p.lote.dias} d · ${p.lote.soDrena ? 'SO-DRENA' : 'ABERTO'}`);
    if (p.sessoesHoje !== null) console.log(`SESSOES HOJE ${p.sessoesHoje}/${TETO_SESSOES_DIA}`);
    if (p.precisaDreno) {
      console.log(`DRENO: proponha UM cartão "Drenar a caixa de lacunas (${p.metaAberta} de meta P0/P1/fiscal P2 abertas)" e rode \`pulso --marcar-dreno\``);
    }
  } else if (cmd === 'instalar') {
    console.log(`cópia global na v${VERSAO}: ${instalar()}`);
  } else {
    console.error('uso: node scripts/lacunas.mjs add|list|show|set|tomar|soltar|classificar|triar|sincronizar|pulso|instalar — ver o cabeçalho do arquivo');
    process.exit(2);
  }
  avisoCopiaGlobal();
}

// fileURLToPath + realpath: caminho com espaço, acento ou junction não pode fazer o script sair calado sem rodar.
const direto = process.argv[1] && mesmoArquivo(process.argv[1], EU);
if (direto) {
  // Recusa do `tomar` sai com o código do BRIEF §4 (3 = posse viva · 4 = teto de tentativas); o resto, com 1.
  try { main(); } catch (e) { console.error(e.message); process.exit(e instanceof Recusa ? e.codigo : 1); }
}

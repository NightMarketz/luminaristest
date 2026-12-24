#!/usr/bin/env node
// Executor único do merge — sem IA, 0 token. Regra: docs/plano/decisoes/D-2026-12-11-FILA-E-FICHA-DE-PR.md.
// Desenho de origem: docs/adr/PRE-ADR-LISTENER-MERGE-VERDE.md.
//
//   node scripts/merge-listener.mjs [--ledger <arquivo.jsonl>]
//
// Para cada PR aberto, aplica as travas na ordem abaixo; a primeira que falha encerra e é registrada. Entra o PR com ficha
// completa que é verde, ou vermelho `lote: não` com o status `revisao` = success no commit de cabeça. `lote: sim` é do dono e
// nunca entra por aqui, nem com PASS.
// Base main: é ENFILEIRADO na merge queue (`gh pr merge --squash --match-head-commit <sha>`); quem serializa, retesta e faz
// o squash é a queue. Base integration/*: não há queue nem check obrigatório, então o script confere os checks e exige a
// branch em dia com a base, um merge por base a cada execução.
// PR em conflito, ou que a queue devolveu por falha, ganha a etiqueta `conflito` (quem conserta é a "Correção de PR"). O
// script nunca resolve conflito, nunca devolve à fila um commit que já saiu dela e nunca executa código do PR.
//
// Ligado só com `MERGE_LISTENER_ON=true`. Mesmo ligado, `MERGE_LISTENER_DRY_RUN` vale `true` a menos que seja `false`:
// em dry-run decide e registra, sem rotular nem mergear (F-LMV-6). Sem as duas variáveis o script sai sem fazer nada.
// Também fica em dry-run sem a credencial própria: um merge pedido com o GITHUB_TOKEN não dispara o CI da fila.
//
// Exceção declarada à regra "fora da maestro, nenhuma sessão mergeia", ratificada em 09/12 (PRE-ADR §5.1).
// Os padrões acima continuam no lado seguro.
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const TETO_EXECUCAO = 5; // mesmo limite por rodada da §3-B de D-2026-12-02-LINHA-CUSTO-TRAVA-LOTE
export const TETO_DIA = 20; // D-2026-12-11-FILA-E-FICHA-DE-PR §3 (era 10, F-LMV-2)
export const DIAS_PARADO = 7;
export const ROTULO = 'merge-listener';
export const CONFLITO = 'conflito'; // conflito ou teste vermelho depois de juntar; a "Correção de PR" busca e tira
export const CONFLITO_RESOLVIDO = 'conflito-resolvido'; // resolvido por sessão: exige PASS mesmo em PR verde
export const ESPERA_DONO = 'espera-dono'; // draft que aguarda resposta do dono: não fecha por idade
export const CONTEXTO_REVISAO = 'revisao';
// Os 5 checks obrigatórios da main. Em integration/* o GitHub não os exige, e PR sem check nenhum também sai CLEAN.
export const CHECKS_OBRIGATORIOS = ['Frontend – build', 'Server – typecheck & test', 'Design – no new zinc-',
  'Governance – OPS-001 layer present', 'Skill governance – skill-audit run --all'];
export const CAMPOS_FICHA = ['Branch', 'Destino', 'Sobreposição', 'Dependências', 'Tamanho', 'Aprovação', 'Depois de pronto',
  'Se der errado'];
// Bases sem merge queue: o script confere os checks e mergeia direto (D-2026-12-24-GITFLOW).
const INTEGRACAO = /^(develop$|(integration|feature|release)\/)/;
// Branch longa volta com merge commit, à mão: o squash deste robô perderia o histórico entre main e develop.
const BRANCH_LONGA = /^(main$|develop$|(feature|release|hotfix)\/)/;
const ROTULOS_BLOQUEIO = new Set(['nao-mergear', 'não-mergear']);
const NAO_MERGEAR = /n[ãa]o mergear/i;
const DEPENDABOT = /dependabot/i;
const CAMPOS = 'number,title,body,isDraft,baseRefName,headRefName,headRefOid,mergeStateStatus,isCrossRepository,author,labels,createdAt';

export function configuracao(env = process.env) {
  const pediuMerge = env.MERGE_LISTENER_DRY_RUN === 'false';
  const credencialPropria = env.MERGE_LISTENER_CREDENCIAL_PROPRIA === 'true';
  return {
    ligado: env.MERGE_LISTENER_ON === 'true',
    dryRun: !(pediuMerge && credencialPropria),
    semCredencial: pediuMerge && !credencialPropria,
    tetoExecucao: TETO_EXECUCAO,
    tetoDia: TETO_DIA,
    fecharParado: env.MERGE_LISTENER_FECHAR_PARADO === 'true', // só depois da limpeza da fila (decisão §6)
  };
}

const temRotulo = (pr, nome) => (pr.labels ?? []).some((l) => l.name === nome);

// Ficha do PR: linha de tabela `| Campo | texto |` ou `- **Campo:** texto`. Confere que existe e foi preenchida, não que foi
// escrita antes do código nem que é boa. Comentário HTML não conta (é o modelo do pull_request_template.md).
export function lerFicha(body) {
  const ficha = {};
  for (const linha of String(body ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
    const m = /^\s*\|\s*\**([^|*]+?)\**\s*\|(.*)\|\s*$/.exec(linha) ?? /^\s*[-*]\s+\*\*([^*:]+):?\*\*:?(.*)$/.exec(linha);
    const campo = m && CAMPOS_FICHA.find((c) => c.toLowerCase() === m[1].trim().toLowerCase());
    if (campo && !ficha[campo]) ficha[campo] = m[2].trim();
  }
  return ficha;
}

export function travaFicha(body) {
  const ficha = lerFicha(body);
  const faltam = CAMPOS_FICHA.filter((c) => !/[\p{L}\p{N}]/u.test(ficha[c] ?? '') || /^(todo|tbd|<.*>)$/i.test(ficha[c]));
  return faltam.length ? { trava: 'ficha', motivo: `ficha sem: ${faltam.join(', ')}` } : null;
}

// Depois de "espera", "depende" ou "aguarda" no campo Dependências, todo #n segura o PR; citar um número sem isso não segura.
export function esperaPor(body) {
  const texto = lerFicha(body)['Dependências'] ?? '';
  const inicio = texto.search(/\b(espera|depende|aguarda)/i);
  return inicio < 0 ? [] : [...texto.slice(inicio).matchAll(/#(\d+)/g)].map((m) => Number(m[1]));
}

export function travaDependencia(pr, abertos) {
  const aberta = esperaPor(pr.body).find((n) => n !== pr.number && abertos.some((o) => o.number === n));
  return aberta ? { trava: 'dependencia', motivo: `espera o #${aberta}, ainda aberto` } : null;
}

// Fora da lista de abertos não quer dizer mergeado: dependência fechada sem merge continua segurando.
export function travaDependenciaFechada(pr, estadoDe) {
  for (const n of esperaPor(pr.body).filter((x) => x !== pr.number)) {
    const estado = estadoDe(n);
    if (estado !== 'MERGED') return { trava: 'dependencia', motivo: `espera o #${n}, que está ${estado}, não mergeado` };
  }
  return null;
}

// Primeiro quem outro PR aberto espera, depois o mais antigo.
export function ordenar(abertos) {
  const esperados = new Set(abertos.flatMap((p) => esperaPor(p.body)));
  return [...abertos].sort((a, b) => Number(esperados.has(b.number)) - Number(esperados.has(a.number)) || a.number - b.number);
}

// Travas que só olham os dados do `gh pr list` (sem chamada extra). Devolve null se passa, ou { trava, motivo }.
// Ordem: a mais barata e a mais definitiva primeiro; a classe de risco (cara) só vem depois, em `rodar`.
export function travasBaratas(pr, abertos) {
  if (pr.isCrossRepository) return { trava: 'repo', motivo: 'PR de fork' };
  if (pr.isDraft) return { trava: 'draft', motivo: 'PR em draft' };
  if (pr.baseRefName !== 'main' && !INTEGRACAO.test(pr.baseRefName)) {
    return { trava: 'base', motivo: `base ${pr.baseRefName}: só main, develop, feature/*, release/* e integration/* (PR em cima de PR não entra)` };
  }
  if (BRANCH_LONGA.test(pr.headRefName)) return { trava: 'gitflow', motivo: `${pr.headRefName}: entra com merge commit, fora do robô` };
  if (pr.mergeStateStatus === 'DIRTY') return { trava: 'conflito', motivo: 'em conflito com a base' };
  if (pr.mergeStateStatus !== 'CLEAN') return { trava: 'estado', motivo: `mergeStateStatus ${pr.mergeStateStatus}` };
  if (temRotulo(pr, CONFLITO)) return { trava: 'conflito', motivo: `etiqueta ${CONFLITO}: espera a correção` };
  if (DEPENDABOT.test(pr.author?.login ?? '')) return { trava: 'autor', motivo: 'Dependabot vai ao lote, mesmo verde' };
  if ((pr.labels ?? []).some((l) => ROTULOS_BLOQUEIO.has(l.name))) return { trava: 'rotulo', motivo: 'rótulo nao-mergear' };
  if (NAO_MERGEAR.test(pr.title ?? '') || NAO_MERGEAR.test(pr.body ?? '')) {
    return { trava: 'rotulo', motivo: 'título ou descrição pede para não mergear' };
  }
  // Squash em PR que é base de outro PR aberto deixa a filha órfã.
  const filha = abertos.find((o) => o.number !== pr.number && o.baseRefName === pr.headRefName);
  if (filha) return { trava: 'pilha', motivo: `é base do PR #${filha.number}` };
  return travaFicha(pr.body) ?? travaDependencia(pr, abertos);
}

// `classe` é o JSON de `classe-risco.mjs pr <n> --json`. `revisao()` devolve o estado do status no commit de cabeça e só é
// chamada quando decide. `lote` tem de ser exatamente false: ausente ou ilegível é do dono.
export function travaClasse(classe, { revisao = () => null, exigeRevisao = false } = {}) {
  if (classe?.classe === 'vermelho') {
    if (classe.lote !== false) {
      const motivo = (classe.motivosLote ?? [])[0] ?? (classe.motivos ?? [])[0] ?? 'sem motivo listado';
      return { trava: 'dono', motivo: `só o dono libera: ${motivo}` };
    }
  } else if (classe?.classe !== 'verde') return { trava: 'classe', motivo: 'classe ilegível (em dúvida, recusa)' };
  else if (!exigeRevisao) return null;
  const estado = revisao();
  return estado === 'success' ? null : { trava: 'revisao', motivo: `status ${CONTEXTO_REVISAO} neste commit: ${estado ?? 'nenhum'}` };
}

// O status pertence ao commit: push novo começa sem ele. A API já devolve só o mais novo de cada contexto.
export function estadoRevisao(gh, sha) {
  const { statuses } = JSON.parse(gh(['api', `repos/{owner}/{repo}/commits/${sha}/status?per_page=100`]));
  return statuses.find((s) => s.context === CONTEXTO_REVISAO)?.state ?? null;
}

// OK do dono (decisão de 2026-12-12, opção a): comentário de web3br1 com "OK" e o SHA da ponta atual.
// O SHA é do conteúdo: push novo muda a ponta e o OK antigo deixa de valer. Rótulo não serve: não cita SHA.
const DONO = 'web3br1';
export function travaOkDono(comentarios, sha, dono = DONO) {
  const cita = (corpo) => corpo.includes(sha)
    || (corpo.match(/\b[0-9a-f]{7,40}\b/gi) ?? []).some((h) => sha.toLowerCase().startsWith(h.toLowerCase()));
  const vale = (comentarios ?? []).some((c) => c?.author?.login === dono && /\bOK\b/i.test(c.body ?? '') && cita(c.body ?? ''));
  return vale ? null : { trava: 'ok-dono', motivo: `falta comentário de ${dono} com "OK" e a ponta ${String(sha).slice(0, 9)} (push novo invalida o OK)` };
}

// Tamanho do #1576: até 15 arquivos e 800 linhas (adições + remoções), sem contar lockfiles.
const TETO_ARQUIVOS = 15;
const TETO_LINHAS = 800;
const LOCKFILE = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/;
export function travaTamanho({ files = [] } = {}) {
  const proprios = files.filter((f) => !LOCKFILE.test(f.path));
  const linhas = proprios.reduce((soma, f) => soma + (f.additions ?? 0) + (f.deletions ?? 0), 0);
  if (proprios.length <= TETO_ARQUIVOS && linhas <= TETO_LINHAS) return null;
  return { trava: 'tamanho', motivo: `${proprios.length} arquivos e ${linhas} linhas (teto ${TETO_ARQUIVOS} e ${TETO_LINHAS}, sem lockfiles): dividir` };
}

// Só para integration/*: os 5 checks da main, todos presentes e bons, no commit avaliado.
export function travaChecks(itens) {
  const ruins = CHECKS_OBRIGATORIOS.filter((nome) => {
    const runs = itens.filter((i) => i.name === nome);
    return !runs.length || runs.some((r) => r.status !== 'COMPLETED' || !['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(r.conclusion));
  });
  return ruins.length ? { trava: 'checks', motivo: `sem verde: ${ruins.join(', ')}` } : null;
}

// Commit que já saiu da fila (timeout, CI vermelho ou retirada à mão) não volta sozinho: seria o mesmo pedido a cada
// execução, gastando CI e desfazendo a retirada. `nos` é a linha do tempo do PR, em ordem. Sem achar o commit atual
// depois da saída, recusa. Limite aceito: commit feito antes da saída e enviado depois também é recusado.
export function travaFila(nos, sha) {
  const saida = nos.findLastIndex((x) => x.__typename === 'RemovedFromMergeQueueEvent');
  if (saida < 0) return null;
  const chegada = nos.findLastIndex((x) => (x.commit ?? x.afterCommit)?.oid === sha);
  if (chegada > saida) return null;
  const razao = nos[saida].reason ?? 'sem motivo';
  // Retirada à mão ou por timeout não é defeito do PR: sem etiqueta.
  const falhou = /fail|conflict/i.test(razao);
  return { trava: 'fila', motivo: `este commit já saiu da fila (${razao}); só volta com commit novo ou à mão`, falhou };
}

const CONSULTA_FILA = `query($owner: String!, $name: String!, $n: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $n) {
      timelineItems(last: 100, itemTypes: [PULL_REQUEST_COMMIT, HEAD_REF_FORCE_PUSHED_EVENT, REMOVED_FROM_MERGE_QUEUE_EVENT]) {
        nodes {
          __typename
          ... on PullRequestCommit { commit { oid } }
          ... on HeadRefForcePushedEvent { afterCommit { oid } }
          ... on RemovedFromMergeQueueEvent { reason }
        }
      }
    }
  }
}`;

export function historicoDaFila(gh, n) {
  const vars = ['-F', 'owner={owner}', '-F', 'name={repo}', '-F', `n=${n}`];
  const resposta = JSON.parse(gh(['api', 'graphql', '-f', `query=${CONSULTA_FILA}`, ...vars]));
  return resposta.data.repository.pullRequest.timelineItems.nodes;
}

export function dataUTC(d) {
  return d.toISOString().slice(0, 10);
}

// Draft sem commit há mais de 7 dias fecha, e a branch fica. PR fora de draft espera o dono, o revisor ou a correção:
// não fecha por idade. Base ou dependência (`espera #n`) de outro PR aberto também não: fechá-la prenderia o outro.
export function paradoHaDias(pr, abertos, ultimoCommit, agora) {
  if (!pr.isDraft || pr.isCrossRepository || temRotulo(pr, ESPERA_DONO)) return null;
  if (abertos.some((o) => o.number !== pr.number && (o.baseRefName === pr.headRefName || esperaPor(o.body).includes(pr.number)))) return null;
  if (!(diasDesde(pr.createdAt, agora) >= DIAS_PARADO)) return null;
  const dias = diasDesde(ultimoCommit(pr.number), agora);
  return dias >= DIAS_PARADO ? Math.floor(dias) : null;
}

const diasDesde = (data, agora) => (agora - new Date(data)) / 86_400_000;

function fecharParados({ cfg, gh, abertos, reg, agora }) {
  const ultimoCommit = (n) => JSON.parse(gh(['pr', 'view', String(n), '--json', 'commits'])).commits.at(-1).committedDate;
  for (const pr of abertos) {
    const base = { pr: pr.number, sha: pr.headRefOid };
    try {
      const dias = paradoHaDias(pr, abertos, ultimoCommit, agora());
      if (dias === null) continue;
      const motivo = `draft sem commit há ${dias} dias`;
      if (cfg.dryRun) { reg({ ...base, acao: 'dry-run', motivo: `fecharia: ${motivo}` }); continue; }
      gh(['pr', 'close', String(pr.number)]); // sem --delete-branch: a branch fica e o PR pode ser reaberto
      reg({ ...base, acao: 'fechou', motivo });
    } catch (e) {
      reg({ ...base, acao: 'falhou', trava: 'parado', motivo: primeiraLinha(e) });
    }
  }
}

// Quantos o listener já enfileirou hoje: rotulados que já entraram hoje + rotulados ainda abertos (na queue).
export function contarHoje(gh, hoje) {
  const lista = (args) => JSON.parse(gh(['pr', 'list', '--label', ROTULO, '--json', 'number', '--limit', '100', ...args])).length;
  return lista(['--state', 'merged', '--search', `merged:>=${hoje}`]) + lista(['--state', 'open']);
}

// Núcleo. `gh(args) => string`, `classificar(n) => objeto`, `registrar(reg)` são injetados (nos testes, falsos).
export function rodar({ cfg, gh, classificar, registrar, agora = () => new Date() }) {
  const reg = (r) => registrar({ hora: agora().toISOString(), ...r });
  if (!cfg.ligado) {
    reg({ acao: 'desligado', motivo: 'MERGE_LISTENER_ON != true' });
    return { enfileirados: 0 };
  }
  const abertos = JSON.parse(gh(['pr', 'list', '--state', 'open', '--limit', '200', '--json', CAMPOS]));
  let hoje;
  try {
    hoje = contarHoje(gh, dataUTC(agora()));
  } catch (e) {
    reg({ acao: 'parou', trava: 'contagem', motivo: `não consegui contar o dia (em dúvida, não merge): ${primeiraLinha(e)}` });
    return { enfileirados: 0 };
  }
  let feitos = 0;
  const garantidos = new Set();
  const rotular = (n, nome, descricao) => {
    if (!garantidos.has(nome)) gh(['label', 'create', nome, '--color', nome === CONFLITO ? 'd93f0b' : '0e8a16', '--description', descricao, '--force']);
    garantidos.add(nome);
    gh(['pr', 'edit', String(n), '--add-label', nome]);
  };
  const marcarConflito = (pr) => {
    if (cfg.dryRun || temRotulo(pr, CONFLITO)) return;
    try {
      rotular(pr.number, CONFLITO, 'conflito ou teste vermelho depois de juntar; a Correção de PR conserta');
    } catch (e) {
      reg({ pr: pr.number, sha: pr.headRefOid, acao: 'falhou', trava: 'conflito', motivo: `etiqueta: ${primeiraLinha(e)}` });
    }
  };
  // Etiqueta em PR que já está limpo e com commit novo: alguém consertou e não trocou. Sai `conflito` e entra
  // `conflito-resolvido`, que exige o revisor: daqui não dá para saber se houve resolução à mão. Se o commit ainda é o que
  // caiu da fila, a etiqueta fica.
  const trocarEtiqueta = (pr) => {
    const naFila = INTEGRACAO.test(pr.baseRefName) ? null : travaFila(historicoDaFila(gh, pr.number), pr.headRefOid);
    if (naFila) return;
    const base = { pr: pr.number, sha: pr.headRefOid };
    const motivo = `limpo e com a etiqueta ${CONFLITO}: passa a ${CONFLITO_RESOLVIDO} e espera o revisor`;
    if (cfg.dryRun) { reg({ ...base, acao: 'dry-run', motivo }); return; }
    rotular(pr.number, CONFLITO_RESOLVIDO, 'conflito resolvido por sessão; exige o revisor mesmo em PR verde');
    gh(['pr', 'edit', String(pr.number), '--remove-label', CONFLITO]);
    reg({ ...base, acao: 'etiquetou', motivo });
  };
  const basesUsadas = new Set(); // integration/*: um por base a cada execução, porque o merge envelhece os outros
  for (const pr of ordenar(abertos)) {
    const base = { pr: pr.number, sha: pr.headRefOid };
    const recusar = ({ trava, motivo }) => reg({ ...base, acao: 'recusou', trava, motivo });
    const barata = travasBaratas(pr, abertos);
    if (barata) {
      recusar(barata);
      if (barata.trava === 'conflito') {
        if (pr.mergeStateStatus === 'DIRTY') marcarConflito(pr);
        else {
          try { trocarEtiqueta(pr); } catch (e) {
            reg({ ...base, acao: 'falhou', trava: 'conflito', motivo: `etiqueta: ${primeiraLinha(e)}` });
          }
        }
      }
      continue;
    }
    const naIntegracao = INTEGRACAO.test(pr.baseRefName);
    // O teto vem antes da classe (que custa várias chamadas): PR que seria vermelho também sai como "teto".
    if (feitos >= cfg.tetoExecucao) { recusar({ trava: 'teto', motivo: `${cfg.tetoExecucao} por execução` }); continue; }
    if (hoje + feitos >= cfg.tetoDia) { recusar({ trava: 'teto-dia', motivo: `${cfg.tetoDia} por dia UTC` }); continue; }
    if (naIntegracao && basesUsadas.has(pr.baseRefName)) { recusar({ trava: 'vez', motivo: `um por vez em ${pr.baseRefName}` }); continue; }
    let trava;
    let etapa = 'dependencia';
    let atrasado = false;
    try {
      trava = travaDependenciaFechada(pr, (n) => JSON.parse(gh(['pr', 'view', String(n), '--json', 'state'])).state);
      if (!trava) etapa = 'classe';
      trava ??= travaClasse(classificar(pr.number), {
        revisao: () => { etapa = 'revisao'; return estadoRevisao(gh, pr.headRefOid); },
        exigeRevisao: temRotulo(pr, CONFLITO_RESOLVIDO),
      });
      if (!trava) {
        etapa = 'tamanho';
        trava = travaTamanho(JSON.parse(gh(['pr', 'view', String(pr.number), '--json', 'files'])));
      }
      if (!trava && pr.baseRefName === 'main') { // fora da main não pede ok (D-2026-12-24-GITFLOW)
        etapa = 'ok-dono';
        trava = travaOkDono(JSON.parse(gh(['pr', 'view', String(pr.number), '--json', 'comments'])).comments, pr.headRefOid);
      }
      if (!trava && naIntegracao) {
        etapa = 'checks';
        trava = travaChecks(JSON.parse(gh(['pr', 'view', String(pr.number), '--json', 'statusCheckRollup'])).statusCheckRollup);
        if (!trava) {
          etapa = 'base-velha';
          const alcance = `${encodeURIComponent(pr.baseRefName)}...${pr.headRefOid}`;
          atrasado = JSON.parse(gh(['api', `repos/{owner}/{repo}/compare/${alcance}`])).behind_by !== 0;
        }
      } else if (!trava) {
        etapa = 'fila';
        trava = travaFila(historicoDaFila(gh, pr.number), pr.headRefOid);
      }
    } catch (e) {
      trava = { trava: etapa, motivo: `não consegui conferir (em dúvida, recusa): ${primeiraLinha(e)}` };
    }
    if (trava) {
      recusar(trava);
      if (trava.falhou) marcarConflito(pr);
      continue;
    }
    if (naIntegracao) basesUsadas.add(pr.baseRefName);
    if (cfg.dryRun) {
      if (!atrasado) feitos += 1;
      reg({ ...base, acao: 'dry-run', motivo: atrasado ? 'atualizaria com a base' : naIntegracao ? 'mergearia' : 'enfileiraria' });
      continue;
    }
    if (atrasado) {
      // O commit novo perde o status: o CI roda de novo e o revisor o herda, se a atualização foi pura.
      try {
        gh(['pr', 'update-branch', String(pr.number)]);
        reg({ ...base, acao: 'atualizou', motivo: `trouxe ${pr.baseRefName}; entra depois do CI` });
      } catch (e) {
        reg({ ...base, acao: 'falhou', trava: 'base-velha', motivo: primeiraLinha(e) });
      }
      continue;
    }
    try {
      rotular(pr.number, ROTULO, 'mergeado ou enfileirado pelo scripts/merge-listener.mjs');
      // Sem --delete-branch: o repositório já apaga a branch mergeada (delete_branch_on_merge). Sem --admin nem nova tentativa.
      gh(['pr', 'merge', String(pr.number), '--squash', '--match-head-commit', pr.headRefOid]);
      feitos += 1;
      reg({ ...base, acao: naIntegracao ? 'mergeou' : 'enfileirou', motivo: 'todas as travas passaram' });
    } catch (e) {
      try { gh(['pr', 'edit', String(pr.number), '--remove-label', ROTULO]); } catch { /* o registro abaixo já diz */ }
      reg({ ...base, acao: 'falhou', trava: 'merge', motivo: primeiraLinha(e) });
    }
  }
  if (cfg.fecharParado) fecharParados({ cfg, gh, abertos, reg, agora });
  return { enfileirados: feitos };
}

function primeiraLinha(e) {
  return String(e?.stderr || e?.message || e).split(/\r?\n/).find(Boolean) ?? 'erro sem mensagem';
}

export const AVISO_SEM_CREDENCIAL = 'Sem o segredo MERGE_LISTENER_TOKEN: nada é enfileirado.';

export function resumoMarkdown(regs, cfg) {
  const modo = !cfg.ligado ? 'desligado' : cfg.dryRun ? 'dry-run' : 'ligado';
  const linhas = regs.filter((r) => r.pr).map((r) => `| #${r.pr} | ${r.acao} | ${r.trava ?? ''} | ${String(r.motivo ?? '').replace(/\|/g, '/')} |`);
  const aviso = cfg.semCredencial ? [AVISO_SEM_CREDENCIAL, ''] : [];
  return [`### merge-listener (${modo})`, '', ...aviso, '| PR | ação | trava | motivo |', '|---|---|---|---|', ...linhas, ''].join('\n');
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

// Sempre o classe-risco.mjs desta checkout (a da main no workflow), nunca o do ramo do PR.
function classificarPr(n) {
  const script = fileURLToPath(new URL('./classe-risco.mjs', import.meta.url));
  return JSON.parse(execFileSync(process.execPath, [script, 'pr', String(n), '--json'], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
  }));
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const i = process.argv.indexOf('--ledger');
  const arquivo = i > 0 ? process.argv[i + 1] : 'merge-listener.jsonl';
  const cfg = configuracao();
  const regs = [];
  writeFileSync(arquivo, '');
  if (cfg.ligado && cfg.semCredencial) console.log(`::warning::${AVISO_SEM_CREDENCIAL}`);
  const registrar = (r) => { regs.push(r); appendFileSync(arquivo, `${JSON.stringify(r)}\n`); console.log(JSON.stringify(r)); };
  try {
    rodar({ cfg, gh, classificar: classificarPr, registrar });
  } catch (e) {
    console.error(`merge-listener: ${primeiraLinha(e)}`);
    process.exitCode = 1;
  }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumoMarkdown(regs, cfg));
}

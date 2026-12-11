#!/usr/bin/env node
// Listener de merge do PR verde — sem IA, 0 token. PRE-ADR: docs/adr/PRE-ADR-LISTENER-MERGE-VERDE.md.
//
//   node scripts/merge-listener.mjs [--ledger <arquivo.jsonl>]
//
// Para cada PR aberto, aplica as travas na ordem abaixo; a primeira que falha encerra e é registrada. O PR que passa em
// todas é ENFILEIRADO na merge queue da main (`gh pr merge --squash --match-head-commit <sha>`); quem serializa, retesta
// e faz o squash é a queue. O script nunca resolve conflito, nunca devolve à fila um commit que já saiu dela e nunca
// executa código do PR.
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
export const TETO_DIA = 10; // F-LMV-2 (chute do rascunho; o dry-run mede o volume real)
export const ROTULO = 'merge-listener';
const ROTULOS_BLOQUEIO = new Set(['nao-mergear', 'não-mergear']);
const NAO_MERGEAR = /n[ãa]o mergear/i;
const DEPENDABOT = /dependabot/i;
const CAMPOS = 'number,title,body,isDraft,baseRefName,headRefName,headRefOid,mergeStateStatus,isCrossRepository,author,labels';

export function configuracao(env = process.env) {
  const pediuMerge = env.MERGE_LISTENER_DRY_RUN === 'false';
  const credencialPropria = env.MERGE_LISTENER_CREDENCIAL_PROPRIA === 'true';
  return {
    ligado: env.MERGE_LISTENER_ON === 'true',
    dryRun: !(pediuMerge && credencialPropria),
    semCredencial: pediuMerge && !credencialPropria,
    tetoExecucao: TETO_EXECUCAO,
    tetoDia: TETO_DIA,
  };
}

// Travas que só olham os dados do `gh pr list` (sem chamada extra). Devolve null se passa, ou { trava, motivo }.
// Ordem: a mais barata e a mais definitiva primeiro; a classe de risco (cara) só vem depois, em `rodar`.
export function travasBaratas(pr, abertos) {
  if (pr.isCrossRepository) return { trava: 'repo', motivo: 'PR de fork' };
  if (pr.isDraft) return { trava: 'draft', motivo: 'PR em draft' };
  if (pr.baseRefName !== 'main') {
    return { trava: 'base', motivo: `base ${pr.baseRefName}: fora da main (integration/*, pilha e órfão têm fila própria)` };
  }
  if (pr.mergeStateStatus !== 'CLEAN') return { trava: 'estado', motivo: `mergeStateStatus ${pr.mergeStateStatus}` };
  if (DEPENDABOT.test(pr.author?.login ?? '')) return { trava: 'autor', motivo: 'Dependabot vai ao lote, mesmo verde' };
  if ((pr.labels ?? []).some((l) => ROTULOS_BLOQUEIO.has(l.name))) return { trava: 'rotulo', motivo: 'rótulo nao-mergear' };
  if (NAO_MERGEAR.test(pr.title ?? '') || NAO_MERGEAR.test(pr.body ?? '')) {
    return { trava: 'rotulo', motivo: 'título ou descrição pede para não mergear' };
  }
  // Squash em PR que é base de outro PR aberto deixa a filha órfã.
  const filha = abertos.find((o) => o.number !== pr.number && o.baseRefName === pr.headRefName);
  if (filha) return { trava: 'pilha', motivo: `é base do PR #${filha.number}` };
  return null;
}

// `classe` é o JSON de `classe-risco.mjs pr <n> --json`. Qualquer coisa que não seja exatamente "verde" recusa.
export function travaClasse(classe) {
  if (classe?.classe === 'verde') return null;
  const motivo = classe?.classe === 'vermelho'
    ? `classe vermelho: ${(classe.motivos ?? [])[0] ?? 'sem motivo listado'}`
    : 'classe ilegível (em dúvida, recusa)';
  return { trava: 'classe', motivo };
}

// Commit que já saiu da fila (timeout, CI vermelho ou retirada à mão) não volta sozinho: seria o mesmo pedido a cada
// execução, gastando CI e desfazendo a retirada. `nos` é a linha do tempo do PR, em ordem. Sem achar o commit atual
// depois da saída, recusa. Limite aceito: commit feito antes da saída e enviado depois também é recusado.
export function travaFila(nos, sha) {
  const saida = nos.findLastIndex((x) => x.__typename === 'RemovedFromMergeQueueEvent');
  if (saida < 0) return null;
  const chegada = nos.findLastIndex((x) => (x.commit ?? x.afterCommit)?.oid === sha);
  if (chegada > saida) return null;
  const motivo = `este commit já saiu da fila (${nos[saida].reason ?? 'sem motivo'}); só volta com commit novo ou à mão`;
  return { trava: 'fila', motivo };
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
  let rotuloGarantido = false;
  for (const pr of [...abertos].sort((a, b) => a.number - b.number)) {
    const base = { pr: pr.number, sha: pr.headRefOid };
    const barata = travasBaratas(pr, abertos);
    if (barata) { reg({ ...base, acao: 'recusou', ...barata }); continue; }
    // O teto vem antes da classe (que custa várias chamadas): PR que seria vermelho também sai como "teto".
    if (feitos >= cfg.tetoExecucao) { reg({ ...base, acao: 'recusou', trava: 'teto', motivo: `${cfg.tetoExecucao} por execução` }); continue; }
    if (hoje + feitos >= cfg.tetoDia) { reg({ ...base, acao: 'recusou', trava: 'teto-dia', motivo: `${cfg.tetoDia} por dia UTC` }); continue; }
    let classe;
    try {
      classe = classificar(pr.number);
    } catch (e) {
      reg({ ...base, acao: 'recusou', trava: 'classe', motivo: `classe-risco falhou: ${primeiraLinha(e)}` });
      continue;
    }
    const naoVerde = travaClasse(classe);
    if (naoVerde) { reg({ ...base, acao: 'recusou', ...naoVerde }); continue; }
    let saiu;
    try {
      saiu = travaFila(historicoDaFila(gh, pr.number), pr.headRefOid);
    } catch (e) {
      reg({ ...base, acao: 'recusou', trava: 'fila', motivo: `histórico da fila ilegível: ${primeiraLinha(e)}` });
      continue;
    }
    if (saiu) { reg({ ...base, acao: 'recusou', ...saiu }); continue; }
    if (cfg.dryRun) {
      feitos += 1;
      reg({ ...base, acao: 'dry-run', motivo: 'enfileiraria' });
      continue;
    }
    try {
      if (!rotuloGarantido) {
        gh(['label', 'create', ROTULO, '--color', '0e8a16', '--description', 'enfileirado pelo scripts/merge-listener.mjs', '--force']);
        rotuloGarantido = true;
      }
      gh(['pr', 'edit', String(pr.number), '--add-label', ROTULO]);
      // Sem --delete-branch (a filha órfã é a classe de erro registrada) e sem --admin. Sem nova tentativa.
      gh(['pr', 'merge', String(pr.number), '--squash', '--match-head-commit', pr.headRefOid]);
      feitos += 1;
      reg({ ...base, acao: 'enfileirou', motivo: 'todas as travas passaram' });
    } catch (e) {
      try { gh(['pr', 'edit', String(pr.number), '--remove-label', ROTULO]); } catch { /* o registro abaixo já diz */ }
      reg({ ...base, acao: 'falhou', trava: 'merge', motivo: primeiraLinha(e) });
    }
  }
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

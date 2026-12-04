import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerSpec } from '../engine/no.ts';
import type { OutputEnvelope } from '../schemas/output-envelope.ts';
import { hashDoManifestoDeRelease } from '../schemas/manifesto-release.ts';
import { hashDoManifesto } from '../schemas/manifesto.ts';
import { CABECA, escrever, mundo, NO, SPEC } from './apoio.ts';

const TAG = 'release-20261203-1500';

/** O handoff da fase B (item 12): um ciclo de mentira inteiro, em estado temporário e com `gh` e caixa falsos. */
test('ciclo de mentira: INTAKE → DONE só pela CLI', async (t) => {
  const m = mundo();
  const roteiro: string[] = [];
  async function passo(para: string, ...argv: string[]) {
    const r = await m.rodar(...argv);
    assert.equal(r.codigo, 0, `${argv.join(' ')}: ${r.erro}`);
    assert.equal(m.estado()?.estado, para, argv.join(' '));
    const curto = argv.map((a) => (a.startsWith(m.pasta) ? a.slice(m.pasta.length + 1).replace(/\\/g, '/') : a));
    roteiro.push(`$ harness ${curto.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`, `  ${r.saida}  [saída ${r.codigo}]`);
  }
  const envelope = (nome: string, campos: Partial<OutputEnvelope>) => escrever(m.pasta, `${nome}/.harness/saida/1.json`, JSON.stringify({
    versao: 1, task_id: NO, attempt: 1, papel: 'implementador', codigo_declarado: 'SUCCESS', branch: 'feat/x',
    arquivos_tocados: [], gates_locais: [], lacunas_registradas: [], resumo: nome, ...campos,
  } satisfies OutputEnvelope));
  const transicao = (para: string, evento: string, ...resto: string[]) => passo(para, 'transicao', NO, evento, ...resto);

  await passo('INTAKE', 'abrir', NO, '--spec', SPEC, '--autorizacao', 'executa');
  await transicao('SPEC_LOCKED', 'spec_entregue');
  await transicao('PLAN_APPROVED', 'plano_aprovado');
  await transicao('BUILDING', 'despacho', '--rotina', 'maestro', '--sessao', 's1');
  await transicao('STATIC_GATES', 'saida_lida', '--saida', envelope('builder', { pr: 7 }));
  m.classe.revisor = true;
  await transicao('RED_TEAM', 'ci_verde');
  await transicao('MERGE_QUEUE', 'revisao_pass', '--saida', envelope('revisor', { papel: 'revisor-independente', head_sha: CABECA }));
  m.gh.state = 'MERGED';
  await transicao('E2E_LOCAL', 'merge_observado');
  await transicao('EVIDENCE_READY', 'e2e_ok', '--saida', envelope('e2e', { gates_locais: [{ nome: 'e2e', exit: 0 }] }));

  const manifesto = {
    versao: 1, task_id: NO, spec_id: SPEC, spec_hash: lerSpec(m.repo, SPEC)?.hash as string, pr: 7,
    merge_sha: 'c'.repeat(40), arquivos: [], gerado_em: m.relogio.agora.toISOString(),
  };
  escrever(m.repo, `evidence/${NO}/manifest.json`, JSON.stringify(manifesto));
  await transicao('HUMAN_SIGNOFF', 'pacote_pronto');
  const release = {
    versao: 1, release: TAG, gerado_em: manifesto.gerado_em,
    tarefas: [{ task_id: NO, sha256_manifesto: hashDoManifesto(manifesto) }],
  };
  escrever(m.repo, `evidence/${TAG}/release.json`, JSON.stringify({
    ...release,
    assinatura: { quem: 'dono', quando: manifesto.gerado_em, sha256_manifesto: hashDoManifestoDeRelease(release), frase: 'assino' },
  }));
  await transicao('DONE', 'assinado', '--release', TAG);

  assert.deepEqual(m.trilha().map((l) => l.para), [
    'INTAKE', 'SPEC_LOCKED', 'PLAN_APPROVED', 'BUILDING', 'STATIC_GATES', 'RED_TEAM', 'MERGE_QUEUE', 'E2E_LOCAL',
    'EVIDENCE_READY', 'HUMAN_SIGNOFF', 'DONE',
  ]);
  assert.ok(m.gh.chamadas.every((a) => a[0] === 'pr' && ['view', 'checks', 'diff'].includes(a[1] ?? '')), 'o motor só lê o gh');
  const caixa = m.caixa.chamadas.map((a) => a.join(' '));
  roteiro.push(`caixa falsa: ${caixa.length === 0 ? 'nenhuma chamada' : caixa.join(' | ')}`);
  roteiro.push(`gh falso: ${[...new Set(m.gh.chamadas.map((a) => `pr ${a[1]}`))].join(', ')} (nenhuma escrita)`);
  for (const linha of roteiro) t.diagnostic(linha);
});

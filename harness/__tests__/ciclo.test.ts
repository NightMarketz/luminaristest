import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerSpec } from '../engine/no.ts';
import { hashDoManifestoDeRelease } from '../schemas/manifesto-release.ts';
import { hashDoManifesto } from '../schemas/manifesto.ts';
import { SPEC } from './ambiente-falso.ts';
import { CABECA, DESPACHO, LACUNA, mundo } from './apoio.ts';
import { escrever } from './pastas.ts';

const TAG = 'release-20261203-1500';

/** O ciclo do ADR §2.4 inteiro, pelas transições de verdade. Cada passo é repetido: sai 0 e não grava nada. */
for (const id of ['DEMO', LACUNA]) {
  test(`ciclo de mentira de ${id}: INTAKE → DONE, cada passo uma vez só`, async () => {
    const m = mundo(id);
    m.semear();
    const passo = async (...args: Parameters<typeof m.passa>) => {
      await m.passa(...args);
      await m.repete(args[1], args[2]);
    };
    await passo('SPEC_LOCKED', 'spec_entregue');
    await passo('PLAN_APPROVED', 'plano_aprovado');
    await passo('BUILDING', 'despacho', DESPACHO);
    await passo('STATIC_GATES', 'saida_lida', m.envelope({ pr: 7 }));
    m.classe.revisor = true;
    await passo('RED_TEAM', 'ci_verde', { pr: '7' });
    await passo('MERGE_QUEUE', 'revisao_pass', m.envelope({ papel: 'revisor-independente', head_sha: CABECA }));
    m.gh.estado = 'MERGED';
    await passo('E2E_LOCAL', 'merge_observado');
    await passo('EVIDENCE_READY', 'e2e_ok', m.envelope({ gates_locais: [{ nome: 'e2e', exit: 0 }] }));

    const manifesto = {
      versao: 1, task_id: id, spec_id: SPEC, spec_hash: lerSpec(m.amb.repo, SPEC)?.hash as string, pr: 7,
      merge_sha: 'c'.repeat(40), arquivos: [], gerado_em: m.relogio.agora.toISOString(),
    };
    await m.recusa(3, /manifesto não encontrado/, 'pacote_pronto');
    escrever(m.amb.repo, `evidence/${id}/manifest.json`, JSON.stringify(manifesto));
    await passo('HUMAN_SIGNOFF', 'pacote_pronto');
    assert.match(m.fila(), new RegExp(`## gate-humano · ${id} · [\\s\\S]*fila-produto-fiscal[\\s\\S]*espera a assinatura do dono`));
    await m.recusa(3, /use --release/, 'assinado');
    const release = {
      versao: 1, release: TAG, gerado_em: manifesto.gerado_em, tarefas: [{ task_id: id, sha256_manifesto: hashDoManifesto(manifesto) }],
    };
    escrever(m.amb.repo, `evidence/${TAG}/release.json`, JSON.stringify({
      ...release,
      assinatura: { quem: 'dono', quando: manifesto.gerado_em, sha256_manifesto: hashDoManifestoDeRelease(release), frase: 'assino' },
    }));
    await passo('DONE', 'assinado', { release: TAG });

    assert.deepEqual(m.trilha().filter((l) => l.tipo === 'transicao').map((l) => l.para), [
      'SPEC_LOCKED', 'PLAN_APPROVED', 'BUILDING', 'STATIC_GATES', 'RED_TEAM', 'MERGE_QUEUE', 'E2E_LOCAL', 'EVIDENCE_READY',
      'HUMAN_SIGNOFF', 'DONE',
    ]);
    assert.ok(m.gh.chamadas.every((a) => a[0] === 'pr' && ['view', 'checks', 'diff'].includes(a[1] ?? '')), 'o motor só lê o gh');
    const tomar = `tomar ${id} --ferramenta t3 --rotina maestro --sessao s1`;
    assert.deepEqual(m.caixa.chamadas.filter((c) => !c.startsWith('pulso')), id === 'DEMO' ? []
      : [`show ${id}`, tomar, tomar, `set ${id} --estado em-pr --destino PR #7 --pr 7`]);
  });
}

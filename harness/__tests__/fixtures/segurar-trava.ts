/** Processo à parte para os testes da trava: grava a tarefa sob a trava e segura até o stdin fechar. */
import { readFileSync } from 'node:fs';
import { comTrava, gravarEstado, lerEstado } from '../../engine/armazem.ts';
import { ErroDoMotor } from '../../engine/erros.ts';

const [raiz = '', id = '', autorizacao = ''] = process.argv.slice(2);
try {
  await comTrava(raiz, [id], () => {
    const atual = lerEstado(raiz, id);
    if (!atual) throw new Error('sem tarefa');
    gravarEstado(raiz, { ...atual, autorizacao });
    process.stdout.write('PEGOU\n');
    readFileSync(0);
  });
} catch (e) {
  process.stderr.write(`RECUSA ${(e as Error).message}\n`);
  process.exit(e instanceof ErroDoMotor ? e.codigo : 1);
}

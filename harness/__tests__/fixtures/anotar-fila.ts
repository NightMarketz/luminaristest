/** Processo à parte para o teste da fila: espera a largada e anota `quantos` itens só seus. */
import { existsSync } from 'node:fs';
import { anotarNaFila } from '../../engine/fila.ts';

const [turno = '', nome = '', quantos = '', largada = ''] = process.argv.slice(2);
process.stdout.write('PRONTO\n');
while (!existsSync(largada)); // laço quente: todos largam juntos
for (let n = 0; n < Number(quantos); n++) {
  anotarNaFila(turno, {
    tipo: 'fork', alvo: `${nome}-${n}`, fila: 'fila-processo', travou: 'x', opcoes: ['sim', 'não'], destrava: 'y',
  }, new Date(2026, 11, 16, 9, 5));
}

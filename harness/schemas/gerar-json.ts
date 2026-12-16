// npm run -w harness schemas:gerar   grava harness/schemas/json/<nome>.schema.json
// npm run -w harness schemas:check   gera em memória e sai 1 se divergir do versionado (C1, E3)
//                                    (`--check <pasta>` confere outra pasta; gravar é sempre na versionada)
import { fileURLToPath } from 'node:url';
import { divergencias, gravar } from './registro.ts';

const PASTA = fileURLToPath(new URL('./json', import.meta.url));

const check = process.argv.indexOf('--check');

if (check !== -1) {
  const faltas = divergencias(process.argv[check + 1] ?? PASTA);
  if (faltas.length) {
    console.error(`esquemas fora de sincronia (rode npm run -w harness schemas:gerar):\n${faltas.join('\n')}`);
    process.exit(1);
  }
  console.log('esquemas em sincronia');
} else {
  gravar(PASTA);
  console.log(`esquemas gravados em ${PASTA}`);
}

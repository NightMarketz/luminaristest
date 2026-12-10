// Módulos críticos (E5; F-HAR-7 (a), dono 03/12): os caminhos de domínio do VERMELHO do classe-risco mais os que ele não
// separa como domínio (autenticação, policy, AccountingScope, folha e conversão de dinheiro em centavos).
//   node --import tsx harness/criticos.ts           grava harness/criticos.json
//   node --import tsx harness/criticos.ts --check   sai 1 se o versionado divergir do gerado (E3)
// Quem consome (harness/gates/diff-coverage.mjs) lê o criticos.json; a lista nasce só aqui.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export interface Entrada {
  glob: string;
  motivo: string;
  origem: 'classe-risco' | 'extra';
}
interface Regua {
  VERMELHO: ReadonlyArray<{ glob: string; motivo: string }>;
}

// URL montada em tempo de execução: o script da régua é .mjs sem tipos, e o formato dele é declarado aqui em cima.
const regua = (await import(new URL('../scripts/classe-risco.mjs', import.meta.url).href)) as Regua;

/** Domínio = código de produção do produto. Caminho vermelho de regra, plano, CI, schema, gate ou teste não é módulo. */
export function ehDeDominio(glob: string): boolean {
  if (!glob.startsWith('server/src/') && !glob.startsWith('my-app/')) return false;
  return !glob.includes('__tests__') && !/\.config\.[cm]?[jt]s$/.test(glob) && !/(^|\/)tsconfig[^/]*\.json$/.test(glob);
}

export const EXTRAS: ReadonlyArray<readonly [string, string]> = [
  ['server/src/middleware/*uth*', 'autenticação'],
  ['server/src/middleware/*Auth*', 'autenticação'],
  ['server/src/routes/auth.ts', 'rota de autenticação'],
  ['server/src/lib/jwt*', 'emissão e verificação do token'],
  ['server/src/lib/authUtils*', 'utilitário de autenticação'],
  ['server/src/controllers/**/auth*', 'controller de autenticação'],
  ['my-app/lib/context/AuthContext*', 'sessão do usuário no FE'],
  ['my-app/lib/hoc/withAuth*', 'guarda de tela'],
  ['my-app/lib/services/auth.service*', 'cliente HTTP de login'],
  ['server/src/features/*/policies/**', 'policy de autorização'],
  ['server/src/features/accounting/scope/**', 'tenancy (AccountingScope)'],
  ['server/src/features/dp/**', 'folha (DP)'],
  ['server/src/lib/decimalMoney*', 'conversão de dinheiro em centavos'],
  ['server/src/lib/mpReleaseReport*', 'conversão de dinheiro em centavos (relatório do Mercado Pago)'],
  ['server/src/lib/cnab*', 'conversão de dinheiro em centavos (CNAB)'],
  ['server/src/features/accounting/models/money.ts', 'conversão de dinheiro em centavos'],
  ['server/src/features/accountingBinding/interpreter/money.ts', 'conversão de dinheiro em centavos'],
  ['server/src/features/sales/models/discountAllocation*', 'rateio de desconto em centavos'],
  ['my-app/lib/services/collectionCharges.service.ts', 'conversão de dinheiro em centavos no FE'],
  ['my-app/features/dashboard/category-views/finance/utils/packageSale.ts', 'conversão de dinheiro em centavos no FE'],
];

export function gerar(vermelho: Regua['VERMELHO'] = regua.VERMELHO): Entrada[] {
  const saida: Entrada[] = vermelho
    .filter((v) => ehDeDominio(v.glob))
    .map((v) => ({ glob: v.glob, motivo: v.motivo, origem: 'classe-risco' as const }));
  // Régua que mudou de forma e esvaziou o filtro derruba o gate em vez de afrouxar a exigência calado.
  if (!saida.some((e) => e.glob === 'server/src/features/accounting/**')) {
    throw new Error('o VERMELHO do classe-risco não trouxe mais o domínio contábil: revise o filtro de harness/criticos.ts');
  }
  for (const [glob, motivo] of EXTRAS) {
    if (!saida.some((e) => e.glob === glob)) saida.push({ glob, motivo, origem: 'extra' });
  }
  return saida;
}

export function serializar(entradas: Entrada[]): string {
  return `${JSON.stringify({ geradoPor: 'harness/criticos.ts (não editar à mão)', entradas }, null, 2)}\n`;
}

const ARQUIVO = fileURLToPath(new URL('./criticos.json', import.meta.url));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const gerado = serializar(gerar());
  if (process.argv.includes('--check')) {
    let versionado = '';
    try {
      versionado = readFileSync(ARQUIVO, 'utf8').replaceAll('\r\n', '\n');
    } catch {
      // arquivo ausente reprova abaixo, com a mesma instrução
    }
    if (versionado !== gerado) {
      console.error('harness/criticos.json fora de sincronia (rode node --import tsx harness/criticos.ts)');
      process.exit(1);
    }
    console.log('criticos.json em sincronia');
  } else {
    writeFileSync(ARQUIVO, gerado);
    console.log(`gravado ${ARQUIVO}`);
  }
}

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { infra } from './erros.ts';

/** Trilha G6: `<raiz>/audit/AAAA-MM.jsonl`, uma linha por transição ou ação; o motor só acrescenta. */
export const GUARDA_DIAS = 180;
const NOME = /^(\d{4})-(\d{2})\.jsonl$/;

export const pastaDaTrilha = (raiz: string): string => join(raiz, 'audit');

function meses(raiz: string): string[] {
  try {
    return readdirSync(pastaDaTrilha(raiz)).filter((n) => NOME.test(n)).sort();
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw infra(`não li a trilha: ${(e as Error).message}`);
  }
}

/** Um mês sai quando a sua última linha possível já tem mais de 180 dias. */
function apagarVelhos(raiz: string, agora: Date): void {
  const corte = agora.getTime() - GUARDA_DIAS * 86_400_000;
  for (const nome of meses(raiz)) {
    const [, ano, mes] = NOME.exec(nome) ?? [];
    if (Date.UTC(Number(ano), Number(mes), 1) <= corte) rmSync(join(pastaDaTrilha(raiz), nome), { force: true });
  }
}

export function acrescentar(raiz: string, linha: LinhaAuditoria): void {
  const valida = LinhaAuditoria.parse(linha);
  const arquivo = join(pastaDaTrilha(raiz), `${valida.ts.slice(0, 7)}.jsonl`);
  mkdirSync(pastaDaTrilha(raiz), { recursive: true });
  if (!existsSync(arquivo)) apagarVelhos(raiz, new Date(valida.ts));
  appendFileSync(arquivo, `${JSON.stringify(valida)}\n`);
}

function lerMes(raiz: string, nome: string): LinhaAuditoria[] {
  const texto = readFileSync(join(pastaDaTrilha(raiz), nome), 'utf8');
  return texto.split('\n').flatMap((linha, i) => {
    if (!linha.trim()) return [];
    let bruto: unknown;
    try {
      bruto = JSON.parse(linha);
    } catch {
      throw infra(`linha ${i + 1} ilegível na trilha ${nome}`);
    }
    const lida = LinhaAuditoria.safeParse(bruto);
    if (!lida.success) throw infra(`linha ${i + 1} da trilha ${nome} fora do contrato (versao maior que a deste motor?)`);
    return [lida.data];
  });
}

export const lerTrilha = (raiz: string): LinhaAuditoria[] => meses(raiz).flatMap((nome) => lerMes(raiz, nome));

/** A última linha da tarefa que satisfaz o filtro, do mês mais novo para o mais velho. */
export function ultimaLinha(raiz: string, taskId: string, filtro: (l: LinhaAuditoria) => boolean): LinhaAuditoria | undefined {
  for (const nome of meses(raiz).reverse()) {
    const achada = lerMes(raiz, nome).reverse().find((l) => l.task_id === taskId && filtro(l));
    if (achada) return achada;
  }
  return undefined;
}

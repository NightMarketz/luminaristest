import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { LinhaAuditoria } from '../schemas/linha-auditoria.ts';
import { listarEstados, naVez } from './armazem.ts';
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

const arquivoDe = (raiz: string, linha: LinhaAuditoria): string => join(pastaDaTrilha(raiz), `${linha.ts.slice(0, 7)}.jsonl`);
const emBytes = (linha: LinhaAuditoria): Buffer => Buffer.from(`${JSON.stringify(linha)}\n`);
const temLinha = (conteudo: Buffer, linha: Buffer): boolean =>
  conteudo.subarray(0, linha.length).equals(linha) || conteudo.includes(Buffer.concat([Buffer.from('\n'), linha]));

/** O fim do arquivo sem quebra de linha: uma gravação cortada (disco cheio, processo morto). Vazio = não há. */
const cortada = (conteudo: Buffer): Buffer => conteudo.subarray(conteudo.lastIndexOf('\n') + 1);

/** Acrescenta o que falta da linha cortada. Ela está inteira no estado da tarefa dela; se não está, é corrupção e não passa. */
function completar(raiz: string, arquivo: string): void {
  const conteudo = readFileSync(arquivo);
  const pedaco = cortada(conteudo);
  if (pedaco.length === 0) return;
  const inteira = listarEstados(raiz)
    .flatMap(({ linha_pendente: l }) => (l && arquivoDe(raiz, l) === arquivo ? [emBytes(l)] : []))
    .find((l) => l.subarray(0, pedaco.length).equals(pedaco) && !temLinha(conteudo, l));
  if (!inteira) throw infra(`${arquivo} termina numa linha cortada que nenhum estado tem inteira`);
  appendFileSync(arquivo, inteira.subarray(pedaco.length), { flush: true });
}

/** A trilha é de todas as tarefas, e a trava de cada uma não a protege. */
const naVezDaTrilha = (raiz: string, fn: () => void): void => naVez(join(pastaDaTrilha(raiz), 'trilha'), fn);

/** Completa a linha que outra gravação, desta ou de outra tarefa, deixou cortada: com ela ninguém lê a trilha. */
export function completarTrilha(raiz: string): void {
  const cortados = () => meses(raiz).map((n) => join(pastaDaTrilha(raiz), n)).filter((a) => cortada(readFileSync(a)).length > 0);
  if (cortados().length > 0) naVezDaTrilha(raiz, () => cortados().forEach((a) => completar(raiz, a)));
}

/**
 * A linha que já está lá, idêntica até o milissegundo, é a mesma gravação sendo repetida: não entra outra vez. Só volta
 * com a linha no disco (`flush`, o fsync), porque quem chama tira em seguida a cópia dela do estado. Vale também para a
 * que já estava lá: quem a escreveu pode ter morrido antes do fsync.
 */
export function acrescentar(raiz: string, linha: LinhaAuditoria): void {
  const valida = LinhaAuditoria.parse(linha);
  const arquivo = arquivoDe(raiz, valida);
  naVezDaTrilha(raiz, () => {
    if (existsSync(arquivo)) completar(raiz, arquivo);
    else apagarVelhos(raiz, new Date(valida.ts));
    const jaEsta = existsSync(arquivo) && temLinha(readFileSync(arquivo), emBytes(valida));
    appendFileSync(arquivo, jaEsta ? '' : emBytes(valida), { flush: true });
  });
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

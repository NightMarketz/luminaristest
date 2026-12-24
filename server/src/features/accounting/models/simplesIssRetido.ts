/**
 * RETENCOES-FONTE item 25 (P1, dono 24/12/2026): receita do mês sobre a qual houve retenção de ISS (LC 123 art. 18 § 4º-A II),
 * para preencher a segregação do Simples. PURO.
 *
 * Só soma o caso direto: nota válida, venda sem parceria, devolução ou estorno, na competência da receita ou, no caixa, na do
 * recebimento. O resto volta em `conferir`, fora da soma: não tirar o ISS por engano é o lado seguro.
 */
export interface NotaIssRetido {
  id: string;
  saleId: string;
  numero: string | null;
  dCompet: string;
  /** vServ − desconto incondicionado. */
  valorCents: bigint;
}
export interface LinhaReceita {
  saleId: string;
  competencia: string;
  dia: string;
  natureza: string;
  tipo: string;
  receitaCents: bigint;
  parceriaContratoId: string | null;
}
export interface RecebimentoDoMes {
  saleId: string;
  valorCents: bigint;
  status: string;
}
export type MotivoConferir = 'sem_receita_no_mes' | 'cancelamento_ou_devolucao' | 'parceria' | 'virada_de_ano';
export interface NotaSomada {
  documentId: string;
  numero: string | null;
  valorCents: number;
}
export interface NotaConferir extends NotaSomada {
  motivo: MotivoConferir;
}
export interface ReceitaIssRetido {
  calculadoCents: number;
  /** Notas somadas em `calculadoCents`, com o valor de cada nota. */
  somadas: NotaSomada[];
  conferir: NotaConferir[];
}

const menor = (a: bigint, b: bigint) => (a < b ? a : b);

export function receitaIssRetidoDoMes(input: {
  competencia: string;
  regime: 'COMPETENCIA' | 'CAIXA';
  notas: readonly NotaIssRetido[];
  /** Todas as linhas das vendas das notas, de qualquer mês. */
  linhas: readonly LinhaReceita[];
  /** Só no caixa: os recebimentos do mês e os estornados nele. */
  recebimentos: readonly RecebimentoDoMes[];
}): ReceitaIssRetido {
  const porVenda = new Map<string, NotaIssRetido[]>();
  for (const n of input.notas) porVenda.set(n.saleId, [...(porVenda.get(n.saleId) ?? []), n]);

  let total = 0n;
  const somadas: NotaSomada[] = [];
  const conferir: NotaConferir[] = [];
  for (const [saleId, notas] of porVenda) {
    const linhas = input.linhas.filter((l) => l.saleId === saleId);
    const r = daVenda(notas, linhas, input.recebimentos.filter((x) => x.saleId === saleId), input);
    const vistas = notas.map((n) => ({ documentId: n.id, numero: n.numero, valorCents: Number(n.valorCents) }));
    if (typeof r === 'string') {
      conferir.push(...vistas.map((v) => ({ ...v, motivo: r })));
    } else {
      total += r;
      somadas.push(...vistas);
    }
  }
  return { calculadoCents: Number(total), somadas, conferir };
}

function daVenda(
  notas: readonly NotaIssRetido[],
  linhas: readonly LinhaReceita[],
  recebimentos: readonly RecebimentoDoMes[],
  { competencia, regime }: { competencia: string; regime: 'COMPETENCIA' | 'CAIXA' },
): bigint | MotivoConferir {
  if (linhas.some((l) => l.tipo !== 'VENDA') || recebimentos.some((r) => r.status !== 'ACTIVE')) return 'cancelamento_ou_devolucao';
  if (linhas.some((l) => l.parceriaContratoId)) return 'parceria';
  const soma = (ls: readonly LinhaReceita[]) => ls.reduce((s, l) => s + l.receitaCents, 0n);
  const servico = linhas.filter((l) => l.natureza === 'SERVICO');
  const retido = notas.reduce((s, n) => s + n.valorCents, 0n);

  if (regime === 'COMPETENCIA') {
    const noMes = soma(servico.filter((l) => l.competencia === competencia));
    return noMes > 0n ? menor(retido, noMes) : 'sem_receita_no_mes';
  }
  const venda = soma(linhas);
  if (venda <= 0n || soma(servico) <= 0n) return 'sem_receita_no_mes';
  // Receita de um ano recebida em outro: depende do regime de cada ano e está aberto com o contador (virada de 12/2026).
  if (linhas.some((l) => l.dia.slice(0, 4) !== competencia.slice(0, 4))) return 'virada_de_ano';
  const recebido = menor(recebimentos.reduce((s, r) => s + r.valorCents, 0n), venda);
  return (menor(retido, soma(servico)) * recebido) / venda;
}

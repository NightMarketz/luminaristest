import { guardEntriesToUndo, planOpeningCoverage, type CoverageStep, type CoveringAdjustment, type StockAccountEntry } from '../openingOverlapPlan';

const BALANCO = 'ACCOUNTING_OPENING_BALANCE_IMPORT';
const OVERLAP = 'inventory.opening_overlap';
const UNCOVERED = 'inventory.opening_uncovered';
const ajuste = (id: string, valueCents: number, coveredCents = 0, over: Partial<CoveringAdjustment> = {}): CoveringAdjustment => ({ id, applied: true, occurredOn: '2026-10-15', valueCents, coveredCents, ...over });
const lancamento = (sourceType: string, sourceId: string, netCents: number, date = '2026-10-15', reversedOn: string | null = null): StockAccountEntry => ({ id: `${sourceType}/${sourceId}`, sourceType, sourceId, date, netCents, live: !reversedOn, reversedOn });
const post = (adjustmentId: string, sourceType: string, numero: number, cents: number, date: string) => ({ action: 'post', adjustmentId, sourceType, sourceId: `${adjustmentId}:${numero}`, cents, date });

describe('planOpeningCoverage', () => {
  it('falta cobertura: do ajuste mais antigo ao mais novo, até o valor de cada um, na data mais nova entre o ajuste e o balanço', () => {
    const ajustes = [ajuste('a', 100, 40), ajuste('b', 500, 0, { applied: false }), ajuste('c', 80, 0, { occurredOn: '2026-12-01' }), ajuste('d', 50)];
    const balancos = [lancamento(BALANCO, 'x', 100), lancamento(BALANCO, 'y', 70, '2026-11-20'), lancamento(BALANCO, 'sem estoque', 0, '2026-12-31')];
    expect(planOpeningCoverage(ajustes, balancos)).toEqual([post('a', OVERLAP, 1, 60, '2026-11-20'), post('c', OVERLAP, 1, 70, '2026-12-01')]);
  });

  it('sobra cobertura: estorna as compensações da mais nova à mais antiga só até caber, e o que ainda sobra vira descoberto do ajuste mais novo ao mais antigo', () => {
    const guardas = [lancamento(OVERLAP, 'a:1', -60), lancamento(OVERLAP, 'b:1', -30, '2026-11-25'), lancamento(OVERLAP, 'c:1', -10, '2026-10-16', '2026-10-17')];
    const ajustes = [ajuste('a', 100, 40), ajuste('b', 80), ajuste('c', 70, 70)];
    const estorno = (sourceId: string, date: string) => ({ action: 'reverse', adjustmentId: sourceId[0], entryId: `${OVERLAP}/${sourceId}`, date });
    const caiu = (vivo: number) => [lancamento(BALANCO, 'x', vivo), lancamento(BALANCO, 'y', 200 - vivo, '2026-10-15', '2026-11-20'), ...guardas];
    expect(planOpeningCoverage(ajustes, caiu(200))).toEqual([]);
    expect(planOpeningCoverage(ajustes, caiu(180))).toEqual([estorno('b:1', '2026-11-25')]);
    expect(planOpeningCoverage(ajustes, caiu(30))).toEqual([estorno('b:1', '2026-11-25'), estorno('a:1', '2026-11-20'), post('c', UNCOVERED, 1, 70, '2026-11-20'), post('a', UNCOVERED, 1, 10, '2026-11-20')]);
  });

  it('o número segue o maior já usado, estornado ou não, por tipo de lançamento', () => {
    const usados = [lancamento(OVERLAP, 'a:1', -50, '2026-10-15', '2026-10-16'), lancamento(OVERLAP, 'a:9', -50, '2026-10-15', '2026-10-17'), lancamento(OVERLAP, 'a:10', -50, '2026-10-15', '2026-10-18')];
    expect(planOpeningCoverage([ajuste('a', 50)], [...usados, lancamento(BALANCO, 'x', 50)])).toEqual([post('a', OVERLAP, 11, 50, '2026-10-15')]);
    expect(planOpeningCoverage([ajuste('a', 50, 50)], usados)).toEqual([post('a', UNCOVERED, 1, 50, '2026-10-15')]);
  });

  it('balanço com estoque credor conta como zero: não descobre além do que cobriu', () => {
    expect(planOpeningCoverage([ajuste('a', 50, 20)], [lancamento(BALANCO, 'x', -300)])).toEqual([post('a', UNCOVERED, 1, 20, '2026-10-15')]);
  });

  /** Ordens cruzadas sorteadas (semente fixa): importar, estornar e refazer o balanço, carregar, estornar a carga, com ajustes parados no caminho. */
  it('em qualquer ordem o mesmo centavo não conta duas vezes nem deixa de contar, e a segunda passada não tem o que fazer', () => {
    let semente = 20261223;
    const sorteio = (n: number) => (semente = (semente * 48_271) % 2_147_483_647) % n;
    let estornos = 0;
    for (let rodada = 0; rodada < 300; rodada++) {
      let ajustes: CoveringAdjustment[] = [];
      const razao: StockAccountEntry[] = [];
      const vivos = (tipo: string, id = '') => razao.filter((e) => e.live && e.sourceType === tipo && e.sourceId.startsWith(id));
      const soma = (es: StockAccountEntry[]) => es.reduce((t, e) => t + e.netCents, 0);
      const cobertura = (a: CoveringAdjustment) => a.coveredCents - soma(vivos(OVERLAP, `${a.id}:`)) - soma(vivos(UNCOVERED, `${a.id}:`));
      const importado = () => Math.max(0, soma(vivos(BALANCO)));
      const coberto = () => ajustes.reduce((t, a) => t + cobertura(a), 0);
      const naFaixa = () => ajustes.forEach((a) => expect(cobertura(a) >= 0 && cobertura(a) <= a.valueCents).toBe(true));
      const estornar = (e: StockAccountEntry) => Object.assign(e, { live: false, reversedOn: '2026-10-20' });
      const executar = (passo: CoverageStep) => {
        if (passo.action === 'reverse') estornar(razao.find((e) => e.id === passo.entryId)!);
        else {
          const { sourceType, sourceId, cents } = passo;
          // Como o `@@unique` do lançamento: chave repetida, mesmo a de um estornado, acha o que existe e não lança nada.
          const existe = razao.some((e) => e.sourceType === sourceType && e.sourceId === sourceId);
          if (!existe) razao.push(lancamento(sourceType, sourceId, sourceType === OVERLAP ? -cents : cents));
        }
        naFaixa();
      };
      const passar = (parado?: string) => {
        let passos = 0;
        for (let passo; (passo = planOpeningCoverage(ajustes, razao).find((p) => p.adjustmentId !== parado)); ) {
          if ((passos += 1) > 100) throw new Error('a guarda não termina: repete o mesmo passo');
          executar(passo);
        }
      };
      for (let i = 0; i < 12; i++) {
        const acao = sorteio(5);
        if (acao <= 1) {
          const valueCents = 1 + sorteio(200);
          ajustes.push(ajuste(`a${i}`, valueCents, Math.min(valueCents, Math.max(0, importado() - coberto()))));
        } else if (acao === 2) razao.push(lancamento(BALANCO, `x${i}`, sorteio(400) - 40));
        else if (acao === 3 && vivos(BALANCO).length > 0) estornar(vivos(BALANCO)[0]);
        else if (acao === 4 && ajustes.length > 0) {
          const { id } = ajustes[sorteio(ajustes.length)];
          for (const e of guardEntriesToUndo(razao, id)) {
            estornar(e);
            estornos += 1;
            naFaixa();
          }
          ajustes = ajustes.filter((a) => a.id !== id);
        }
        if (sorteio(3) === 0) passar(ajustes[0]?.id);
        else if (sorteio(3) > 0) passar();
      }
      passar();
      expect(coberto()).toBe(Math.min(importado(), ajustes.reduce((t, a) => t + a.valueCents, 0)));
      expect(planOpeningCoverage(ajustes, razao)).toEqual([]);
      expect([...vivos(OVERLAP), ...vivos(UNCOVERED)].every((e) => ajustes.some((a) => e.sourceId.startsWith(`${a.id}:`)))).toBe(true);
    }
    expect(estornos).toBeGreaterThan(100);
  });
});

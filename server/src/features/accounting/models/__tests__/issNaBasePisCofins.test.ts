/** L-20261225-171717-61f8 (dono, questionário, 25/12/2026: "Excluir o ISS já") — quanto ISS as NFS-e do mês tiram da base do PIS/Cofins. */
import { issDasNotasDoMes, type NotaComIss } from '../issNaBasePisCofins';

const nota = (over: Partial<NotaComIss> = {}): NotaComIss => ({ vServCents: 100_000n, vIssCents: 5_000n, issRetido: false, pacoteVendido: false, ...over });
const mes = { receitaServicoCents: 100_000n, retidoJaSaiuDaReceita: false };

describe('issDasNotasDoMes', () => {
  it('soma o ISS próprio e o retido das notas do mês, sem aviso quando a receita está toda em nota', () => {
    expect(issDasNotasDoMes([nota(), nota({ issRetido: true, vIssCents: 2_000n })], { ...mes, receitaServicoCents: 200_000n })).toEqual({ issCents: 7_000n, avisos: [] });
  });

  it('nota sem o ISS no retorno soma zero e avisa: nunca se estima pela alíquota', () => {
    const r = issDasNotasDoMes([nota(), nota({ vIssCents: null })], { ...mes, receitaServicoCents: 200_000n });
    expect(r).toEqual({ issCents: 5_000n, avisos: [expect.stringMatching(/^1 NFS-e do mês sem o valor do ISS/)] });
  });

  it('receita de serviço sem nota do mês avisa quanto ficou com o ISS dentro da base', () => {
    const r = issDasNotasDoMes([nota()], { ...mes, receitaServicoCents: 150_000n });
    expect(r).toEqual({ issCents: 5_000n, avisos: [expect.stringMatching(/R\$\s500,00 de receita de serviço sem NFS-e/)] });
    expect(issDasNotasDoMes([], { ...mes, receitaServicoCents: 0n })).toEqual({ issCents: 0n, avisos: [] });
  });

  it('pacote vendido: a nota sai na venda e a receita no consumo, então o ISS dela não sai neste mês e o aviso diz o valor', () => {
    const r = issDasNotasDoMes([nota(), nota({ pacoteVendido: true, vIssCents: 9_000n })], mes);
    expect(r).toEqual({ issCents: 5_000n, avisos: [expect.stringMatching(/R\$\s90,00 de ISS de pacote vendido/)] });
  });

  it('ISS retido deduzido em conta da receita bruta já saiu da receita: não sai duas vezes', () => {
    const r = issDasNotasDoMes([nota(), nota({ issRetido: true, vIssCents: 2_000n })], { receitaServicoCents: 200_000n, retidoJaSaiuDaReceita: true });
    expect(r).toEqual({ issCents: 5_000n, avisos: [expect.stringMatching(/R\$\s20,00 de ISS retido/)] });
  });
});

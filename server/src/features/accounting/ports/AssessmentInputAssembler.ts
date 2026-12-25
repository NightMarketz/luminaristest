import type { Prisma } from '@prisma/client';
import type { AssembledInput, AssemblyMode } from '../models/assessmentInput';
import type { AccountingScope } from '../../platform/public/accountingScope.types';

/**
 * Porta do montador de entrada de apuração (centro; BE-INCR-EFICIENCIA-FISCAL-EMENDA-MONTADOR-UNICO §5.3, item 3 do PR-0;
 * F-MU-1 a).
 *
 * Um montador lê o que uma apuração precisa (razão, cadastro, parâmetros legais) e devolve a entrada pronta para a função pura,
 * com as premissas e os alertas. A rota de apuração (`ASSESSMENT`) e a simulação de regime (`HYPOTHESIS`) chamam o MESMO
 * montador: é o que faz a simulação ler a mesma entrada que a apuração lê.
 *
 * Só tipos do centro e o `Prisma.TransactionClient`. Os montadores do Brasil moram em `paises/br/services/montadores/` e
 * especializam esta porta com os tipos do país; ligados no `lib/factory.ts` (ADR-PAIS-NA-BORDA R3). O montador lê
 * repositórios e não checa policy: `assertRead`/`assertManage` ficam no serviço que o chama (§5.4).
 */
export interface AssemblyOptions<TRegime extends string = string> {
  mode: AssemblyMode;
  /** Só no `HYPOTHESIS`: o regime suposto. */
  regime?: TRegime;
  tx?: Prisma.TransactionClient;
}

// `{}` = "sem extra" (o default some na interseção do retorno); `object` não serve porque o extra pode ser interface.
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface AssessmentInputAssembler<TPeriod, TInput, TAlert = never, TExtra = {}, TRegime extends string = string> {
  assemble(
    scope: AccountingScope,
    period: TPeriod,
    opts: AssemblyOptions<TRegime>,
  ): Promise<AssembledInput<TInput, TAlert> & TExtra>;
}

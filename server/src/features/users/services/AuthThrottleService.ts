import type { IAuthThrottleRepository } from '../repositories/IAuthThrottleRepository';

const HOUR_MS = 60 * 60 * 1000;
/** Janelas de contador com mais que isto são apagadas pela purga diária. */
const RETENTION_MS = 24 * HOUR_MS;

/**
 * Contador de tentativas por janela de hora cheia em UTC (BE-INCR-RECUPERAR-SENHA, item 18). Soma **antes** de conferir:
 * a tentativa recusada também conta.
 */
export class AuthThrottleService {
  constructor(private readonly repository: IAuthThrottleRepository) {}

  /** `true`: dentro do limite. */
  public async hit(key: string, limit: number, now: Date): Promise<boolean> {
    const windowStart = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS);
    return (await this.repository.increment(key, windowStart)) <= limit;
  }

  /**
   * Tentativas nas 24 janelas de hora mais recentes, contando a atual: é o que a purga preserva. Ler depois do `hit`,
   * para que pedidos em paralelo errem para menos, nunca para mais.
   */
  public async countLastDay(key: string, now: Date): Promise<number> {
    return this.repository.sumAfter(key, new Date(now.getTime() - RETENTION_MS));
  }

  /** Apaga as janelas começadas há mais de 24 h. Devolve quantas. */
  public async purge(now: Date): Promise<number> {
    return this.repository.deleteBefore(new Date(now.getTime() - RETENTION_MS));
  }
}

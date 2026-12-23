export interface IAuthThrottleRepository {
  /** Soma um à janela e devolve a contagem depois da soma, numa instrução só. */
  increment(key: string, windowStart: Date): Promise<number>;
  deleteBefore(windowStartedBefore: Date): Promise<number>;
}

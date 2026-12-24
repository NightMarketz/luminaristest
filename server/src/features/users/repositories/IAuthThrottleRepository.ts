export interface IAuthThrottleRepository {
  /** Soma um à janela e devolve a contagem depois da soma, numa instrução só. */
  increment(key: string, windowStart: Date): Promise<number>;
  /** Soma das janelas da chave começadas **depois** de `after`. */
  sumAfter(key: string, after: Date): Promise<number>;
  deleteBefore(windowStartedBefore: Date): Promise<number>;
}

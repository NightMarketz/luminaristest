/** Saídas do motor (BRIEF §4.2): 1 infra, 2 uso errado, 3 guarda recusou, 4 limite. */
export type CodigoDeErro = 1 | 2 | 3 | 4;

export class ErroDoMotor extends Error {
  readonly codigo: CodigoDeErro;
  constructor(codigo: CodigoDeErro, motivo: string) {
    super(motivo);
    this.codigo = codigo;
  }
}

export const infra = (motivo: string): ErroDoMotor => new ErroDoMotor(1, motivo);
export const uso = (motivo: string): ErroDoMotor => new ErroDoMotor(2, motivo);
export const guarda = (motivo: string): ErroDoMotor => new ErroDoMotor(3, motivo);

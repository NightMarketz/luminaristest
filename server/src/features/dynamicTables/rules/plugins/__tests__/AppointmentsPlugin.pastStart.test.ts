/**
 * L-20261222-145155-f31e: "não é permitido agendar no passado" vale para quem leva o início ao passado,
 * não para quem conclui ou edita um agendamento que já começou.
 */
import { AppointmentsPlugin } from '../AppointmentsPlugin';
import type { RuleContext } from '../../RuleTypes';

const before = {
  id: 'a1',
  startAt: '2026-01-10T10:00:00.000Z',
  endAt: '2026-01-10T11:00:00.000Z',
  customerId: 'c1',
  status: 'Confirmed',
};

const run = (after: Record<string, unknown>) =>
  AppointmentsPlugin.beforeUpdate!({ before, after: { ...before, ...after }, isSystem: false } as unknown as RuleContext);

describe('AppointmentsPlugin — início no passado no update', () => {
  it('deixa concluir e editar a observação de agendamento já iniciado', async () => {
    await expect(Promise.resolve(run({ status: 'Completed', notes: 'ok' }))).resolves.toBeUndefined();
  });

  it('aceita o mesmo início reenviado como Date', async () => {
    await expect(Promise.resolve(run({ startAt: new Date(before.startAt) }))).resolves.toBeUndefined();
  });

  it('recusa mudar o início para outro momento no passado', async () => {
    await expect(Promise.resolve(run({ startAt: '2026-01-09T10:00:00.000Z' }))).rejects.toThrow('agendar no passado');
  });

  it('segue recusando criação no passado', async () => {
    const create = AppointmentsPlugin.beforeCreate!({ after: before, isSystem: false } as unknown as RuleContext);
    await expect(Promise.resolve(create)).rejects.toThrow('agendar no passado');
  });
});

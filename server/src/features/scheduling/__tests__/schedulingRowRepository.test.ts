import { SchedulingRowRepository } from '../repositories/SchedulingRowRepository';

/** L-20261127-123834-49be — padrão de funcionário apagado não traz o funcionário de volta à escala da unidade. */
describe('employeesOfUnit', () => {
  const schedule = (id: string, employeeId: string) => ({
    id,
    data: { employeeId, unitId: 'u1', cycleLengthDays: 7, cycleAnchorDate: '2024-01-01', validFrom: '2024-01-01', origin: 'DECLARED' },
  });
  const rows: Record<string, Array<{ id: string; data: unknown }>> = {
    employees: [{ id: 'daqui', data: {} }],
    schedules: [schedule('s1', 'daqui'), schedule('s2', 'de-outra'), schedule('s3', 'apagado')],
  };
  const repo = new SchedulingRowRepository({
    findTableByInternalName: async (_owner, internalName) => ({ id: internalName }),
    findRowsByFieldValue: async (tableId) => rows[tableId] ?? [],
    findDataById: async () => null,
    existsByIdInTable: async (dataId) => dataId !== 'apagado',
    findUnitRowState: async () => 'live',
  });

  it('cadastrados na unidade mais os que têm padrão nela e ainda existem', async () => {
    await expect(repo.employeesOfUnit('dono', 'u1')).resolves.toEqual(['daqui', 'de-outra']);
  });
});

import { systemOwnerContext } from '../systemOwnerContext';

describe('systemOwnerContext', () => {
  it('é o dono dos próprios dados: posse igual à pessoa, sem restrição de papel', () => {
    expect(systemOwnerContext('dono-1')).toEqual({
      id: 'dono-1',
      userId: 'dono-1',
      tenantUserId: 'dono-1',
      actorKind: 'OWNER',
      access: null,
    });
  });
});

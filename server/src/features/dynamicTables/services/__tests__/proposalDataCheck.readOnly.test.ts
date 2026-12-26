import { proposalDataIssue } from '../proposalDataCheck';

const SCHEMA = {
  fields: [
    { name: 'title', label: 'Título', type: 'string', required: true },
    { name: 'closedAt', label: 'Fechada em', type: 'string', required: false, readOnly: true },
  ],
};

// L-20261127-005026-eb36: a proposta de criação que a confirmação recusaria é recusada já ao ser proposta.
describe('proposta de criação com campo só de leitura', () => {
  it('é recusada citando o campo', () => {
    expect(proposalDataIssue({ title: 'a', closedAt: 'x' }, SCHEMA, false, 'T')).toContain('closedAt');
  });

  it('sem o campo passa', () => {
    expect(proposalDataIssue({ title: 'a' }, SCHEMA, false, 'T')).toBeNull();
  });
});

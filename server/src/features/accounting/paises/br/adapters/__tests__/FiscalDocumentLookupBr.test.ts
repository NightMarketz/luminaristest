import { resolveAccountingScopeInternal } from '../../../../../platform/public/resolveAccountingScopeInternal';
import { FiscalDocumentLookupBr } from '../FiscalDocumentLookupBr';

const scope = resolveAccountingScopeInternal({ userId: 'pj' }, 'un-1');

function montar({ documento = null, tentativa = null }: { documento?: object | null; tentativa?: object | null } = {}) {
  const repo = { findById: jest.fn(async () => documento), findAttemptById: jest.fn(async () => tentativa) };
  return { repo, lookup: new FiscalDocumentLookupBr(repo as never) };
}

describe('FiscalDocumentLookupBr (porta FiscalDocumentLookup do BR = nota em fiscal_documents)', () => {
  it('documento no escopo ⇒ true; a tentativa não é consultada', async () => {
    const { repo, lookup } = montar({ documento: { id: 'fd-1' } });
    await expect(lookup.documentExists(scope, 'fd-1')).resolves.toBe(true);
    expect(repo.findById).toHaveBeenCalledWith(scope, 'fd-1');
    expect(repo.findAttemptById).not.toHaveBeenCalled();
  });

  it('tentativa no escopo ⇒ true; o documento não é consultado', async () => {
    const { repo, lookup } = montar({ tentativa: { id: 'fda-1' } });
    await expect(lookup.attemptExists(scope, 'fda-1')).resolves.toBe(true);
    expect(repo.findAttemptById).toHaveBeenCalledWith(scope, 'fda-1');
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it('inexistente ou de outro escopo ⇒ false nos dois', async () => {
    const { lookup } = montar();
    await expect(lookup.documentExists(scope, 'x')).resolves.toBe(false);
    await expect(lookup.attemptExists(scope, 'x')).resolves.toBe(false);
  });
});

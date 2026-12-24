/** Soma dos catálogos de eventos da trilha (PAIS-NA-BORDA F2, item 14 e critério 3). */
import { AUDIT_EVENT_CATALOG } from '../../../../../lib/factory';
import { composeAuditCatalog } from '../composeAuditCatalog';

const a = { owner: 'accounting', events: { 'entry.posted': { keys: ['id', 'description'], freeText: ['description'] } } };
const b = { owner: 'dp', events: { 'dp.vinculo.created': { keys: ['vinculoId'] } } };

describe('composeAuditCatalog', () => {
  it('soma os catálogos sem mudar nenhum evento', () => {
    expect(composeAuditCatalog([a, b])).toEqual({ ...a.events, ...b.events });
  });

  it('compor duas vezes dá o mesmo catálogo', () => {
    expect(composeAuditCatalog([a, b])).toEqual(composeAuditCatalog([a, b]));
  });

  it('evento em dois catálogos lança DUPLICATE_AUDIT_EVENT com o evento e os dois donos', () => {
    const repetido = { owner: 'dp', events: { 'entry.posted': { keys: ['id'] } } };
    expect(() => composeAuditCatalog([a, b, repetido])).toThrow(
      expect.objectContaining({
        code: 'DUPLICATE_AUDIT_EVENT',
        eventType: 'entry.posted',
        owners: ['accounting', 'dp'],
        message: "DUPLICATE_AUDIT_EVENT: o evento 'entry.posted' está em dois catálogos de auditoria (accounting, dp).",
      }),
    );
  });

  it('declaração idêntica também é repetição: o evento tem um dono só', () => {
    expect(() => composeAuditCatalog([a, { owner: 'accounting/paises/br', events: a.events }])).toThrow(/accounting, accounting\/paises\/br/);
  });
});

describe('AUDIT_EVENT_CATALOG (a soma do lib/factory)', () => {
  it('tem eventos do centro e da borda de cada domínio', () => {
    for (const evento of [
      'entry.posted',
      'dfe.authorized',
      'dp.vinculo.created',
      'dp.repis_certificado.created',
      'binding.compiled',
      'kit.installed',
      'legal_parameter.published',
      'teammate.alcada_changed',
      'tenant.role.upserted',
      'recovery_phone.set',
    ]) {
      expect(AUDIT_EVENT_CATALOG).toHaveProperty([evento]);
    }
  });
});

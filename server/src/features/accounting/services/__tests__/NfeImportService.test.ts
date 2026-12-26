import { readFileSync } from 'fs';
import { join } from 'path';
import { NfeImportService } from '../NfeImportService';
import { ForbiddenError, ValidationError } from '../../../../lib/errors';
import { resolveAccountingScopeInternal } from '../../../platform/public/resolveAccountingScopeInternal';
import type { CreatePayableInput } from '../../dtos/PayableDto';
import type { ImportNfePurchaseInput } from '../../dtos/NfeDto';
import type { Payable } from 'generated/prisma';
import { signNfeForTest } from '@test/helpers/nfeSignature';

import { legalParamsSemente } from '@test/helpers/legalParams';
const scope = resolveAccountingScopeInternal({ userId: 'owner-1' }, 'unit-1');

// The multi-item COMPRA fixture (F0-3). Values were chosen so desconto+frete+IPI do NOT divide exact
// across the 3 itens → exercises the rateio residue (Gate 1). Parsed by the REAL lib/nfe.ts here.
const PURCHASE_XML = readFileSync(
  join(__dirname, '../../../../lib/__tests__/fixtures/nfe/purchase-multi-item.SYNTHETIC.xml'),
  'utf8',
);

// Fixture facts (from the XML totals, §5 cost D3):
//   vProd 183.33, vDesc 10.00, vFrete 15.00, vIPI 5.00, vST 0, vOutro 0 → custo = 18333−1000+1500+500 = 19333
//   (vICMS 33.00 is NOT subtracted — the named ALTO risk). vNF = 193.33 = 19333 → ties out.
const CHAVE = '35250712345678000195550010000000011000000012';
const CUSTO_TOTAL = 19333;

/** cProd → productRef mappings covering all 3 fixture itens (D6). */
const FULL_MAPPINGS: ImportNfePurchaseInput['itemMappings'] = [
  { cProd: 'SHAMP-500', productRef: 'prod-shamp' },
  { cProd: 'COND-500', productRef: 'prod-cond' },
  { cProd: 'MASC-300', productRef: 'prod-masc' },
];

function payableRow(over: Partial<Payable> = {}): Payable {
  return {
    id: 'pay-nfe-1', userId: 'owner-1', unitId: 'unit-1', supplierName: 'ACME', supplierRef: null,
    counterpartyId: null, documentNumber: CHAVE, description: 'NF-e', issueDate: new Date('2025-07-10'),
    dueDate: new Date('2025-07-10'), amountCents: CUSTO_TOTAL, expenseAccountId: null,
    inventoryProductRef: null, inventoryQty: null, inventoryMultiItem: true,
    status: 'OPEN', createdById: 'owner-1', cancelledById: null, cancelReason: null,
    createdAt: new Date(), updatedAt: new Date(), deletedAt: null, ...over,
  } as Payable;
}

interface Opts {
  canManage?: boolean;
  counterparty?: { id: string; userId: string; unitId: string; type: string } | null;
  /** Successive createPayable behaviours: 'ok' resolves, 'dup' throws the @@unique ValidationError. */
  createResults?: Array<'ok' | 'dup'>;
  /** X6: perfil fiscal do escopo; `null` = ausente (F-X6-6 a → 400). Default neutro: não-contribuinte, CUMULATIVO. */
  profile?: Partial<FiscalProfileStub> | null;
  /** IBS-CBS-2027 PR-3: fotografia de parâmetros legais (default = semente). */
  legalParams?: { fotografia: (t: readonly string[]) => Promise<unknown[]> };
}

interface FiscalProfileStub {
  icmsContribuinte: boolean;
  pisCofinsRegime: 'SIMPLES' | 'CUMULATIVO' | 'NAO_CUMULATIVO';
  pisCofinsCreditExcludesIcms: boolean;
  pisCofinsCreditIncludesIpi: boolean;
  pisCofinsCreditFromSimplesSupplier: boolean;
  icmsRecuperavelAccountId: string | null;
  pisCofinsRecuperavelAccountId: string | null;
  insumoExpenseAccountId: string | null;
  // IBS-CBS-2027 PR-3 (item 14)
  regimeTributario?: 'SIMPLES' | 'PRESUMIDO' | 'REAL';
  ibsRecuperarAccountId?: string | null;
  cbsRecuperarAccountId?: string | null;
}
const NEUTRAL_PROFILE: FiscalProfileStub = {
  icmsContribuinte: false, pisCofinsRegime: 'CUMULATIVO', pisCofinsCreditExcludesIcms: true, pisCofinsCreditIncludesIpi: false,
  pisCofinsCreditFromSimplesSupplier: false, icmsRecuperavelAccountId: null, pisCofinsRecuperavelAccountId: null,
  insumoExpenseAccountId: null,
};

function build(opts: Opts = {}) {
  const createResults = [...(opts.createResults ?? ['ok'])];
  const createPayable = jest.fn(async (_s: unknown, input: CreatePayableInput) => {
    const r = createResults.length ? createResults.shift()! : 'ok';
    if (r === 'dup') {
      throw new ValidationError('Já existe uma conta a pagar em aberto para este fornecedor e documento.');
    }
    return payableRow({ documentNumber: input.documentNumber ?? CHAVE, amountCents: BigInt(input.amountCents) });
  });
  const payableService = { createPayable };

  const defaultCp = { id: 'cp-sup', userId: 'owner-1', unitId: 'unit-1', type: 'SUPPLIER' };
  const counterpartyRepo = {
    findById: jest.fn(async () => (opts.counterparty === undefined ? defaultCp : opts.counterparty)),
  };
  const policy = { canManagePayable: () => opts.canManage ?? true };

  const fiscalProfile = {
    requireCostRegime: jest.fn(async () => {
      if (opts.profile === null) {
        throw new ValidationError('fiscal_profile_missing: perfil fiscal da unidade não cadastrado');
      }
      return { regimeTributario: 'PRESUMIDO', ibsRecuperarAccountId: null, cbsRecuperarAccountId: null, ...NEUTRAL_PROFILE, ...(opts.profile ?? {}) };
    }),
  };
  const service = new NfeImportService(
    payableService as never,
    counterpartyRepo as never,
    policy as never,
    fiscalProfile as never,
    { findManyByProductRefs: async () => [] } as never, (opts.legalParams ?? legalParamsSemente) as never,
  );
  return { service, createPayable, counterpartyRepo };
}

function dto(over: Partial<ImportNfePurchaseInput> = {}): ImportNfePurchaseInput {
  return { unitId: 'unit-1', itemMappings: FULL_MAPPINGS, ...over };
}

/**
 * A minimal authorized NF-e built INLINE. Deliberately NOT a new file under `lib/__tests__/fixtures/nfe`
 * — that directory is the F0-3 merge gate (`nfe-fixture-provenance.test.ts` scans it), so a throwaway
 * arithmetic vehicle does not belong there. Only the tags `parseNfe` reads are emitted. Signed with the
 * test key (SIG-NFE, F-SIG-4 b) — `parseNfe` verifies the XMLDSig before anything else.
 */
function inlineNfe(
  items: Array<{ cProd: string; xProd: string; qCom: string; vProd: string; indTot?: string; cfop?: string; ncm?: string; ibsCbs?: { vIBS: string; vCBS: string } }>,
  totals: { vProd: string; vFrete?: string; vSeg?: string; vDesc?: string; vIPI?: string; vNF: string; dhEmi?: string; vNFTot?: string },
): string {
  const chave = '35250712345678000195550010000000021000000028';
  const dets = items
    .map(
      (it, i) => `      <det nItem="${i + 1}">
        <prod>
          <cProd>${it.cProd}</cProd>
          <xProd>${it.xProd}</xProd>
          ${it.ncm ? `<NCM>${it.ncm}</NCM>` : ''}
          ${it.cfop ? `<CFOP>${it.cfop}</CFOP>` : ''}
          <uCom>UN</uCom>
          <qCom>${it.qCom}</qCom>
          <vUnCom>1.0000000000</vUnCom>
          <vProd>${it.vProd}</vProd>
          <indTot>${it.indTot ?? '1'}</indTot>
        </prod>${
          it.ibsCbs
            ? `
        <imposto><IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS><vBC>${it.vProd}</vBC><vIBS>${it.ibsCbs.vIBS}</vIBS><gCBS><pCBS>8.8000</pCBS><vCBS>${it.ibsCbs.vCBS}</vCBS></gCBS></gIBSCBS></IBSCBS></imposto>`
            : ''
        }
      </det>`,
    )
    .join('\n');
  return signNfeForTest(`<?xml version="1.0" encoding="UTF-8"?>
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00">
  <NFe>
    <infNFe Id="NFe${chave}" versao="4.00">
      <ide>
        <natOp>COMPRA</natOp><mod>55</mod><serie>1</serie><nNF>2</nNF>
        <dhEmi>${totals.dhEmi ?? '2025-07-11'}T09:30:00-03:00</dhEmi><tpNF>1</tpNF><tpAmb>1</tpAmb>
      </ide>
      <emit><CNPJ>12345678000195</CNPJ><xNome>FORNECEDOR EXEMPLO LTDA</xNome></emit>
      <dest><CNPJ>98765432000198</CNPJ><xNome>SALAO EXEMPLO LTDA</xNome></dest>
${dets}
      <total>
        <ICMSTot>
          <vProd>${totals.vProd}</vProd>
          <vFrete>${totals.vFrete ?? '0.00'}</vFrete>
          <vDesc>${totals.vDesc ?? '0.00'}</vDesc>
          <vIPI>${totals.vIPI ?? '0.00'}</vIPI>
          <vST>0.00</vST><vSeg>${totals.vSeg ?? '0.00'}</vSeg><vOutro>0.00</vOutro><vICMS>0.00</vICMS>
          <vNF>${totals.vNF}</vNF>
        </ICMSTot>${totals.vNFTot ? `<vNFTot>${totals.vNFTot}</vNFTot>` : ''}
      </total>
    </infNFe>
  </NFe>
  <protNFe versao="4.00">
    <infProt>
      <chNFe>${chave}</chNFe><dhRecbto>2025-07-11T09:31:12-03:00</dhRecbto>
      <nProt>135250000000025</nProt><cStat>100</cStat>
    </infProt>
  </protNFe>
</nfeProc>`);
}

describe('NfeImportService.importPurchase', () => {
  it('computes cost D3 and books ONE Payable with the note total (F-NFE7→a)', async () => {
    const { service, createPayable } = build();

    const { payable, ignoredItems } = await service.importPurchase(scope, PURCHASE_XML, dto());

    expect(createPayable).toHaveBeenCalledTimes(1);
    expect(ignoredItems).toEqual([]); // every fixture line has indTot=1 → nothing ignored
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    // Cost D3: vProd − vDesc + vFrete + vOutro + vIPI + vST (ICMS próprio NOT subtracted).
    expect(input.amountCents).toBe(CUSTO_TOTAL);
    // Multi-item shape: flag set, NO single-SKU columns, NO expense.
    expect(input.inventoryMultiItem).toBe(true);
    expect(input.inventoryProductRef).toBeUndefined();
    expect(input.inventoryQty).toBeUndefined();
    expect(input.expenseAccountId).toBeUndefined();
    expect(payable.id).toBe('pay-nfe-1');
  });

  it('rateia the header proportional to vProd with the residue on the last line → Σ === total (Gate 1)', async () => {
    const { service, createPayable } = build();

    await service.importPurchase(scope, PURCHASE_XML, dto());

    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    const items = input.inventoryItems!;
    expect(items).toHaveLength(3);
    // floor(19333·10000/18333)=10545 · floor(19333·5000/18333)=5272 · residue=19333−15817=3516
    expect(items.map((i) => i.valueCents)).toEqual([10545, 5272, 3516]);
    // Tie-out: the shares sum EXACTLY to the note total (no cent lost, no float).
    expect(items.reduce((a, i) => a + i.valueCents, 0)).toBe(CUSTO_TOTAL);
    // qCom → integer units per item, mapped productRef preserved (D6).
    expect(items.map((i) => i.qty)).toEqual([10, 5, 3]);
    expect(items.map((i) => i.productRef)).toEqual(['prod-shamp', 'prod-cond', 'prod-masc']);
  });

  it('keys idempotency on the access key: documentNumber === chaveAcesso (Gate 2, T7)', async () => {
    const { service, createPayable } = build();

    await service.importPurchase(scope, PURCHASE_XML, dto());

    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.documentNumber).toBe(CHAVE);
  });

  it('re-import trips the business key: createPayable rejects loud, NOT swallowed → still 1 Payable (Gate 2)', async () => {
    const { service, createPayable } = build({ createResults: ['ok', 'dup'] });

    await service.importPurchase(scope, PURCHASE_XML, dto()); // 1st import books the payable

    // 2nd import of the SAME note → @@unique(supplierName, documentNumber=chave) collides; the service
    // propagates the rejection instead of minting a second passivo/estoque (and never broad-catches it).
    await expect(service.importPurchase(scope, PURCHASE_XML, dto())).rejects.toThrow(ValidationError);
    expect(createPayable).toHaveBeenCalledTimes(2); // attempted twice; only the 1st succeeded
  });

  it('rejects an item with no operator mapping (D6) before any write', async () => {
    const { service, createPayable } = build();

    // Drop the mapping for MASC-300 → that note item is unmapped.
    const partial = dto({
      itemMappings: [
        { cProd: 'SHAMP-500', productRef: 'prod-shamp' },
        { cProd: 'COND-500', productRef: 'prod-cond' },
      ],
    });

    await expect(service.importPurchase(scope, PURCHASE_XML, partial)).rejects.toThrow(ValidationError);
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('D6: an operator-confirmed counterpartyId must be a live SUPPLIER of this unit', async () => {
    // Cross-tenant / archived id → findById returns null → reject.
    const missing = build({ counterparty: null });
    await expect(
      missing.service.importPurchase(scope, PURCHASE_XML, dto({ counterpartyId: 'cp-x' })),
    ).rejects.toThrow(ValidationError);
    expect(missing.createPayable).not.toHaveBeenCalled();

    // A CUSTOMER counterparty → reject (a compra links only a SUPPLIER).
    const customer = build({ counterparty: { id: 'cp-c', userId: 'owner-1', unitId: 'unit-1', type: 'CUSTOMER' } });
    await expect(
      customer.service.importPurchase(scope, PURCHASE_XML, dto({ counterpartyId: 'cp-c' })),
    ).rejects.toThrow(ValidationError);
  });

  it('passes a confirmed SUPPLIER counterpartyId through to createPayable', async () => {
    const { service, createPayable } = build(); // default counterparty = SUPPLIER cp-sup
    await service.importPurchase(scope, PURCHASE_XML, dto({ counterpartyId: 'cp-sup' }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.counterpartyId).toBe('cp-sup');
  });

  it('enforces the policy gate (canManagePayable)', async () => {
    const { service, createPayable } = build({ canManage: false });
    await expect(service.importPurchase(scope, PURCHASE_XML, dto())).rejects.toThrow(ForbiddenError);
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('propagates the parser gate (D5): a non-authorized note never reaches createPayable', async () => {
    const { service, createPayable } = build();
    // Flip cStat 100 → 110 (Uso Denegado): parseNfe rejects loud before any valuation.
    const denegada = PURCHASE_XML.replace('<cStat>100</cStat>', '<cStat>110</cStat>');
    await expect(service.importPurchase(scope, denegada, dto())).rejects.toThrow(ValidationError);
    expect(createPayable).not.toHaveBeenCalled();
  });
});

// ── vSeg (seguro) compõe o custo D3 (decisão E) ──────────────────────────────────────────────────
// Seguro é custo de aquisição e compõe o vNF. Sem ele o passivo nasceria menor que a nota e o
// pagamento full-balance quitaria a menos.
describe('NfeImportService.importPurchase — vSeg entra no custo D3 (decisão E)', () => {
  it('inclui o seguro no passivo: custo casa com vNF quando a nota tem vSeg', async () => {
    // vProd 100,00 + vFrete 10,00 + vSeg 5,00 = vNF 115,00. Sem vSeg o passivo daria 11000 (< nota).
    const xml = inlineNfe(
      [{ cProd: 'SEG-1', xProd: 'Item com seguro', qCom: '1', vProd: '100.00' }],
      { vProd: '100.00', vFrete: '10.00', vSeg: '5.00', vNF: '115.00' },
    );
    const { service, createPayable } = build();
    await service.importPurchase(
      scope, xml, dto({ itemMappings: [{ cProd: 'SEG-1', productRef: 'prod-seg' }] }),
    );
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    // 10000 (vProd) + 1000 (vFrete) + 500 (vSeg) = 11500 = vNF. Sem a correção (E) daria 11000.
    expect(input.amountCents).toBe(11500);
  });
});

// ── indTot='0' (MOC I17b, layout transcription §I17b) ────────────────────────────────────────────
// The tag was parsed but had ZERO consumers: a line that does NOT compose the note total was still
// receiving a share of the acquisition cost AND a stock inbound. It must be excluded from the rateio
// weight and from the subledger, and REPORTED (never a silent drop).
describe('NfeImportService.importPurchase — indTot=0 (item que não compõe o total)', () => {
  /** The fixture's 2nd item (COND-500, vProd 50.00) flipped to indTot=0. The header totals are left as
   *  they are: what is under test is what the ALLOCATION does with the flag. */
  const XML_INDTOT_0 = signNfeForTest(
    PURCHASE_XML.replace(/(<vProd>50\.00<\/vProd>\s*)<indTot>1<\/indTot>/, '$1<indTot>0</indTot>'),
  );

  it('exclui o item indTot=0 do rateio E do estoque, e o reporta no resultado', async () => {
    // Guard: the replace above really changed the document (else the test would pass vacuously).
    expect(XML_INDTOT_0).not.toBe(PURCHASE_XML);

    const { service, createPayable } = build();
    const { ignoredItems } = await service.importPurchase(scope, XML_INDTOT_0, dto());

    const items = createPayable.mock.calls[0][1].inventoryItems!;
    // Only the 2 costed lines reach the subledger — COND-500 has NO stock movement and NO cost.
    expect(items.map((i) => i.productRef)).toEqual(['prod-shamp', 'prod-masc']);
    expect(items.some((i) => i.productRef === 'prod-cond')).toBe(false);
    // Rateio over the REMAINING weight (10000 + 3333 = 13333): floor(19333·10000/13333)=14500, residue 4833.
    expect(items.map((i) => i.valueCents)).toEqual([14500, 4833]);
    // Tie-out survives the exclusion: Σ shares === the 1.1.6 debit.
    expect(items.reduce((a, i) => a + i.valueCents, 0)).toBe(CUSTO_TOTAL);
    // Reported, not swallowed.
    expect(ignoredItems).toEqual([
      { nItem: 2, cProd: 'COND-500', xProd: 'Condicionador Profissional 500ml', reason: 'indTot-0' },
    ]);
  });

  it('um item indTot=0 NÃO precisa de mapeamento (nunca chega ao estoque)', async () => {
    const { service, createPayable } = build();
    // Mapping for COND-500 dropped on purpose — the excluded line must not trip the D6 gate.
    const partial = dto({
      itemMappings: [
        { cProd: 'SHAMP-500', productRef: 'prod-shamp' },
        { cProd: 'MASC-300', productRef: 'prod-masc' },
      ],
    });
    await expect(service.importPurchase(scope, XML_INDTOT_0, partial)).resolves.toBeDefined();
    expect(createPayable).toHaveBeenCalledTimes(1);
  });

  it('rejeita loud uma nota em que TODOS os itens são indTot=0 (nada a custear)', async () => {
    const allZero = signNfeForTest(PURCHASE_XML.replace(/<indTot>1<\/indTot>/g, '<indTot>0</indTot>'));
    const { service, createPayable } = build();
    await expect(service.importPurchase(scope, allZero, dto())).rejects.toThrow(ValidationError);
    expect(createPayable).not.toHaveBeenCalled();
  });
});

// ── rateio arithmetic: the product must not cross the float boundary ─────────────────────────────
describe('NfeImportService.importPurchase — rateio em BigInt (sem fronteira de float)', () => {
  it('mantém o share EXATO quando custoTotal × vProd estoura 2^53', async () => {
    // custoTotal = 1 988 479 238 cents, item vProd = 251 629 936, Σ vProd = 503 259 872.
    // Exact:  (1988479238 × 251629936) / 503259872 = 994239619
    // Double: Math.floor((1988479238 * 251629936) / 503259872) = 994239618  ← one cent on the wrong SKU
    const xml = inlineNfe(
      [
        { cProd: 'BIG-1', xProd: 'Item grande 1', qCom: '1', vProd: '2516299.36' },
        { cProd: 'BIG-2', xProd: 'Item grande 2', qCom: '1', vProd: '2516299.36' },
      ],
      { vProd: '5032598.72', vFrete: '14852193.66', vNF: '19884792.38' },
    );
    // Sanity: the double path really is wrong for these numbers (else the test proves nothing).
    expect(Math.floor((1988479238 * 251629936) / 503259872)).toBe(994239618);

    const { service, createPayable } = build();
    await service.importPurchase(
      scope,
      xml,
      dto({
        itemMappings: [
          { cProd: 'BIG-1', productRef: 'prod-big-1' },
          { cProd: 'BIG-2', productRef: 'prod-big-2' },
        ],
      }),
    );

    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.amountCents).toBe(1988479238);
    // Two identical lines ⇒ two identical shares. The float path would give [994239618, 994239620].
    expect(input.inventoryItems!.map((i) => i.valueCents)).toEqual([994239619, 994239619]);
    expect(input.inventoryItems!.reduce((a, i) => a + i.valueCents, 0)).toBe(1988479238);
  });
});

describe('X6 — custo por regime (BE-INCR-NFE-COST-REGIME, itens 6/8/10 + F-X6-6 a, F-X6-8 a)', () => {
  const PC_XML = readFileSync(join(__dirname, '../../../../lib/__tests__/fixtures/nfe/purchase-pis-cofins.SYNTHETIC.xml'), 'utf8');
  const PC_MAPPINGS: ImportNfePurchaseInput['itemMappings'] = FULL_MAPPINGS;

  it('F-X6-6 (a): sem perfil fiscal → 400 nomeado, nada é criado', async () => {
    const { service, createPayable } = build({ profile: null });
    await expect(service.importPurchase(scope, PURCHASE_XML, dto())).rejects.toThrow(/fiscal_profile_missing/);
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('item 7: perfil neutro (não-contribuinte, CUMULATIVO) = fixture de sempre, 19333, sem recoverableTaxLines', async () => {
    const { service, createPayable } = build();
    await service.importPurchase(scope, PURCHASE_XML, dto());
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.amountCents).toBe(CUSTO_TOTAL);
    expect(input.recoverableTaxLines).toBeUndefined();
    expect(input.inventoryItems!.reduce((a, it) => a + it.valueCents, 0)).toBe(CUSTO_TOTAL);
  });

  it('item 8 + F-X6-8 (a): contribuinte de ICMS — passivo = bruto 19333, estoque = 16033, linha ICMS a recuperar de 3300 na conta do perfil', async () => {
    const { service, createPayable } = build({ profile: { icmsContribuinte: true, icmsRecuperavelAccountId: 'acc-icms' } });
    await service.importPurchase(scope, PURCHASE_XML, dto());
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.amountCents).toBe(19333);
    expect(input.inventoryItems!.reduce((a, it) => a + it.valueCents, 0)).toBe(16033);
    expect(input.recoverableTaxLines).toEqual([{ accountId: 'acc-icms', amountCents: 3300, kind: 'ICMS' }]);
  });

  it('F-X6-8 (a): crédito > 0 sem conta a recuperar configurada → 400 nomeado, nada é criado', async () => {
    const { service, createPayable } = build({ profile: { icmsContribuinte: true, icmsRecuperavelAccountId: null } });
    await expect(service.importPurchase(scope, PURCHASE_XML, dto())).rejects.toThrow(/recoverable_account_not_configured/);
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('item 10/11 (F-X6-3 b): NAO_CUMULATIVO + contribuinte na nota com PIS/COFINS — passivo 19333, estoque 19333 − 3300 − 784, duas linhas a recuperar', async () => {
    const { service, createPayable } = build({
      profile: { icmsContribuinte: true, pisCofinsRegime: 'NAO_CUMULATIVO', icmsRecuperavelAccountId: 'acc-icms', pisCofinsRecuperavelAccountId: 'acc-pc' },
    });
    await service.importPurchase(scope, PC_XML, dto({ itemMappings: PC_MAPPINGS }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.amountCents).toBe(19333);
    expect(input.inventoryItems!.reduce((a, it) => a + it.valueCents, 0)).toBe(19333 - 3300 - 784);
    expect(input.recoverableTaxLines).toEqual([
      { accountId: 'acc-icms', amountCents: 3300, kind: 'ICMS' },
      // X8 item 5 (F-X8-7 a; edição autorizada pelo dono 05/10): base e parcelas na linha; pis + cofins = amountCents.
      { accountId: 'acc-pc', amountCents: 784, kind: 'PIS_COFINS', baseCents: 8473, pisCents: 140, cofinsCents: 644 },
    ]);
    // item 1 (TRIBUTADO) carrega o crédito de PIS/COFINS; itens 2/3 (monofásicos) só o de ICMS
    expect(input.inventoryItems!.map((it) => it.valueCents)).toEqual([10545 - 1800 - 784, 5272 - 900, 3516 - 600]);
  });
});

// ── GAP-MAP "imobilizado em NF-e de fornecedor" (achado A-1 do BRIEF ITEM-DESTINATION): era `it.failing`; virou `it` com a EMENDA 29/09 (item 24) ─────────────
// Na NF-e do fornecedor (tpNF=1, saída), o `prod/CFOP` é o da operação DELE (5xxx/6xxx). CFOP de entrada
// (1551/2551) numa nota de saída é rejeição 518 (MOC 7.0 Anexo I, regra I08-10, "CFOP de Entrada (inicia
// por 1, 2, 3) para NF-e de Saída (tpNF=1)"; Facul. = a critério da UF; sha256 5eb4cf20… no MANIFEST).
// O fixture de cima mistura 5102 e 1551 na mesma nota, uma nota que a SEFAZ pode recusar. Com XML de
// forma real, a rota de imobilizado fica inalcançável: o `classId` do operador é recusado porque o CFOP
// não é 1551. Comportamento esperado: a máquina comprada com nota de fornecedor chega a `fixedAssetItems`.
describe('GAP-MAP imobilizado-cfop-do-fornecedor — imobilizado em NF-e de fornecedor (tpNF=1, CFOP de saída)', () => {
  it('máquina com CFOP 5102 mapeada com classId pelo operador → fixedAssetItems (não 400)', async () => {
    const xml = inlineNfe(
      [{ cProd: 'MAQ-1', xProd: 'Máquina de corte', qCom: '1', vProd: '850.00', cfop: '5102', ncm: '8452.10' }],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    const outcome = await service
      .importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-1', classId: 'class-maq' }] }))
      .then(() => 'importada', (e: Error) => `recusada: ${e.message}`);
    expect(outcome).toBe('importada');
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.fixedAssetItems).toEqual([{ classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1, nItem: 1 }]);
  });
});

// ── BE-INCR-FIXED-ASSETS PR-5 (nó C8, F-FA12 → a) → ITEM-DESTINATION EMENDA 29/09 (itens 22–24): o classId do
// operador declara o imobilizado; o CFOP deixa de rotear (1551 + productRef vira warning).
describe('NfeImportService.importPurchase — modo 4 (imobilizado declarado pelo classId)', () => {
  it('nota mista: 2 itens de estoque + 1 máquina com classId, CFOP 5102 nos três (EMENDA item 24) → inventoryItems=2, fixedAssetItems=1', async () => {
    const xml = inlineNfe(
      [
        { cProd: 'EST-1', xProd: 'Item de estoque 1', qCom: '2', vProd: '100.00', cfop: '5102' },
        { cProd: 'EST-2', xProd: 'Item de estoque 2', qCom: '1', vProd: '50.00', cfop: '5102' },
        { cProd: 'MAQ-1', xProd: 'Máquina de corte', qCom: '1', vProd: '850.00', cfop: '5102', ncm: '8452.10' },
      ],
      { vProd: '1000.00', vNF: '1000.00' },
    );
    const { service, createPayable } = build();
    await service.importPurchase(
      scope,
      xml,
      dto({
        itemMappings: [
          { cProd: 'EST-1', productRef: 'prod-1' },
          { cProd: 'EST-2', productRef: 'prod-2' },
          { cProd: 'MAQ-1', classId: 'class-maq' },
        ],
      }),
    );
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.inventoryItems).toHaveLength(2);
    expect(input.fixedAssetItems).toHaveLength(1);
    expect(input.fixedAssetItems![0]).toEqual({ classId: 'class-maq', cProd: 'MAQ-1', costCents: 85000, ncm: '8452.10', qty: 1, nItem: 3 });
    // Tie-out: Σ estoque (15000) + Σ imobilizado (85000) = amountCents (100000).
    expect(input.inventoryItems!.reduce((a, i) => a + i.valueCents, 0) + input.fixedAssetItems!.reduce((a, i) => a + i.costCents, 0)).toBe(
      input.amountCents,
    );
  });

  it('item CFOP 1551 sem classId → 400, nada é criado', async () => {
    const xml = inlineNfe(
      [{ cProd: 'MAQ-1', xProd: 'Máquina', qCom: '1', vProd: '850.00', cfop: '1551' }],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    await expect(
      service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-1' }] })),
    ).rejects.toThrow(); // itemMapping XOR rejeita já no DTO (nem chega ao service)
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('EMENDA item 23/24 — item CFOP 1551 mapeado com productRef: aceito como estoque + warning (o CFOP não roteia)', async () => {
    const xml = inlineNfe(
      [{ cProd: 'MAQ-1', xProd: 'Máquina', qCom: '1', vProd: '850.00', cfop: '1551' }],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    const result = await service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-1', productRef: 'prod-maq' }] }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.inventoryItems).toEqual([{ productRef: 'prod-maq', qty: 1, valueCents: 85000, description: 'Máquina' }]);
    expect(input.fixedAssetItems).toBeUndefined();
    expect(result.warnings.join(' ')).toMatch(/CFOP de imobilizado mapeado como estoque\/insumo — confira/);
  });

  it('EMENDA item 22/24 — classId em item NÃO 1551 é aceito: o classId do operador é a declaração (IMOBILIZADO/OVERRIDE)', async () => {
    const xml = inlineNfe(
      [{ cProd: 'EST-1', xProd: 'Item comum', qCom: '1', vProd: '100.00', cfop: '5102' }],
      { vProd: '100.00', vNF: '100.00' },
    );
    const { service, createPayable } = build();
    const result = await service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'EST-1', classId: 'class-x' }] }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.fixedAssetItems).toEqual([{ classId: 'class-x', cProd: 'EST-1', costCents: 10000, qty: 1, nItem: 1 }]);
    expect(result.destinacoes).toEqual([{ nItem: 1, cProd: 'EST-1', destination: 'IMOBILIZADO', origem: 'OVERRIDE' }]);
  });

  it('nota 100% CFOP 1551 (sem item de estoque): inventoryItems ausente, fixedAssetItems com todos', async () => {
    const xml = inlineNfe(
      [{ cProd: 'MAQ-1', xProd: 'Máquina', qCom: '1', vProd: '850.00', cfop: '1551' }],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    await service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-1', classId: 'class-maq' }] }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.inventoryItems).toBeUndefined();
    expect(input.fixedAssetItems).toHaveLength(1);
    expect(input.fixedAssetItems![0].costCents).toBe(85000);
  });

  // Review #366, achado 3: 2 linhas de imobilizado com o MESMO cProd (repetido na nota — ex.: 2
  // máquinas idênticas do mesmo catálogo do fornecedor) — allocate carrega o `nItem` de CADA
  // linha (a chave real do rascunho, resolvida depois em PayableService), nunca funde os custos.
  it('2 itens CFOP 1551 com o MESMO cProd (nItem distinto) → 2 entradas em fixedAssetItems, custos distintos preservados', async () => {
    const xml = inlineNfe(
      [
        { cProd: 'MAQ-REPETIDO', xProd: 'Máquina 1', qCom: '1', vProd: '500.00', cfop: '1551' },
        { cProd: 'MAQ-REPETIDO', xProd: 'Máquina 2', qCom: '1', vProd: '350.00', cfop: '1551' },
      ],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    await service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-REPETIDO', classId: 'class-maq' }] }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.fixedAssetItems).toHaveLength(2);
    expect(input.fixedAssetItems!.map((i) => i.cProd)).toEqual(['MAQ-REPETIDO', 'MAQ-REPETIDO']);
    expect(input.fixedAssetItems!.map((i) => i.nItem)).toEqual([1, 2]); // nItem distingue as 2 linhas
    expect(input.fixedAssetItems!.map((i) => i.costCents)).toEqual([50000, 35000]); // Σ = 85000, nenhum cent perdido
  });
});

// ── ITEM-DESTINATION (BRIEF itens 10, 11, 15; F-ID-3 a, F-ID-5 a, F-ID-6 a) ─────────────────────────────
describe('ITEM-DESTINATION — rota por destinação no import', () => {
  const INSUMO_PROFILE = { insumoExpenseAccountId: 'acc-insumo' };
  const MIX = (destCond?: 'INSUMO_SERVICO' | 'REVENDA'): ImportNfePurchaseInput['itemMappings'] => [
    { cProd: 'SHAMP-500', productRef: 'prod-shamp', destination: 'REVENDA' },
    { cProd: 'COND-500', productRef: 'prod-cond', ...(destCond ? { destination: destCond } : {}) },
    { cProd: 'MASC-300', productRef: 'prod-masc', destination: 'INSUMO_SERVICO' },
  ];

  it('item 10 — nota mista: REVENDA → inventoryItems, INSUMO_SERVICO → insumoItems na conta do perfil; tie-out = bruto', async () => {
    const { service, createPayable } = build({ profile: INSUMO_PROFILE });
    await service.importPurchase(scope, PURCHASE_XML, dto({ itemMappings: MIX('INSUMO_SERVICO') }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.inventoryItems!.map((i) => i.productRef)).toEqual(['prod-shamp']);
    expect(input.insumoItems!.map((i) => [i.accountId, i.productRef, i.cProd, i.nItem])).toEqual([
      ['acc-insumo', 'prod-cond', 'COND-500', 2],
      ['acc-insumo', 'prod-masc', 'MASC-300', 3],
    ]);
    const sum = input.inventoryItems!.reduce((a, i) => a + i.valueCents, 0) + input.insumoItems!.reduce((a, i) => a + i.costCents, 0);
    expect(sum).toBe(CUSTO_TOTAL);
    expect(input.amountCents).toBe(CUSTO_TOTAL);
  });

  it('item 10 — nota 100% insumo: inventoryItems ausente (o modo 3 fica de pé só pelo insumoItems)', async () => {
    const { service, createPayable } = build({ profile: INSUMO_PROFILE });
    await service.importPurchase(scope, PURCHASE_XML, dto({ itemMappings: FULL_MAPPINGS.map((m) => ({ ...m, destination: 'INSUMO_SERVICO' as const })) }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.inventoryItems).toBeUndefined();
    expect(input.insumoItems).toHaveLength(3);
  });

  it('item 11 — INSUMO_SERVICO sem insumoExpenseAccountId no perfil → 400 insumo_account_not_configured, nada é criado', async () => {
    const { service, createPayable } = build();
    await expect(service.importPurchase(scope, PURCHASE_XML, dto({ itemMappings: MIX() }))).rejects.toThrow(
      /^insumo_account_not_configured: .*insumoExpenseAccountId \(PUT \/api\/accounting\/fiscal-profile — código é do contador\)/,
    );
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('item 11 — sem item de insumo, a conta de insumo não é exigida (comportamento de hoje)', async () => {
    const { service, createPayable } = build();
    await service.importPurchase(scope, PURCHASE_XML, dto());
    expect((createPayable.mock.calls[0][1] as CreatePayableInput).insumoItems).toBeUndefined();
  });

  it('item 15 + F-ID-6 (a) — resposta traz destinacoes com origem por item e warning do FALLBACK', async () => {
    const { service } = build({ profile: INSUMO_PROFILE });
    const result = await service.importPurchase(scope, PURCHASE_XML, dto({ itemMappings: MIX() }));
    expect(result.destinacoes).toEqual([
      { nItem: 1, cProd: 'SHAMP-500', destination: 'REVENDA', origem: 'OVERRIDE' },
      { nItem: 2, cProd: 'COND-500', destination: 'REVENDA', origem: 'FALLBACK' },
      { nItem: 3, cProd: 'MASC-300', destination: 'INSUMO_SERVICO', origem: 'OVERRIDE' },
    ]);
    expect(result.warnings.filter((w) => /FALLBACK/.test(w))).toEqual([expect.stringMatching(/^item 2 \(COND-500\)/)]);
  });

  it('item 5 no import — contribuinte de ICMS: o vICMS dos itens de insumo (900 + 600) fica no custo; só o da revenda (1800) vai a recuperar', async () => {
    const { service, createPayable } = build({ profile: { ...INSUMO_PROFILE, icmsContribuinte: true, icmsRecuperavelAccountId: 'acc-icms' } });
    await service.importPurchase(scope, PURCHASE_XML, dto({ itemMappings: MIX('INSUMO_SERVICO') }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.recoverableTaxLines).toEqual([{ accountId: 'acc-icms', amountCents: 1800, kind: 'ICMS' }]);
    // rateio do bruto [10545, 5272, 3516] (X6): insumo = bruto, revenda = bruto − 1800
    expect(input.inventoryItems!.map((i) => i.valueCents)).toEqual([10545 - 1800]);
    expect(input.insumoItems!.map((i) => i.costCents)).toEqual([5272, 3516]);
  });
});

// IBS-CBS-2027 PR-3 (BRIEF itens 14–15; dono 21/10 "razão completo"): no regime regular, desde 2027, o IBS/CBS destacado
// entra no que se deve ao fornecedor — creditável como linha PENDENTE a recuperar, uso/consumo como custo do item.
describe('IBS-CBS-2027 PR-3 — crédito de IBS/CBS na NF-e de entrada', () => {
  const ITENS = [
    { cProd: 'SHAMP-500', xProd: 'Shampoo', qCom: '1', vProd: '100.00', ncm: '33051000', ibsCbs: { vIBS: '0.10', vCBS: '8.80' } },
    { cProd: 'COND-500', xProd: 'Condicionador', qCom: '1', vProd: '50.00', ncm: '22030000', ibsCbs: { vIBS: '0.05', vCBS: '4.40' } },
  ];
  const NOTA_2027 = inlineNfe(ITENS, { vProd: '150.00', vNF: '150.00', dhEmi: '2027-02-10', vNFTot: '163.35' });
  const MAPS: ImportNfePurchaseInput['itemMappings'] = [
    { cProd: 'SHAMP-500', productRef: 'prod-shamp' },
    { cProd: 'COND-500', productRef: 'prod-cond' },
  ];
  const CONTAS = { ibsRecuperarAccountId: 'acc-ibs-rec', cbsRecuperarAccountId: 'acc-cbs-rec' };

  it('item 14 — regime regular em 2027: amountCents = vNF + IBS + CBS; uma linha PENDENTE por tributo, na conta a recuperar', async () => {
    const { service, createPayable } = build({ profile: CONTAS });
    await service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    const input = createPayable.mock.calls[0][1];
    expect(input.amountCents).toBe(15000 + 15 + 1320);
    expect(input.recoverableTaxLines).toEqual([
      { tributo: 'IBS', accountId: 'acc-ibs-rec', amountCents: 15, status: 'PENDENTE', sourceDocumentId: null },
      { tributo: 'CBS', accountId: 'acc-cbs-rec', amountCents: 1320, status: 'PENDENTE', sourceDocumentId: null },
    ]);
    // o estoque recebe o líquido (Σ itens = vNF), o crédito fica fora do custo
    expect(input.inventoryItems!.reduce((a, it) => a + it.valueCents, 0)).toBe(15000);
  });

  it('item 14 — crédito sem a conta a recuperar no perfil ⇒ 400 nomeado, nada é criado', async () => {
    const { service, createPayable } = build();
    await expect(service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }))).rejects.toThrow(/recoverable_account_not_configured.*IBS.*ibsRecuperarAccountId/);
    expect(createPayable).not.toHaveBeenCalled();
  });

  it('item 14 — Simples (fora do regime regular) e nota de 2026 ⇒ comportamento de hoje (sem linha, amountCents = vNF)', async () => {
    const simples = build({ profile: { ...CONTAS, regimeTributario: 'SIMPLES' } });
    await simples.service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    expect(simples.createPayable.mock.calls[0][1]).toMatchObject({ amountCents: 15000 });
    expect(simples.createPayable.mock.calls[0][1].recoverableTaxLines).toBeUndefined();

    const nota2026 = inlineNfe(ITENS, { vProd: '150.00', vNF: '150.00', dhEmi: '2026-12-31' });
    const regular = build({ profile: CONTAS });
    await regular.service.importPurchase(scope, nota2026, dto({ itemMappings: MAPS }));
    expect(regular.createPayable.mock.calls[0][1].recoverableTaxLines).toBeUndefined();
  });

  // Onda 3.2 (fatia 3, #6): o início do crédito é a linha OBRIGACAO_REGIME/IBS_CBS_APURACAO da fotografia, não `2027-01-01` em código.
  it('VIRADA — o mesmo XML de 2027 perde o crédito se a linha do marco passar para 2028; sem a linha, nenhum crédito (fail-closed)', async () => {
    const comMarco = (desde: string | null) => ({
      fotografia: async (t: readonly string[]) =>
        (await legalParamsSemente.fotografia(t)).flatMap((l: { tabela: string; chave: string; discriminador: string | null }) => {
          if (l.tabela !== 'OBRIGACAO_REGIME' || l.chave !== 'IBS_CBS_APURACAO' || l.discriminador === 'SIMPLES' || l.discriminador === 'MEI') return [l];
          return desde === null ? [] : [{ ...l, vigenteDesde: desde }];
        }),
    });
    const hoje = build({ profile: CONTAS });
    await hoje.service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    expect(hoje.createPayable.mock.calls[0][1].recoverableTaxLines).toHaveLength(2);

    const adiado = build({ profile: CONTAS, legalParams: comMarco('2028-01-01') });
    await adiado.service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    expect(adiado.createPayable.mock.calls[0][1].recoverableTaxLines).toBeUndefined();
    expect(adiado.createPayable.mock.calls[0][1].amountCents).toBe(15000);

    const semLinha = build({ profile: CONTAS, legalParams: comMarco(null) });
    await semLinha.service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    expect(semLinha.createPayable.mock.calls[0][1].recoverableTaxLines).toBeUndefined();
  });

  it('item 15 — item na lista de uso/consumo (prefixo de NCM): o IBS/CBS dele vai ao custo do próprio item, a linha guarda usoConsumoCents', async () => {
    const lista = {
      id: 'uc-1', tabela: 'IBS_CBS_USO_CONSUMO', chave: '2203', discriminador: null, valorInt: null, valorTexto: null, valorJson: null,
      fonte: 'fixture — LC 214 art. 57 I c', vigenteDesde: '2027-01-01', vigenteAte: null, status: 'PUBLISHED', supersedesId: null,
    };
    const legalParams = { fotografia: async (t: readonly string[]) => [...(await legalParamsSemente.fotografia(t)), ...(t.includes('IBS_CBS_USO_CONSUMO') ? [lista] : [])] };
    const { service, createPayable } = build({ profile: CONTAS, legalParams });
    const r = await service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    const input = createPayable.mock.calls[0][1];
    expect(input.amountCents).toBe(15000 + 15 + 1320);
    expect(input.recoverableTaxLines).toEqual([
      { tributo: 'IBS', accountId: 'acc-ibs-rec', amountCents: 10, status: 'PENDENTE', sourceDocumentId: null, usoConsumoCents: 5 },
      { tributo: 'CBS', accountId: 'acc-cbs-rec', amountCents: 880, status: 'PENDENTE', sourceDocumentId: null, usoConsumoCents: 440 },
    ]);
    const cond = input.inventoryItems!.find((it) => it.productRef === 'prod-cond')!;
    expect(cond.valueCents).toBe(5000 + 445);
    expect(r.warnings.some((w) => /vNFTot/.test(w))).toBe(false); // 15000 + 1335 = 16335 = vNFTot
  });

  it('item 15 — lista vazia (P-IBS-2): nada excluído e a resposta avisa', async () => {
    const { service } = build({ profile: CONTAS });
    const r = await service.importPurchase(scope, NOTA_2027, dto({ itemMappings: MAPS }));
    expect(r.warnings.some((w) => /uso ou consumo pessoal.*P-IBS-2/.test(w))).toBe(true);
  });
});

// ── C8 emenda 3.2 P1 (E3/E5): item mapeado com treatment EXPENSE → fixedAssetItems EXPENSE, destinação IMOBILIZADO ──
describe('NfeImportService.importPurchase — imobilizado direto na despesa (C8 emenda 3.2)', () => {
  it('3 cadeiras mapeadas EXPENSE → fixedAssetItems com treatment/conta/qty, sem classId; destinação IMOBILIZADO', async () => {
    const xml = inlineNfe(
      [{ cProd: 'CAD-1', xProd: 'Cadeira', qCom: '3', vProd: '2700.00', cfop: '5102', ncm: '9401.71' }],
      { vProd: '2700.00', vNF: '2700.00' },
    );
    const { service, createPayable } = build();
    const result = await service.importPurchase(
      scope,
      xml,
      dto({ itemMappings: [{ cProd: 'CAD-1', treatment: 'EXPENSE', expenseAccountId: 'acc-desp', usefulLifeUpToOneYear: true }] }),
    );
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.fixedAssetItems).toEqual([
      { treatment: 'EXPENSE', expenseAccountId: 'acc-desp', usefulLifeUpToOneYear: true, cProd: 'CAD-1', costCents: 270000, ncm: '9401.71', qty: 3, nItem: 1 },
    ]);
    expect(result.destinacoes).toEqual([{ nItem: 1, cProd: 'CAD-1', destination: 'IMOBILIZADO', origem: 'OVERRIDE' }]);
  });

  it('setDeclared do mapeamento chega ao item CAPITALIZE (E7)', async () => {
    const xml = inlineNfe(
      [{ cProd: 'MAQ-1', xProd: 'Máquina', qCom: '1', vProd: '850.00', cfop: '5102', ncm: '8452.10' }],
      { vProd: '850.00', vNF: '850.00' },
    );
    const { service, createPayable } = build();
    await service.importPurchase(scope, xml, dto({ itemMappings: [{ cProd: 'MAQ-1', classId: 'class-maq', setDeclared: true }] }));
    const input = createPayable.mock.calls[0][1] as CreatePayableInput;
    expect(input.fixedAssetItems![0]).toMatchObject({ classId: 'class-maq', setDeclared: true });
  });
});

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

(globalThis as unknown as { React: typeof React }).React = React;
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { FiscalDocumentsSection } from '../FiscalDocumentsSection';
import { dfeService, type FiscalDocumentView, type Releitura } from '../../../../../lib/services/dfe.service';
import { accountingService } from '../../../../../lib/services/accounting.service';
import { doc, ficha } from './fixtures';
import pt from '../../../../../public/locales/pt/accounting.json';
import en from '../../../../../public/locales/en/accounting.json';

/**
 * FiscalDocumentsSection (FE-INCR-DFE itens 16, 17, 21, 22, 24, 25): ações certas para cada um dos 6 status; parceiro
 * não manual sem ação; regra de erro (relê o documento e desenha o que voltou — caso F6); releitura vinda do upload e,
 * depois de recarregar, do GET; 422 com status inalterado; reenvio abre a ficha da tentativa 2; downloads só com id.
 */
vi.mock('../../../../../lib/services/dfe.service', () => ({
  dfeService: {
    getStatus: vi.fn(),
    listBySale: vi.fn(),
    get: vi.fn(),
    ficha: vi.fn(),
    reenviar: vi.fn(),
    rearmarPolling: vi.fn(),
    rejeicaoManual: vi.fn(),
    retornoManual: vi.fn(),
    cancelamentoManual: vi.fn(),
  },
}));
vi.mock('../../../../../lib/services/accounting.service', () => ({
  accountingService: { downloadDocumentAttachment: vi.fn() },
}));

const divergente: Releitura = {
  status: 'DIVERGENTE',
  divergencias: [{ campo: 'vServ', grupo: 'conteudo', tipo: 'diferente', enviado: '123456', autorizado: '123400' }],
};

const card = (id = 'd1') => screen.getByTestId(`fiscal-doc-${id}`);

function renderSection(docs: FiscalDocumentView[], emitted: FiscalDocumentView[] | null = null) {
  vi.mocked(dfeService.listBySale).mockResolvedValue(docs);
  return render(<FiscalDocumentsSection unitId="u1" saleId="s1" emitted={emitted} />);
}

function pickXml(container: HTMLElement) {
  const input = within(container).getByTestId('retorno-xml-file') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File(['<NFSe/>'], 'nota.xml', { type: 'text/xml' })] } });
  fireEvent.click(within(container).getByRole('button', { name: /Registrar retorno/ }));
}

describe('FiscalDocumentsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dfeService.getStatus).mockResolvedValue({ enabled: true, partner: 'manual', ambiente: 'homologacao' });
    vi.mocked(dfeService.ficha).mockResolvedValue(ficha());
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  it('mostra as ações certas para cada um dos 6 status (parceiro manual)', async () => {
    renderSection([
      doc({ id: 'sent', status: 'SENT' }),
      doc({ id: 'proc', status: 'PROCESSING' }),
      doc({ id: 'rej', status: 'REJECTED', errors: [{ code: 'E0001', message: 'CNPJ inválido' }] }),
      doc({ id: 'auth', status: 'AUTHORIZED', ambiente: 'producao', nNFSe: '77', xmlAttachmentId: 'ax', pdfAttachmentId: 'ap' }),
      doc({ id: 'div', status: 'AUTHORIZED_DIVERGENT', pendencias: ['releitura_divergente'] }),
      doc({ id: 'can', status: 'CANCELLED' }),
    ]);
    await screen.findByTestId('fiscal-doc-sent');
    for (const id of ['sent', 'proc']) {
      const c = card(id);
      expect(within(c).getByRole('button', { name: /Ficha/ })).toBeInTheDocument();
      expect(within(c).getByRole('button', { name: /Registrar retorno/ })).toBeInTheDocument();
      expect(within(c).getByRole('button', { name: /Registrar rejeição/ })).toBeInTheDocument();
      expect(within(c).queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
    }
    expect(within(card('sent')).getByTestId('fiscal-doc-status')).toHaveTextContent('Aguardando retorno do portal');
    const rej = card('rej');
    expect(within(rej).getByRole('button', { name: /Reenviar/ })).toBeInTheDocument();
    expect(within(rej).getByText('E0001')).toBeInTheDocument();
    expect(within(rej).queryByRole('button', { name: /Ficha/ })).not.toBeInTheDocument();
    const auth = card('auth');
    expect(within(auth).getByRole('button', { name: /Baixar XML/ })).toBeInTheDocument();
    expect(within(auth).getByRole('button', { name: /Baixar DANFSe/ })).toBeInTheDocument();
    expect(within(auth).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    const div = card('div');
    expect(within(div).getByTestId('fiscal-doc-status')).toHaveTextContent('Autorizada com divergência');
    expect(within(div).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(div).getByText(/só sai cancelando/)).toBeInTheDocument();
    const can = card('can');
    expect(within(can).queryAllByRole('button')).toHaveLength(0);
    expect(within(can).getByText(/emita de novo pelo botão/)).toBeInTheDocument();
    expect(dfeService.listBySale).toHaveBeenCalledWith('u1', 's1');
  });

  it("parceiro não manual (partner 'null'): só o status, sem ação manual", async () => {
    renderSection([doc({ id: 'auto', partner: 'null', status: 'SENT' })]);
    const c = await screen.findByTestId('fiscal-doc-auto');
    expect(within(c).queryAllByRole('button')).toHaveLength(0);
    expect(within(c).getByText('Emissão automática pelo parceiro.')).toBeInTheDocument();
  });

  describe('L-20261219-131736-f4bc: NF-e/NFC-e rejeitada pela SEFAZ', () => {
    const rejeitada = (over: Partial<FiscalDocumentView> = {}) =>
      doc({ kind: 'NFCE', partner: 'sefaz', status: 'REJECTED', errors: [{ code: '781', message: 'Rejeição: Emissor não habilitado' }], ...over });
    const status = (nfce: Partial<{ enabled: boolean; partner: string; ambiente: 'homologacao' | 'producao' }>) => {
      const nfse = { enabled: true, partner: 'manual', ambiente: 'producao' as const };
      const tipo = { enabled: true, partner: 'sefaz', ambiente: 'homologacao' as const };
      vi.mocked(dfeService.getStatus).mockResolvedValue({ ...nfse, porTipo: { NFSE: nfse, NFE: tipo, NFCE: { ...tipo, ...nfce } } });
    };

    it.each(['NFE', 'NFCE'] as const)('%s: mostra código, mensagem e Reenviar, sem prometer o mesmo número; reenvia sem abrir a ficha da NFS-e', async (kind) => {
      status({});
      vi.mocked(dfeService.reenviar).mockResolvedValue(rejeitada({ kind, status: 'AUTHORIZED', errors: [], currentAttemptNo: 2 }));
      renderSection([rejeitada({ kind })]);
      const bloco = await screen.findByTestId('fiscal-doc-rejeitada');
      expect(bloco).toHaveTextContent('781 — Rejeição: Emissor não habilitado');
      expect(bloco).not.toHaveTextContent(/número|DPS/i);
      fireEvent.click(within(bloco).getByRole('button', { name: /Reenviar/ }));
      await vi.waitFor(() => expect(screen.queryByTestId('fiscal-doc-rejeitada')).not.toBeInTheDocument());
      expect(dfeService.reenviar).toHaveBeenCalledWith('d1', { unitId: 'u1' });
      expect(dfeService.ficha).not.toHaveBeenCalled();
    });

    it.each([
      ['emissão desligada', { enabled: false }, /está desligada no servidor/],
      ['nota de outro ambiente', { ambiente: 'producao' as const }, /é de outro ambiente/],
    ])('%s: o servidor recusaria o reenvio ⇒ motivo na tela, sem botão', async (_caso, nfce, texto) => {
      status(nfce);
      renderSection([rejeitada()]);
      expect(await screen.findByText(texto)).toBeInTheDocument();
      expect(within(card()).getByText('781')).toBeInTheDocument();
      expect(within(card()).queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
    });

    it('recusa que só o servidor conhece (número em inutilização) aparece no cartão', async () => {
      status({});
      vi.mocked(dfeService.reenviar).mockRejectedValue({ status: 409, code: 'DFE_NUMERO_INUTILIZADO', error: 'reenvio_bloqueado: pedido de inutilização' });
      vi.mocked(dfeService.get).mockResolvedValue(rejeitada());
      renderSection([rejeitada()]);
      fireEvent.click(await screen.findByRole('button', { name: /Reenviar/ }));
      expect(await screen.findByText('reenvio_bloqueado: pedido de inutilização')).toBeInTheDocument();
    });

    it('durante o reenvio o botão fica desabilitado: o segundo clique não envia de novo', async () => {
      status({});
      let concluir!: (d: FiscalDocumentView) => void;
      vi.mocked(dfeService.reenviar).mockReturnValue(new Promise((r) => { concluir = r; }));
      renderSection([rejeitada()]);
      const botao = await screen.findByRole('button', { name: /Reenviar/ });
      fireEvent.click(botao);
      expect(botao).toBeDisabled();
      fireEvent.click(botao);
      expect(dfeService.reenviar).toHaveBeenCalledTimes(1);
      concluir(rejeitada({ currentAttemptNo: 2 }));
      await vi.waitFor(() => expect(screen.getByRole('button', { name: /Reenviar/ })).toBeEnabled());
    });

    it('outro ambiente só bloqueia quando o parceiro configurado é o da nota', async () => {
      status({ partner: 'outro', ambiente: 'producao' });
      renderSection([rejeitada()]);
      expect(await screen.findByRole('button', { name: /Reenviar/ })).toBeEnabled();
      expect(screen.queryByText(/é de outro ambiente/)).not.toBeInTheDocument();
    });

    it('denegada antiga não oferece reenvio', async () => {
      status({});
      renderSection([rejeitada({ status: 'DENIED' })]);
      await screen.findByTestId('fiscal-doc-d1');
      expect(within(card()).queryByRole('button', { name: /Reenviar/ })).not.toBeInTheDocument();
    });
  });

  it('downloads só com id: xmlAttachmentId null ⇒ sem botão; com id baixa nfse-<nNFSe>.xml', async () => {
    renderSection([
      doc({ id: 'semId', status: 'AUTHORIZED' }),
      doc({ id: 'comId', status: 'AUTHORIZED', ambiente: 'producao', nNFSe: '77', xmlAttachmentId: 'ax' }),
    ]);
    await screen.findByTestId('fiscal-doc-semId');
    expect(within(card('semId')).queryByRole('button', { name: /Baixar/ })).not.toBeInTheDocument();
    fireEvent.click(within(card('comId')).getByRole('button', { name: /Baixar XML/ }));
    expect(accountingService.downloadDocumentAttachment).toHaveBeenCalledWith('ax', 'u1', 'nfse-77.xml');
    expect(within(card('comId')).queryByRole('button', { name: /Baixar DANFSe/ })).not.toBeInTheDocument();
  });

  it('podeBaixarXml false ⇒ sem o botão do XML', async () => {
    renderSection([doc({ id: 'caixa', status: 'AUTHORIZED', ambiente: 'producao', nNFSe: '77', xmlAttachmentId: 'ax', podeBaixarXml: false })]);
    await screen.findByTestId('fiscal-doc-caixa');
    expect(within(card('caixa')).queryByRole('button', { name: /Baixar XML/ })).not.toBeInTheDocument();
  });

  it('retorno 200 DIVERGENTE → tabela com 1 linha; recarregar → a mesma tabela vinda do GET (view.releitura)', async () => {
    vi.mocked(dfeService.retornoManual).mockResolvedValue(doc({ status: 'AUTHORIZED_DIVERGENT', releitura: divergente, pendencias: ['releitura_divergente'] }));
    const first = renderSection([doc()]);
    await screen.findByTestId('fiscal-doc-d1');
    pickXml(card());
    const table = await screen.findByTestId('releitura-divergente');
    expect(within(table).getAllByRole('row')).toHaveLength(2); // cabeçalho + 1 divergência
    expect(within(table).getByText('Valor do serviço')).toBeInTheDocument();
    expect(dfeService.retornoManual).toHaveBeenCalledWith('d1', 'u1', expect.any(File), undefined);
    first.unmount();

    // recarregar: o GET da lista já traz a releitura persistida (PR-1)
    renderSection([doc({ status: 'AUTHORIZED_DIVERGENT', releitura: divergente, pendencias: ['releitura_divergente'] })]);
    const again = await screen.findByTestId('releitura-divergente');
    expect(within(again).getAllByRole('row')).toHaveLength(2);
    expect(within(again).getByText('123456')).toBeInTheDocument();
    expect(within(again).getByText('123400')).toBeInTheDocument();
  });

  it('releitura com toma.doc divergente: o valor ausente aparece como dado pessoal, nunca o documento', async () => {
    renderSection([doc({ status: 'AUTHORIZED_DIVERGENT', releitura: { status: 'DIVERGENTE', divergencias: [{ campo: 'toma.doc', grupo: 'conteudo', tipo: 'diferente' }] } })]);
    const table = await screen.findByTestId('releitura-divergente');
    expect(within(table).getAllByText('— (dado pessoal, não exibido)')).toHaveLength(2);
  });

  it('retorno 422 DFE_IDENTIDADE_DIVERGENTE → mensagem íntegra e o documento continua SENT', async () => {
    const msg = 'O XML não é desta nota: prest.CNPJ diverge do enviado.';
    vi.mocked(dfeService.retornoManual).mockRejectedValue({ status: 422, code: 'DFE_IDENTIDADE_DIVERGENTE', error: msg });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'SENT' }));
    renderSection([doc()]);
    await screen.findByTestId('fiscal-doc-d1');
    pickXml(card());
    expect(await screen.findByText(msg)).toBeInTheDocument();
    expect(dfeService.get).toHaveBeenCalledWith('d1', 'u1');
    expect(within(card()).getByTestId('fiscal-doc-status')).toHaveTextContent('Aguardando retorno do portal');
  });

  it('caso F6: upload → 500 → o GET devolve AUTHORIZED em produção sem XML ⇒ aviso e status autorizado, não "erro"', async () => {
    vi.mocked(dfeService.retornoManual).mockRejectedValue({ status: 500, error: 'Internal server error', message: 'falha ao gravar anexo' });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'AUTHORIZED', ambiente: 'producao', xmlAttachmentId: null, nNFSe: '88' }));
    renderSection([doc({ ambiente: 'producao' })]);
    await screen.findByTestId('fiscal-doc-d1');
    pickXml(card());
    expect(await screen.findByTestId('fiscal-doc-xml-nao-guardado')).toBeInTheDocument();
    expect(within(card()).getByTestId('fiscal-doc-status')).toHaveTextContent('Autorizada');
    expect(screen.queryByText('falha ao gravar anexo')).not.toBeInTheDocument();
  });

  it('cancelamento → 500, mas o GET devolve CANCELLED: o comando pegou — o modal fecha e não mostra erro', async () => {
    vi.mocked(dfeService.cancelamentoManual).mockRejectedValue({ status: 500, error: 'Internal server error', message: 'timeout depois do commit' });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'CANCELLED' }));
    renderSection([doc({ status: 'AUTHORIZED' })]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: 'Cancelar' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Serviço não foi prestado ao cliente' } });
    fireEvent.change(screen.getByTestId('cancelamento-xml-file'), { target: { files: [new File(['<e/>'], 'evento.xml', { type: 'text/xml' })] } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar cancelamento' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(within(card()).getByTestId('fiscal-doc-status')).toHaveTextContent('Cancelada');
    expect(screen.queryByText('timeout depois do commit')).not.toBeInTheDocument();
  });

  it('409 DFE_STATUS_INVALIDO no reenvio: relê o documento e mostra a mensagem se nada mudou', async () => {
    vi.mocked(dfeService.reenviar).mockRejectedValue({ status: 409, code: 'DFE_STATUS_INVALIDO', error: 'Documento não está REJECTED.' });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'REJECTED' }));
    renderSection([doc({ status: 'REJECTED' })]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: /Reenviar/ }));
    expect(await screen.findByText('Documento não está REJECTED.')).toBeInTheDocument();
    expect(dfeService.get).toHaveBeenCalledWith('d1', 'u1');
  });

  it('reenvio parado por alíquota do ISS divergente: mostra a mensagem, pede o motivo e reenvia com ele', async () => {
    vi.mocked(dfeService.reenviar).mockRejectedValueOnce({ status: 400, code: 'ISS_RETIDO_ALIQUOTA_DIVERGENTE', error: 'na nota 5,00%, calculada 3,4320%' });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'REJECTED' }));
    renderSection([doc({ status: 'REJECTED' })]);
    await screen.findByTestId('fiscal-doc-d1');
    expect(within(card()).queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.click(within(card()).getByRole('button', { name: /Reenviar/ }));
    expect(await screen.findByText('na nota 5,00%, calculada 3,4320%')).toBeInTheDocument();
    const motivo = await within(card()).findByRole('textbox');
    fireEvent.change(motivo, { target: { value: 'curto' } });
    expect(within(card()).getByRole('button', { name: /Reenviar/ })).toBeDisabled();
    fireEvent.change(motivo, { target: { value: 'orientação do contador' } });
    vi.mocked(dfeService.reenviar).mockResolvedValueOnce(doc({ status: 'SENT', currentAttemptNo: 2 }));
    fireEvent.click(within(card()).getByRole('button', { name: /Reenviar/ }));
    await vi.waitFor(() => expect(dfeService.reenviar).toHaveBeenLastCalledWith('d1', { unitId: 'u1', liberacaoAliquotaIss: { motivo: 'orientação do contador' } }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('ficha-section-pessoas');
  });

  it('403 da policy aparece íntegro', async () => {
    vi.mocked(dfeService.reenviar).mockRejectedValue({ status: 403, error: 'Você não tem permissão para emitir documento fiscal.' });
    vi.mocked(dfeService.get).mockResolvedValue(doc({ status: 'REJECTED' }));
    renderSection([doc({ status: 'REJECTED' })]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: /Reenviar/ }));
    expect(await screen.findByText('Você não tem permissão para emitir documento fiscal.')).toBeInTheDocument();
  });

  it('reenviar → abre a ficha da tentativa nova (currentAttemptNo 2)', async () => {
    vi.mocked(dfeService.reenviar).mockResolvedValue(doc({ status: 'SENT', currentAttemptNo: 2 }));
    vi.mocked(dfeService.ficha).mockResolvedValue(ficha({ currentAttemptNo: 2 }));
    renderSection([doc({ status: 'REJECTED' })]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: /Reenviar/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/tentativa 2/)).toBeInTheDocument();
    expect(dfeService.reenviar).toHaveBeenCalledWith('d1', { unitId: 'u1' });
    await within(dialog).findByTestId('ficha-section-pessoas');
  });

  it('rejeição: o modal envia errors não vazio e o cartão vira REJECTED', async () => {
    vi.mocked(dfeService.rejeicaoManual).mockResolvedValue(doc({ status: 'REJECTED', errors: [{ code: 'E0312', message: 'Alíquota inválida' }] }));
    renderSection([doc()]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: /Registrar rejeição/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Código 1'), { target: { value: 'E0312' } });
    fireEvent.change(within(dialog).getByLabelText('Mensagem 1'), { target: { value: 'Alíquota inválida' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Registrar rejeição' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(dfeService.rejeicaoManual).toHaveBeenCalledWith('d1', { unitId: 'u1', errors: [{ code: 'E0312', message: 'Alíquota inválida' }] });
    expect(within(card()).getByTestId('fiscal-doc-status')).toHaveTextContent('Rejeitada');
  });

  it('documentos recém-emitidos entram na lista e abrem a ficha do 1º', async () => {
    renderSection([], [doc({ id: 'n1' }), doc({ id: 'n2', cTribNac: '060102' })]);
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByTestId('ficha-section-pessoas');
    expect(dfeService.ficha).toHaveBeenCalledWith('n1', 'u1');
    expect(screen.getByTestId('fiscal-doc-n1')).toBeInTheDocument();
    expect(screen.getByTestId('fiscal-doc-n2')).toBeInTheDocument();
  });
});

// ── SOT F-18.1 — os 3 status do servidor que a união do front não tinha ─────────────────────────────────────
// `FISCAL_DOCUMENT_STATUSES` do servidor (`IFiscalDocumentRepository.ts`) tem 9 valores e o contrato gerado
// (`FiscalDocumentDto.gen.ts`, `FiscalDocumentListQueryInput.status`) também; a união à mão do front tinha 6.
// Comportamento correto: os 3 que faltavam chegam à tela com rótulo e cor próprios, não com o literal cru e a
// cor de fallback (a de CANCELLED).
describe('SOT F-18.1 — FiscalDocumentsSection conhece os 9 status do servidor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(dfeService.getStatus).mockResolvedValue({ enabled: true, partner: 'manual', ambiente: 'homologacao' });
    vi.mocked(dfeService.ficha).mockResolvedValue(ficha());
  });
  afterEach(async () => { await new Promise((r) => setTimeout(r, 0)); cleanup(); });

  // Lacunas cf36/3cf5/92c5 (dono 25/11) — o job de polling desistiu / adiou: a tela mostra e deixa re-armar.
  const GAVE_UP = '2026-11-20T10:00:00.000Z';
  const parado = (over: Partial<FiscalDocumentView> = {}) =>
    doc({ partner: 'null', status: 'PROCESSING', poll: { attempts: 8, gaveUpAt: GAVE_UP, lastError: 'sefaz_http: HTTP 503', deferredSince: null, alertedAt: null }, ...over });

  it('cf36/3cf5: nota em voo que o job abandonou mostra o aviso com o último erro e o botão; o clique chama a rota e o aviso some', async () => {
    vi.mocked(dfeService.rearmarPolling).mockResolvedValue(parado({ poll: { attempts: 0, gaveUpAt: null, lastError: 'sefaz_http: HTTP 503', deferredSince: null, alertedAt: null } }));
    renderSection([parado()]);
    await screen.findByTestId('fiscal-doc-d1');
    const aviso = within(card()).getByTestId('fiscal-doc-poll-parado');
    expect(aviso).toHaveTextContent('consulta automática');
    expect(aviso).toHaveTextContent('sefaz_http: HTTP 503');
    fireEvent.click(within(aviso).getByRole('button', { name: /Re-armar consulta/ }));
    await vi.waitFor(() => expect(within(card()).queryByTestId('fiscal-doc-poll-parado')).not.toBeInTheDocument());
    expect(dfeService.rearmarPolling).toHaveBeenCalledWith('d1', { unitId: 'u1' });
  });

  // A1 (revisão de 28/11 do #1410): o servidor não devolve o abandonado à fila sozinho (`listPending` filtra `pollGaveUpAt: null`);
  // a tela não pode prometer re-arme automático ("tenta de novo a cada 6 horas…"), senão o operador não aperta o botão.
  it('A1: o aviso de "parou" não promete nova tentativa automática (fallback do componente, pt e en)', async () => {
    renderSection([parado()]);
    await screen.findByTestId('fiscal-doc-d1');
    const aviso = within(card()).getByTestId('fiscal-doc-poll-parado');
    const promessa = /tenta de novo|a cada \d+ horas|por até \d+ dias|retries|every \d+ hours|up to \d+ days|sozinha|by itself/i;
    expect(aviso.textContent).not.toMatch(promessa);
    expect(aviso).toHaveTextContent('use “Re-armar consulta”');
    expect(pt.dfe.poll.stoppedHint).not.toMatch(promessa);
    expect(en.dfe.poll.stoppedHint).not.toMatch(promessa);
    expect(pt.dfe.poll.stoppedHint).toContain(pt.dfe.poll.rearm);
    expect(en.dfe.poll.stoppedHint).toContain(en.dfe.poll.rearm);
  });

  it('o motivo da parada aparece em texto claro, com o código da SEFAZ e sem o código interno', async () => {
    const lastError = 'dfe_denegada_sem_protocolo:110 — a SEFAZ respondeu (cStat 110: Uso Denegado). O número continua reservado.';
    renderSection([parado({ poll: { attempts: 1, gaveUpAt: GAVE_UP, lastError, deferredSince: null, alertedAt: null } })]);
    await screen.findByTestId('fiscal-doc-d1');
    const aviso = within(card()).getByTestId('fiscal-doc-poll-parado');
    expect(aviso).toHaveTextContent('esta nota está denegada');
    expect(aviso).toHaveTextContent('Código da SEFAZ: 110.');
    expect(card().textContent).not.toContain('dfe_');
  });

  it('cf36/3cf5: falha do re-arme mostra a mensagem do servidor e o aviso fica', async () => {
    vi.mocked(dfeService.rearmarPolling).mockRejectedValue({ status: 403, error: 'Você não tem permissão para re-armar a consulta de documento fiscal.' });
    vi.mocked(dfeService.get).mockResolvedValue(parado());
    renderSection([parado()]);
    await screen.findByTestId('fiscal-doc-d1');
    fireEvent.click(within(card()).getByRole('button', { name: /Re-armar consulta/ }));
    expect(await screen.findByText('Você não tem permissão para re-armar a consulta de documento fiscal.')).toBeInTheDocument();
    expect(within(card()).getByTestId('fiscal-doc-poll-parado')).toBeInTheDocument();
  });

  it('cf36/3cf5: só aparece com `poll.gaveUpAt` e nota em voo de parceiro automático (sem aviso: sem desistência, manual ou terminal)', async () => {
    renderSection([
      doc({ id: 'sem', partner: 'null', status: 'PROCESSING' }),
      parado({ id: 'manual', partner: 'manual' }),
      parado({ id: 'terminal', status: 'AUTHORIZED' }),
    ]);
    await screen.findByTestId('fiscal-doc-sem');
    for (const id of ['sem', 'manual', 'terminal']) expect(within(card(id)).queryByTestId('fiscal-doc-poll-parado')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Re-armar consulta/ })).not.toBeInTheDocument();
  });

  it('92c5: nota em voo adiada por assinador indisponível mostra o aviso sem botão; se o job já desistiu, só vale o de "parou"', async () => {
    const adiada = doc({ partner: 'null', status: 'SENT', poll: { attempts: 0, gaveUpAt: null, lastError: null, deferredSince: GAVE_UP, alertedAt: null } });
    renderSection([adiada, parado({ id: 'ambos', poll: { attempts: 8, gaveUpAt: GAVE_UP, lastError: null, deferredSince: GAVE_UP, alertedAt: null } })]);
    await screen.findByTestId('fiscal-doc-d1');
    expect(within(card()).getByTestId('fiscal-doc-poll-adiado')).toHaveTextContent('Assinador local indisponível');
    expect(within(card()).queryByRole('button', { name: /Re-armar consulta/ })).not.toBeInTheDocument();
    expect(within(card('ambos')).queryByTestId('fiscal-doc-poll-adiado')).not.toBeInTheDocument();
    expect(within(card('ambos')).getByTestId('fiscal-doc-poll-parado')).toBeInTheDocument();
  });

  it.each(['PENDING_SIGNATURE', 'CONTINGENCY', 'CANCEL_ANALYSIS'])(
    'SOT F-18.1: status %s tem rótulo e cor próprios',
    async (status) => {
      renderSection([
        doc({ id: 'novo', status: status as FiscalDocumentView['status'] }),
        doc({ id: 'can', status: 'CANCELLED' }),
      ]);
      const badge = within(await screen.findByTestId('fiscal-doc-novo')).getByTestId('fiscal-doc-status');
      const cancelledBadge = within(card('can')).getByTestId('fiscal-doc-status');
      expect(badge.textContent, `SOT F-18.1: ${status} aparece cru na tela, sem rótulo`).not.toBe(status);
      expect(badge.className, `SOT F-18.1: ${status} cai na cor de fallback (a de CANCELLED)`).not.toBe(cancelledBadge.className);
    },
  );
});

/** L-20261219-165720-3713: a falha de assinatura aparece antes de o job desistir. */
describe('FiscalDocumentsSection — assinatura remota falhou no envio', () => {
  beforeEach(() => {
    vi.mocked(dfeService.getStatus).mockResolvedValue({ ambiente: 'homologacao' } as never);
  });
  afterEach(cleanup);
  const enviada = (message: string) =>
    doc({ kind: 'NFCE', partner: 'sefaz', status: 'SENT', errors: [{ code: 'dfe_emitir_failed', message }] });

  it('diz que a assinatura falhou, sem oferecer Reenviar', async () => {
    renderSection([enviada('dfe_assinatura_psc_indisponivel: TypeError')]);
    const aviso = await screen.findByTestId('fiscal-doc-falha-assinatura');
    expect(aviso).toHaveTextContent('A assinatura digital falhou e o envio desta nota não foi concluído.');
    expect(aviso).toHaveTextContent('assinatura_psc_indisponivel: TypeError');
    expect(screen.queryByRole('button', { name: /Reenviar/ })).toBeNull();
  });

  it('em PROCESSING o fisco já está com a nota: não diz que o envio falhou', async () => {
    renderSection([{ ...enviada('dfe_assinatura_psc_indisponivel: TypeError'), status: 'PROCESSING' }]);
    await screen.findByTestId('fiscal-doc-d1');
    expect(screen.queryByTestId('fiscal-doc-falha-assinatura')).toBeNull();
  });

  it('outra falha de envio (timeout) não vira falha de assinatura', async () => {
    renderSection([enviada('sefaz_timeout: sem resposta')]);
    await screen.findByTestId('fiscal-doc-d1');
    expect(screen.queryByTestId('fiscal-doc-falha-assinatura')).toBeNull();
  });
});

/** L-20261128-055643-7fe2: no abandono definitivo a tela diz que as tentativas automáticas acabaram. */
describe('FiscalDocumentsSection — abandono definitivo do polling', () => {
  const GAVE = '2026-11-20T10:00:00.000Z';
  const nota = (alertedAt: string | null) =>
    doc({ partner: 'null', status: 'PROCESSING', poll: { attempts: 8, gaveUpAt: GAVE, lastError: null, deferredSince: null, alertedAt } });
  beforeEach(() => {
    vi.mocked(dfeService.getStatus).mockResolvedValue({ ambiente: 'homologacao' } as never);
  });
  afterEach(cleanup);

  it('com alertedAt: texto próprio e o botão de re-armar segue', async () => {
    renderSection([nota(GAVE)]);
    const aviso = await screen.findByTestId('fiscal-doc-poll-parado');
    expect(aviso).toHaveTextContent('As tentativas automáticas acabaram');
    expect(within(aviso).getByRole('button', { name: /Re-armar consulta/ })).toBeInTheDocument();
    expect(pt.dfe.poll.abandonedHint).toContain(pt.dfe.poll.rearm);
    expect(en.dfe.poll.abandonedHint).toContain(en.dfe.poll.rearm);
  });

  it('sem alertedAt: não diz que acabaram', async () => {
    renderSection([nota(null)]);
    const aviso = await screen.findByTestId('fiscal-doc-poll-parado');
    expect(aviso).not.toHaveTextContent('As tentativas automáticas acabaram');
  });
});

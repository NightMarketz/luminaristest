import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestCallback, useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { taxObligationsService } from '../../../lib/services/taxObligations.service';
import { companyFiscalProfileService, type CompanyFiscalProfileView, type UpsertCompanyFiscalProfileInput } from '../../../lib/services/companyFiscalProfile.service';
import type { ComplianceCycleRunResultInput, TaxObligationMarkInput, TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import { resolveError, resolveErrorWithCode } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';

interface Dados {
  chave: string;
  obrigacoes: TaxObligationViewInput[];
  /** `undefined` = não deu para ler o perfil; `null` = o ano não tem perfil. */
  perfil: CompanyFiscalProfileView | null | undefined;
  temAnterior: boolean;
  erro: string | null;
}
/** `salvo` = a passada veio depois de gravar as configurações. */
export type AvisoAcao = { erro: false; resumo: ComplianceCycleRunResultInput; salvo?: boolean } | { erro: true; texto: string };

/** 409 de quem chegou depois: a obrigação já não está como a tela mostrava. */
const MUDOU = ['TAX_OBLIGATION_TRANSITION_CONFLICT', 'TAX_OBLIGATION_INVALID_TRANSITION', 'TAX_OBLIGATION_NOT_MARKED', 'TAX_OBLIGATION_INPUT_CLOSED'];
const TEXTO_DO_CODIGO: Record<string, [string, string]> = {
  TAX_OBLIGATION_PERIOD_OPEN: ['periodOpen', 'O período desta obrigação ainda não acabou: só dá para marcar depois que ele terminar. Se ela não é devida, use "Não é devida".'],
  TAX_OBLIGATION_HAS_OWN_RECORD: ['ownRecord', 'Esta obrigação é concluída pelo registro dela no sistema e não aceita marcação.'],
};
/** O que a pessoa escolhe ao marcar; o `unitId` é do hook. */
export type Marca = Omit<TaxObligationMarkInput, 'unitId'>;

const statusDe = (e: unknown) => (e as { status?: number } | null)?.status;

/**
 * Dados e ações da aba "Calendário fiscal". Tudo o que chega é marcado com o recorte (unidade + ano) que o pediu: resposta
 * atrasada de outro recorte não vai para a tela.
 */
export function useCalendarioFiscal(unitId: string, ano: number) {
  const { tRef } = useAccountingT();
  const chave = `${unitId}:${ano}`;
  const begin = useLatestRequest();
  const [dados, setDados] = useState<Dados | null>(null);
  const [aviso, setAviso] = useState<(AvisoAcao & { chave: string }) | null>(null);
  const [semEscritaNa, setSemEscritaNa] = useState<string | null>(null);
  const [erroAcao, setErroAcao] = useState<{ chave: string; id: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const emCurso = useRef(false);

  const carregar = useCallback(async () => {
    const atual = begin();
    const [lista, perfil] = await Promise.allSettled([
      taxObligationsService.list({ unitId, year: ano }),
      companyFiscalProfileService.get(ano, unitId, { silent: true }),
    ]);
    if (!atual()) return;
    const doAno = perfil.status === 'fulfilled' ? perfil.value : undefined;
    const temAnterior = doAno === null && !!(await companyFiscalProfileService.get(ano - 1, unitId, { silent: true }).catch(() => null));
    if (!atual()) return;
    const falha = lista.status === 'rejected' ? lista : perfil.status === 'rejected' ? perfil : null;
    setDados({
      chave: `${unitId}:${ano}`,
      obrigacoes: lista.status === 'fulfilled' ? lista.value : [],
      perfil: doAno,
      temAnterior,
      erro: falha ? resolveError(falha.reason, tRef.current('taxObligations.error.load', 'Erro ao carregar o calendário.')) : null,
    });
  }, [begin, unitId, ano, tRef]);

  useEffect(() => { void carregar(); }, [carregar]);
  const recarregar = useLatestCallback(carregar);

  function falhou(e: unknown, fallback: string, antes?: string) {
    const status = statusDe(e);
    if (status === 403) setSemEscritaNa(unitId);
    const texto =
      status === 409 ? tRef.current('taxObligations.error.running', 'O calendário desta empresa já está sendo atualizado. Aguarde um momento e tente de novo.')
        : status === 429 ? tRef.current('taxObligations.error.rateLimit', 'Muitas atualizações seguidas. Espere alguns minutos e tente de novo.')
          : status === 403 ? tRef.current('taxObligations.error.forbidden', 'Você pode ver o calendário, mas não alterá-lo.')
            : resolveError(e, fallback);
    setAviso({ chave, erro: true, texto: antes ? `${antes} ${texto}` : texto });
  }

  async function rodar(salvo = false) {
    try {
      setAviso({ chave, erro: false, salvo, resumo: await taxObligationsService.run({ unitId }) });
    } catch (e) {
      falhou(e, tRef.current('taxObligations.error.run', 'Não foi possível atualizar o calendário.'),
        salvo ? tRef.current('taxObligations.config.savedNotRun', 'As configurações foram salvas, mas o calendário não foi atualizado.') : undefined);
    }
    await recarregar();
  }

  async function comTrava(acao: () => Promise<void>) {
    if (emCurso.current) return;
    emCurso.current = true;
    setOcupado(true);
    setAviso(null);
    try {
      await acao();
    } finally {
      emCurso.current = false;
      setOcupado(false);
    }
  }

  const atualizar = () => comTrava(() => rodar());

  /** Grava o perfil do ano e atualiza o calendário, na mesma trava do botão. Devolve o erro da gravação, se houve. */
  async function salvarConfiguracoes(body: UpsertCompanyFiscalProfileInput) {
    let erro: string | null = null;
    await comTrava(async () => {
      try {
        await companyFiscalProfileService.put(ano, body);
      } catch (e) {
        if (statusDe(e) === 403) setSemEscritaNa(unitId);
        erro = resolveError(e, tRef.current('taxObligations.config.error.save', 'Não foi possível salvar as configurações.'));
        return;
      }
      await rodar(true);
    });
    return erro;
  }
  const copiarPerfil = () =>
    comTrava(async () => {
      try {
        await companyFiscalProfileService.copiarDe(ano, ano - 1, { unitId });
      } catch (e) {
        // 409: outra pessoa criou o perfil do ano; recarregar já mostra o estado certo.
        if (statusDe(e) === 409) return recarregar();
        return falhou(e, tRef.current('taxObligations.error.copy', 'Não foi possível copiar o perfil.'));
      }
      await rodar();
    });

  /** Ação sobre uma obrigação. `true` = o servidor aceitou. Erro fica preso à obrigação e ao recorte que o pediram. */
  async function agir(id: string, acao: () => Promise<unknown>, recarregarSeFalhar = false) {
    let feito = false;
    await comTrava(async () => {
      setErroAcao(null);
      try {
        await acao();
        feito = true;
      } catch (e) {
        const { message, code } = resolveErrorWithCode(e, tRef.current('taxObligations.error.action', 'Não foi possível concluir a ação.'));
        const mudou = !!code && MUDOU.includes(code);
        const proprio = code ? TEXTO_DO_CODIGO[code] : undefined;
        if (statusDe(e) === 403) setSemEscritaNa(unitId);
        const texto = mudou
          ? tRef.current('taxObligations.error.changed', 'A obrigação mudou enquanto a tela estava aberta. Confira a situação antes de tentar de novo.')
          : proprio
            ? tRef.current(`taxObligations.error.${proprio[0]}`, proprio[1])
            : statusDe(e) === 403
              ? tRef.current('taxObligations.error.forbidden', 'Você pode ver o calendário, mas não alterá-lo.')
              : message;
        setErroAcao({ chave, id, texto });
        if (!mudou && !recarregarSeFalhar) return;
      }
      await recarregar();
    });
    return feito;
  }
  const marcar = (id: string, marca: Marca) => agir(id, () => taxObligationsService.mark(id, { unitId, ...marca }));
  const desfazer = (id: string) => agir(id, () => taxObligationsService.unmark(id, { unitId }));
  // O reprocessamento pode ter gravado antes de falhar: recarrega de todo modo.
  const recalcular = (id: string) => agir(id, () => taxObligationsService.reprocess(id, { unitId }), true);
  /** Grava a entrada e recalcula. `true` = a entrada ficou gravada, mesmo que o recálculo falhe: aí o texto diz as duas coisas. */
  async function informar(id: string, input: Record<string, unknown>) {
    if (!(await agir(id, () => taxObligationsService.setInput(id, { unitId, input })))) return false;
    if (!(await recalcular(id))) {
      setErroAcao({ chave, id, texto: tRef.current('taxObligations.error.savedNotRecalculated', 'Os dados foram salvos, mas o recálculo falhou. Use "Recalcular esta" para tentar de novo.') });
    }
    return true;
  }
  const limparErro = useCallback(() => setErroAcao(null), []);

  return {
    erroAcao: erroAcao?.chave === chave ? erroAcao : null,
    marcar,
    desfazer,
    recalcular,
    informar,
    limparErro,
    dados: dados?.chave === chave ? dados : null,
    aviso: aviso?.chave === chave ? aviso : null,
    podeEscrever: semEscritaNa !== unitId,
    ocupado,
    atualizar,
    salvarConfiguracoes,
    copiarPerfil,
  };
}

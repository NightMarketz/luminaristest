import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestCallback, useLatestRequest } from '../../../lib/hooks/useLatestRequest';
import { taxObligationsService } from '../../../lib/services/taxObligations.service';
import { companyFiscalProfileService } from '../../../lib/services/companyFiscalProfile.service';
import type { ComplianceCycleRunResultInput, TaxObligationViewInput } from '@/types/contracts/accounting/ComplianceCycleDto.gen';
import { resolveError } from '../lib/resolveError';
import { useAccountingT } from '../lib/useAccountingT';

interface Dados {
  chave: string;
  obrigacoes: TaxObligationViewInput[];
  /** `undefined` = não deu para ler o perfil; `null` = o ano não tem perfil. */
  semPerfil: boolean | undefined;
  temAnterior: boolean;
  erro: string | null;
}
export type AvisoAcao = { erro: false; resumo: ComplianceCycleRunResultInput } | { erro: true; texto: string };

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
  const [ocupado, setOcupado] = useState(false);
  const emCurso = useRef(false);

  const carregar = useCallback(async () => {
    const atual = begin();
    const [lista, perfil] = await Promise.allSettled([
      taxObligationsService.list({ unitId, year: ano }),
      companyFiscalProfileService.get(ano, unitId, { silent: true }),
    ]);
    if (!atual()) return;
    const semPerfil = perfil.status === 'fulfilled' ? perfil.value === null : undefined;
    const temAnterior = semPerfil === true && !!(await companyFiscalProfileService.get(ano - 1, unitId, { silent: true }).catch(() => null));
    if (!atual()) return;
    const falha = lista.status === 'rejected' ? lista : perfil.status === 'rejected' ? perfil : null;
    setDados({
      chave: `${unitId}:${ano}`,
      obrigacoes: lista.status === 'fulfilled' ? lista.value : [],
      semPerfil,
      temAnterior,
      erro: falha ? resolveError(falha.reason, tRef.current('taxObligations.error.load', 'Erro ao carregar o calendário.')) : null,
    });
  }, [begin, unitId, ano, tRef]);

  useEffect(() => { void carregar(); }, [carregar]);
  const recarregar = useLatestCallback(carregar);

  function falhou(e: unknown, fallback: string) {
    const status = statusDe(e);
    if (status === 403) setSemEscritaNa(unitId);
    const texto =
      status === 409 ? tRef.current('taxObligations.error.running', 'O calendário desta empresa já está sendo atualizado. Aguarde um momento e tente de novo.')
        : status === 429 ? tRef.current('taxObligations.error.rateLimit', 'Muitas atualizações seguidas. Espere alguns minutos e tente de novo.')
          : status === 403 ? tRef.current('taxObligations.error.forbidden', 'Você pode ver o calendário, mas não alterá-lo.')
            : resolveError(e, fallback);
    setAviso({ chave, erro: true, texto });
  }

  async function rodar() {
    try {
      setAviso({ chave, erro: false, resumo: await taxObligationsService.run({ unitId }) });
    } catch (e) {
      falhou(e, tRef.current('taxObligations.error.run', 'Não foi possível atualizar o calendário.'));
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

  const atualizar = () => comTrava(rodar);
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

  return {
    dados: dados?.chave === chave ? dados : null,
    aviso: aviso?.chave === chave ? aviso : null,
    podeEscrever: semEscritaNa !== unitId,
    ocupado,
    atualizar,
    copiarPerfil,
  };
}

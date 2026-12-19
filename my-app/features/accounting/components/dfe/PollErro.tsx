import { useAccountingT } from '../../lib/useAccountingT';

/** Erros da consulta que o servidor nomeia e que têm texto próprio na tela. O resto cai no texto genérico. */
const CONHECIDOS: Record<string, { chave: string; texto: string }> = {
  dfe_consulta_invalida: { chave: 'consultaRecusada', texto: 'A SEFAZ recusou a consulta desta nota.' },
  dfe_denegada_sem_protocolo: {
    chave: 'denegadaSemProtocolo',
    texto: 'A SEFAZ respondeu que esta nota está denegada, mas não enviou o protocolo que comprova isso. O número continua reservado.',
  },
};

interface ErroLido {
  conhecido: { chave: string; texto: string } | null;
  codigo: string | null;
  detalhe: string;
}

/**
 * Lê `poll.lastError` (`<código interno>:<cStat> — <texto>`). O código interno não vai para a tela: o texto completo fica na
 * API e no log. Nos erros conhecidos o detalhe é só o motivo da SEFAZ; nos outros, a mensagem inteira, com o nome do erro (sem o prefixo `dfe_`),
 * porque em falha de assinatura é só ele que diz a causa (`assinatura_psc_indisponivel: TypeError`).
 */
function lerErro(erro: string): ErroLido {
  const [, nome, codigo] = /^(dfe_[a-z_]+)(?::(\d+))?/.exec(erro) ?? [];
  const conhecido = nome ? (CONHECIDOS[nome] ?? null) : null;
  const motivo = conhecido ? /\(cStat \d+: (.*)\)/.exec(erro)?.[1] : undefined;
  return {
    conhecido,
    codigo: codigo ?? null,
    detalhe: motivo ?? erro.replace(/\bdfe_([a-z_]+)(?::\d+)?/g, '$1'),
  };
}

/** Por que a consulta automática parou: frase traduzida, código da SEFAZ para o suporte e o detalhe recolhido. */
export function PollErro({ erro }: { erro: string }) {
  const { t } = useAccountingT();
  const { conhecido, codigo, detalhe } = lerErro(erro);
  return (
    <div className="space-y-1" data-testid="fiscal-doc-poll-erro">
      <p>
        {conhecido
          ? t(`dfe.poll.erro.${conhecido.chave}`, conhecido.texto)
          : t('dfe.poll.erro.desconhecido', 'A última consulta desta nota falhou. Se precisar de ajuda, envie o detalhe técnico ao suporte.')}
        {codigo && <> {t('dfe.poll.erro.codigo', 'Código da SEFAZ')}: {codigo}.</>}
      </p>
      {detalhe && (
        <details className="text-xs">
          <summary className="cursor-pointer">{t('dfe.poll.erro.detalhe', 'Detalhe técnico')}</summary>
          <p className="mt-1 break-words font-mono text-[11px]">{detalhe}</p>
        </details>
      )}
    </div>
  );
}

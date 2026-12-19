import { useAccountingT } from '../../lib/useAccountingT';

/** Erros da consulta que o servidor nomeia e que têm texto próprio na tela. O resto cai no texto genérico. */
const CONHECIDOS: Record<string, { chave: string; texto: string }> = {
  dfe_consulta_invalida: { chave: 'consultaRecusada', texto: 'A SEFAZ recusou a consulta desta nota.' },
  dfe_denegada_sem_protocolo: {
    chave: 'denegadaSemProtocolo',
    texto: 'A SEFAZ respondeu que esta nota está denegada, mas não enviou o protocolo que comprova isso. O número continua reservado.',
  },
  dfe_duplicidade_outra_chave: {
    chave: 'outraChave',
    texto:
      'A SEFAZ já tem este número em uma nota com outra chave de acesso. Esta nota não foi autorizada, e o número segue reservado. Antes de emitir de novo, confira a chave no portal da SEFAZ e fale com o contador.',
  },
  dfe_duplicidade_sem_assinatura: {
    chave: 'semAssinatura',
    texto: 'A nota de uma tentativa anterior desta venda está autorizada na SEFAZ. Reconecte a assinatura para o sistema concluir.',
  },
};

interface ErroLido {
  conhecido: { chave: string; texto: string } | null;
  codigo: string | null;
  /** 539: a chave de 44 posições que a SEFAZ informou, quando veio legível. */
  chaveInformada: string | null;
  detalhe: string;
}

/**
 * Lê `poll.lastError` (`<código interno>:<cStat> — <texto>`). O código interno não vai para a tela: o texto completo fica na
 * API e no log. Na consulta recusada e na denegada o detalhe é só o motivo da SEFAZ; no resto, a mensagem inteira, com o nome do erro (sem o
 * prefixo `dfe_`), porque em falha de assinatura é só ele que diz a causa (`assinatura_psc_indisponivel: TypeError`).
 */
function lerErro(erro: string): ErroLido {
  const [, nome, codigo] = /^(dfe_[a-z_]+)(?::(\d+))?/.exec(erro) ?? [];
  const conhecido = nome ? (CONHECIDOS[nome] ?? null) : null;
  const motivo = /^dfe_(?:consulta_invalida|denegada_sem_protocolo)\b.*?\(cStat \d+: (.*)\)/.exec(erro)?.[1];
  return {
    conhecido,
    codigo: codigo ?? null,
    chaveInformada: /^dfe_duplicidade_outra_chave\b.*?outra chave de acesso \(([0-9A-Z]{44})\)/.exec(erro)?.[1] ?? null,
    detalhe: motivo ?? erro.replace(/\bdfe_([a-z_]+)(?::\d+)?/g, '$1'),
  };
}

/** Por que a consulta automática parou: frase traduzida, código da SEFAZ para o suporte e o detalhe recolhido. */
export function PollErro({ erro }: { erro: string }) {
  const { t } = useAccountingT();
  const { conhecido, codigo, chaveInformada, detalhe } = lerErro(erro);
  return (
    <div className="space-y-1" data-testid="fiscal-doc-poll-erro">
      <p>
        {conhecido
          ? t(`dfe.poll.erro.${conhecido.chave}`, conhecido.texto)
          : t('dfe.poll.erro.desconhecido', 'A última consulta desta nota falhou. Se precisar de ajuda, envie o detalhe técnico ao suporte.')}
        {codigo && <> {t('dfe.poll.erro.codigo', 'Código da SEFAZ')}: {codigo}.</>}
      </p>
      {chaveInformada && (
        <p data-testid="fiscal-doc-poll-chave">
          {t('dfe.poll.erro.chaveInformada', 'Chave informada pela SEFAZ')}: <span className="break-all font-mono text-xs">{chaveInformada}</span>
        </p>
      )}
      {detalhe && (
        <details className="text-xs">
          <summary className="cursor-pointer">{t('dfe.poll.erro.detalhe', 'Detalhe técnico')}</summary>
          <p className="mt-1 break-words font-mono text-[11px]">{detalhe}</p>
        </details>
      )}
    </div>
  );
}

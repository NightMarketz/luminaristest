'use client';

import {
    packageAcceptancesService,
    toAcceptanceInput,
    type ActiveValidityNotice,
    type PackageAcceptance,
} from '@/lib/services/packageAcceptances.service';

export interface PackageAcceptanceActions {
    /** Grava o aceite do aviso mostrado (versão e hash do texto que o operador leu). */
    recordAcceptance: (unitId: string, saleId: string, notice: ActiveValidityNotice) => Promise<PackageAcceptance>;
    /** Baixa o PDF do comprovante do aceite. */
    downloadReceipt: (unitId: string, saleId: string) => Promise<void>;
}

const actions: PackageAcceptanceActions = {
    recordAcceptance: (unitId, saleId, notice) => packageAcceptancesService.create(toAcceptanceInput(unitId, saleId, notice)),
    downloadReceipt: (unitId, saleId) => packageAcceptancesService.downloadReceipt(unitId, saleId),
};

/**
 * Escritas do aceite da validade do pacote (Contrato §3: o hook fica entre a tela e `lib/services`), usadas pelo
 * detalhe da venda e pelo modal de venda nova.
 *
 * Forma: só ações, sem `saving` — cada uma devolve a Promise do serviço; o que a tela faz depois (fechar o bloco,
 * recarregar, avisar) continua nela.
 */
export function usePackageAcceptance(): PackageAcceptanceActions {
    return actions;
}

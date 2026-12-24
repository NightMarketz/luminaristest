import React, { useState } from 'react';
import { useTranslation } from 'next-i18next';
import { MdUploadFile } from 'react-icons/md';
import { Button } from '../../../../components/ui/Button';
import type { CadastroImportKind } from '../../../../lib/services/cadastroImport.types';
import { ImportAssistant } from './ImportAssistant';

interface ImportButtonProps {
  kind: CadastroImportKind;
  onDataChanged: () => void;
}

/**
 * Botão "Importar" das listas. Quem decide mostrá-lo é a lista, pela mesma condição do botão de novo registro: a
 * tabela precisa ter chegado, e o funcionário não recebe tabela nenhuma (`dynamic-tables` é só do dono no servidor).
 */
export function ImportButton({ kind, onDataChanged }: ImportButtonProps) {
  const { t } = useTranslation('cadastro_import');
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-xl font-bold">
        <MdUploadFile size={18} aria-hidden />
        {t('button')}
      </Button>
      {open && <ImportAssistant kind={kind} onClose={() => setOpen(false)} onDataChanged={onDataChanged} />}
    </>
  );
}

/** BE-INCR-CICLO-FISCAL PR-1 (BRIEF item 12) — todo código de pré-requisito e de aviso do ciclo tem texto em pt e en. */
import fs from 'fs';
import path from 'path';
import { CENTER_PREREQUISITES } from '../../models/complianceCycle';
import { AVISOS_CICLO_BR, PRE_REQUISITOS_BR } from '../../paises/br/models/cicloFiscal';

it.each(['pt', 'en'])('%s: os códigos do ciclo de obrigações', (lang) => {
  const file = path.resolve(__dirname, `../../../../../../my-app/public/locales/${lang}/accounting.json`);
  const { prerequisite, notice } = (JSON.parse(fs.readFileSync(file, 'utf8')) as { taxObligations: Record<string, Record<string, string>> }).taxObligations;
  expect(Object.keys(prerequisite).sort()).toEqual([...CENTER_PREREQUISITES, ...PRE_REQUISITOS_BR].sort());
  expect(Object.keys(notice).sort()).toEqual([...AVISOS_CICLO_BR].sort());
});

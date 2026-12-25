/** BE-INCR-CICLO-FISCAL PR-1 (BRIEF item 12) + FE-INCR-AGENDA-FISCAL 2.11 — todo código do ciclo tem texto em pt e en. */
import fs from 'fs';
import path from 'path';
import { CENTER_PREREQUISITES, DUE_STATUSES, OCCURRENCE_STATES } from '../../models/complianceCycle';
import { AVISOS_CICLO_BR, FAMILIAS_POLITICA_BR, OBRIGACOES_CICLO, PRE_REQUISITOS_BR } from '../../paises/br/models/cicloFiscal';

it.each(['pt', 'en'])('%s: os códigos do ciclo de obrigações', (lang) => {
  const file = path.resolve(__dirname, `../../../../../../my-app/public/locales/${lang}/accounting.json`);
  const { prerequisite, notice, obligation, state, family, dueStatus } = (JSON.parse(fs.readFileSync(file, 'utf8')) as { taxObligations: Record<string, Record<string, string>> }).taxObligations;
  expect(Object.keys(prerequisite).sort()).toEqual([...CENTER_PREREQUISITES, ...PRE_REQUISITOS_BR].sort());
  expect(Object.keys(notice).sort()).toEqual([...AVISOS_CICLO_BR].sort());
  expect(Object.keys(obligation).sort()).toEqual([...OBRIGACOES_CICLO].sort());
  expect(Object.keys(state).sort()).toEqual([...OCCURRENCE_STATES].sort());
  expect(Object.keys(family).sort()).toEqual([...FAMILIAS_POLITICA_BR].sort());
  expect(Object.keys(dueStatus).sort()).toEqual([...DUE_STATUSES].sort());
});

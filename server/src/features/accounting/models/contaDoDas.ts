/**
 * L-20261225-170229-964a — a conta de dedução do DAS é do grupo 3.6 (dono, 25/12/2026, "Exigir o grupo 3.6"): é o que a DRE mostra como
 * tributos sobre a receita (`dre.deductions_taxes`; DL 1.598/77, art. 12, § 1º, III). Fora dele o DAS entra como receita bruta negativa
 * ou some da demonstração.
 */
export const GRUPO_DO_DAS = '3.6';

/** O motivo da recusa, ou `null` quando a conta serve. */
export function recusaContaDoDas(codigo: string): string | null {
  if (codigo.startsWith(`${GRUPO_DO_DAS}.`)) return null;
  return (
    `A conta '${codigo}' não pode ser a dedução do DAS: a DRE só mostra o DAS como dedução da receita bruta no grupo ${GRUPO_DO_DAS}. ` +
    `Crie nesse grupo uma conta que aceite lançamentos (por exemplo, ${GRUPO_DO_DAS}.3 Simples Nacional) e use-a no perfil fiscal.`
  );
}

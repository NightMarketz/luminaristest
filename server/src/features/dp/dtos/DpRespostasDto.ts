/**
 * Respostas do DP em Zod — FE-INCR-DP PR-0 item 0.4. O snapshot (`dtoShapeSnapshot`) gera daqui os tipos que a tela usa,
 * em `my-app/types/contracts/dp/`. `.strict()` em tudo: campo novo na resposta sem schema fica vermelho no teste de rota.
 * Centavos saem como string (BigInt não serializa em JSON). O CPF inteiro só existe em `DpTrabalhadorViewSchema`
 * (`GET /api/dp/trabalhadores/:id`); a lista, o POST e o PATCH levam `cpfMascarado`.
 */
import { z } from 'zod';
import { DIAS_SEMANA } from '../models/escala';
import { PATERNIDADE_AVISO_CODIGOS } from '../models/folha/licencaPaternidade';
import { dpModuleDefSchema } from '../models/moduleRegistry';
import { rubricaDefSchema } from '../models/rubricas/catalogo';

const id = z.string();
const data = z.string(); // YYYY-MM-DD
const cents = z.string().regex(/^-?\d+$/);
const carimbos = { createdAt: z.string(), updatedAt: z.string() };

/** Item 0.1 — o envelope de toda lista paginada do DP. */
const pagina = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), total: z.number().int(), page: z.number().int(), limit: z.number().int() }).strict();

// ── submódulos e rubricas ──
/** O registro já vem resolvido: `requiresOneOf` sai sempre (no registro ele tem `.default([])`). */
export const DpModuleViewSchema = dpModuleDefSchema.extend({ requiresOneOf: dpModuleDefSchema.shape.requiresOneOf.unwrap() });
export const DpModuloAtivacaoViewSchema = z
  .object({
    id,
    moduleKey: z.string(),
    competenciaInicio: z.string(),
    competenciaFim: z.string().nullable(),
    motivo: z.string(),
    motivoFim: z.string().nullable(),
    ...carimbos,
  })
  .strict();
export const DpRubricasViewSchema = z.object({ conferidoPeloContador: z.boolean(), rubricas: z.array(rubricaDefSchema) }).strict();

// ── cadastros de estrutura ──
export const DpLotacaoViewSchema = z.object({ id, unitId: id, codigo: z.string(), descricao: z.string(), ...carimbos }).strict();
export const DpCargoViewSchema = z
  .object({ id, nome: z.string(), cbo: z.string(), pisoEstadualResposta: z.string().nullable(), pisoEstadualFonte: z.string().nullable(), ...carimbos })
  .strict();
/** BE-INCR-DP-F2 item 68: `diasTrabalho` sai como lista, como entra no DTO. */
export const DpJornadaViewSchema = z
  .object({
    id,
    nome: z.string(),
    minutosSemanais: z.number().int(),
    tipoJornada: z.string(),
    diasTrabalho: z.array(z.enum(DIAS_SEMANA)),
    minutosPorDia: z.number().int().nullable(),
    tempoParcial: z.boolean(),
    descricao: z.string().nullable(),
    ...carimbos,
  })
  .strict();
/** BE-INCR-DP-F2 item 71: criar e editar devolvem os avisos da jornada contra a lei vigente hoje. */
export const DpJornadaComAvisosSchema = DpJornadaViewSchema.extend({
  avisos: z.array(z.object({ codigo: z.enum(['JORNADA_ACIMA_DO_LIMITE', 'REPOUSO_ABAIXO_DO_MINIMO']), mensagem: z.string() }).strict()),
});
export const DpSindicatoViewSchema = z.object({ id, cnpj: z.string(), nome: z.string(), ...carimbos }).strict();
export const DpConvencaoViewSchema = z
  .object({
    id,
    sindicatoId: id,
    identificacao: z.string(),
    vigenteDesde: data,
    vigenteAte: data.nullable(),
    fonte: z.string(),
    sindicatoPatronalId: id.nullable(),
    dataBaseMes: z.number().int().nullable(),
    temTabelaDeJornada: z.boolean().nullable(), // null = convenção anterior ao BE-INCR-DP-CONVENCAO, sem resposta
    exigeTermoRt: z.boolean().nullable(),
    ...carimbos,
  })
  .strict();
export const DpConvencaoParametroViewSchema = z
  .object({
    id,
    convencaoId: id,
    chave: z.string(),
    discriminador: z.string().nullable(),
    valorInt: cents,
    clausula: z.string(),
    vigenteDesde: data,
    vigenteAte: data.nullable(),
    regime: z.string(),
    admitidoDesde: data.nullable(),
    admitidoAte: data.nullable(),
    funcao: z.string().nullable(),
    instrumento: z.string().nullable(),
    ...carimbos,
  })
  .strict();
/** BE-INCR-DP-CONVENCAO PR-1 — a convenção do estabelecimento; `convencaoId` nulo = nenhuma se aplica, com o motivo. */
export const DpEstabelecimentoConvencaoViewSchema = z
  .object({
    id,
    unitId: id,
    convencaoId: id.nullable(),
    motivoNenhuma: z.string().nullable(),
    vigenteDesde: data,
    vigenteAte: data.nullable(),
    fonte: z.string(),
    ...carimbos,
  })
  .strict();
export const DpRepisCertificadoViewSchema = z
  .object({
    id,
    unitId: id,
    convencaoId: id,
    identificacao: z.string(),
    tipo: z.string(),
    adotaHoraExtraReduzida: z.boolean().nullable(),
    adotaAdicionalTempoReduzido: z.boolean().nullable(),
    motivoSoPiso: z.string().nullable(),
    beneficioConcedido: z.string().nullable(),
    certidaoBeneficio: z.string().nullable(),
    termoRtDesde: data.nullable(),
    termoRtAte: data.nullable(),
    desenquadradoDesde: data.nullable(),
    desenquadramentoMotivo: z.string().nullable(),
    vigenteDesde: data,
    vigenteAte: data,
    fonte: z.string(),
    ...carimbos,
  })
  .strict();

// ── trabalhador, vínculo e versão ──
/** Item 0.3 — o trabalhador fora do detalhe: sem o CPF inteiro. `pessoaOperacionalRemovida` = linha de `employees` apagada (D-6). */
export const DpTrabalhadorItemSchema = z
  .object({
    id,
    nome: z.string(),
    cpfMascarado: z.string(),
    nascimento: data,
    pcd: z.boolean(),
    employeeRef: z.string().nullable(),
    partnerId: z.string().nullable(),
    pessoaOperacionalRemovida: z.boolean(),
  })
  .strict();
export const DpTrabalhadorViewSchema = DpTrabalhadorItemSchema.omit({ cpfMascarado: true }).extend({ cpf: z.string(), origem: z.string(), ...carimbos });
export const DpVinculoViewSchema = z
  .object({
    id,
    trabalhadorId: id,
    unitId: id,
    matricula: z.string(),
    categoria: z.string(),
    dataInicio: data,
    dataTermino: data.nullable(),
    origem: z.string(),
    ...carimbos,
  })
  .strict();
/** Item 0.2 — a linha da lista de vínculos traz o nome do trabalhador. */
export const DpVinculoItemSchema = DpVinculoViewSchema.extend({ trabalhadorNome: z.string() });
export const DpVersaoViewSchema = z
  .object({
    id,
    vinculoId: id,
    vigenteDesde: data,
    vigenteAte: data.nullable(),
    lotacaoId: id,
    cargoId: id.nullable(),
    jornadaId: id.nullable(),
    sindicatoId: id.nullable(),
    salarioCents: cents,
    unidadeSalario: z.string(),
    ...carimbos,
  })
  .strict();
export const DpVinculoDetalheViewSchema = DpVinculoViewSchema.extend({ versoes: z.array(DpVersaoViewSchema) });

// ── eventos do trabalhador e do vínculo ──
export const DpDependenteViewSchema = z
  .object({
    id,
    trabalhadorId: id,
    nome: z.string(),
    cpfMascarado: z.string().nullable(),
    nascimento: data,
    tipo: z.string(),
    deduzIrrf: z.boolean(),
    salarioFamilia: z.boolean(),
    invalido: z.boolean(),
    vigenteDesde: data,
    vigenteAte: data.nullable(),
    ...carimbos,
  })
  .strict();
export const DpAfastamentoViewSchema = z
  .object({
    id,
    vinculoId: id,
    motivo: z.string(),
    inicio: data,
    fim: data.nullable(),
    observacao: z.string().nullable(),
    dataFato: data.nullable(),
    responsavelSobrevivente: z.boolean().nullable(),
    // Derivados (BE-INCR-DP-PATERNIDADE item 14): fora da licença-paternidade, `null` e lista vazia.
    estabilidadeAte: data.nullable(),
    avisos: z.array(z.object({ codigo: z.enum(PATERNIDADE_AVISO_CODIGOS), detalhe: z.string() }).strict()),
    ...carimbos,
  })
  .strict();
export const DpFeriasImplantacaoViewSchema = z
  .object({ id, vinculoId: id, aquisitivoInicio: data, diasGozados: z.number().int(), fonte: z.string(), informadoPorId: id, ...carimbos })
  .strict();
export const DpFeriasViewSchema = z
  .object({
    vinculoId: id,
    natureza: z.enum(['EMPREGO', 'TSVE']),
    dataRef: data,
    periodos: z.array(
      z
        .object({ aquisitivoInicio: data, aquisitivoFim: data, concessivoFim: data, diasGozadosImplantados: z.number().int().nullable() })
        .strict(),
    ),
  })
  .strict();
export const DpLancamentoViewSchema = z
  .object({
    id,
    vinculoId: id,
    competencia: z.string(),
    rubrica: z.string(),
    data: data.nullable(),
    quantidadeMin: z.number().int().nullable(),
    valorCents: cents.nullable(),
    origem: z.string(),
    moduloKey: z.string().nullable(),
    observacao: z.string().nullable(),
    informadoPorId: id,
    ...carimbos,
  })
  .strict();
export const DpOutraRemuneracaoViewSchema = z
  .object({
    id,
    vinculoId: id,
    competencia: z.string(),
    remuneracaoCents: cents,
    contribuicaoCents: cents,
    ordem: z.string(),
    categoriaOutraFonte: z.string(),
    cnpjOutroEmpregador: z.string(),
    documento: z.string(),
    informadoPorId: id,
    ...carimbos,
  })
  .strict();

// ── listas paginadas (item 0.1) ──
export const DpLotacoesPaginaSchema = pagina(DpLotacaoViewSchema);
export const DpCargosPaginaSchema = pagina(DpCargoViewSchema);
export const DpJornadasPaginaSchema = pagina(DpJornadaViewSchema);
export const DpSindicatosPaginaSchema = pagina(DpSindicatoViewSchema);
export const DpConvencoesPaginaSchema = pagina(DpConvencaoViewSchema);
export const DpEstabelecimentoConvencoesPaginaSchema = pagina(DpEstabelecimentoConvencaoViewSchema);
export const DpRepisCertificadosPaginaSchema = pagina(DpRepisCertificadoViewSchema);
export const DpTrabalhadoresPaginaSchema = pagina(DpTrabalhadorItemSchema);
export const DpVinculosPaginaSchema = pagina(DpVinculoItemSchema);

export type DpPagina<T> = { items: T[]; total: number; page: number; limit: number };

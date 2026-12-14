#!/usr/bin/env node
// Valida harness.config.json contra o schema e, com --derivar, preenche `variaveis` (os {{NOMES}} dos templates).
// Uso:
//   node validar-config.mjs [--config harness.config.json] [--schema <caminho>] [--derivar] [--escrever]
// Saída: 0 = válido · 1 = inválido (lista de erros em stderr) · 2 = uso errado / arquivo ilegível.
// Sem dependências: implementa só o subconjunto de JSON Schema usado em harness.config.schema.json
// (type, enum, const, required, properties, items, minimum, maximum).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const tipoDe = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const confere = (tipo, v) => {
  const t = tipoDe(v);
  return tipo === t || (tipo === 'number' && t === 'integer');
};

export function validar(valor, schema, caminho = '$', erros = []) {
  if ('const' in schema && valor !== schema.const) erros.push(`${caminho}: esperado ${JSON.stringify(schema.const)}, veio ${JSON.stringify(valor)}`);
  if (schema.enum && !schema.enum.includes(valor)) erros.push(`${caminho}: ${JSON.stringify(valor)} fora de ${JSON.stringify(schema.enum)}`);
  if (schema.type) {
    const tipos = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!tipos.some((t) => confere(t, valor))) {
      erros.push(`${caminho}: tipo ${tipoDe(valor)} não está em ${JSON.stringify(tipos)}`);
      return erros;
    }
  }
  if (typeof valor === 'number') {
    if (schema.minimum !== undefined && valor < schema.minimum) erros.push(`${caminho}: ${valor} < mínimo ${schema.minimum}`);
    if (schema.maximum !== undefined && valor > schema.maximum) erros.push(`${caminho}: ${valor} > máximo ${schema.maximum}`);
  }
  if (valor && typeof valor === 'object' && !Array.isArray(valor)) {
    for (const k of schema.required ?? []) if (!(k in valor)) erros.push(`${caminho}.${k}: obrigatório e ausente`);
    for (const [k, sub] of Object.entries(schema.properties ?? {})) if (k in valor) validar(valor[k], sub, `${caminho}.${k}`, erros);
  }
  if (Array.isArray(valor) && schema.items) valor.forEach((v, i) => validar(v, schema.items, `${caminho}[${i}]`, erros));
  return erros;
}

const junta = (a) => (Array.isArray(a) ? a.join(', ') : String(a ?? ''));

/** Deriva os {{NOMES}} dos templates a partir dos campos estruturados. O que já está em `variaveis` vence. */
export function derivar(c) {
  const f = c.arquitetura?.fronteiras ?? [];
  const m = c.capacidade?.modelos ?? {};
  const base = {
    PROJETO: c.projeto?.nome,
    ESTRUTURA: c.projeto?.estrutura ?? junta(c.stack?.linguagens),
    DETALHE: 'CLAUDE-DETALHE',
    VAULT_OU_PASTA: 'docs/memoria',
    BASE_BRANCH: c.convencoes?.branch_base,
    OWNER: c.projeto?.dono,
    ORACLE: c.risco?.oraculo?.descricao,
    FONTE: c.risco?.oraculo?.fonte ?? c.risco?.oraculo?.descricao,
    LAYERS: junta((c.arquitetura?.camadas ?? []).join(' → ')),
    CHECK_ARCH_CMD: c.arquitetura?.verificador,
    TYPECHECK_CMD: c.qualidade?.typecheck,
    TEST_SCOPED_CMD: c.qualidade?.teste_escopo,
    DEPS_CMD: c.qualidade?.deps_cmd ?? 'instalação reprodutível pelo lockfile (depósito compartilhado entre worktrees)',
    MIGRATE_CMD: c.ci_cd?.migracoes?.cmd ?? 'migrate',
    PERMISSION_MODE: ['alta','regulada'].includes(c.risco?.criticidade) ? 'default' : 'acceptEdits',
    SKILL_AUDIT_CMD: 'node .claude/skills/_harness/bin/auditar-harness.mjs',
    TESTE_COMPLETO_CMD: c.qualidade?.teste_completo,
    DOR_MIN: String(c.qualidade?.dor_min_criterios ?? 3),
    CI_DOR_STEP: ['N1', 'N2', 'N3'].includes(c.fluxo?.nivel)
      ? ['- name: DoR gate (BRIEF novo exige critérios de aceite)', "  if: github.event_name == 'pull_request'", '  run: node scripts/dor-gate.mjs --base origin/${{ github.base_ref }}'].join('\n')
      : '# DoR gate: não instalado no nível N0',
    CI_DOR_GITLAB: ['N1', 'N2', 'N3'].includes(c.fluxo?.nivel)
      ? `- 'if [ "$CI_PIPELINE_SOURCE" = "merge_request_event" ]; then git fetch origin "$CI_MERGE_REQUEST_TARGET_BRANCH_NAME"; node scripts/dor-gate.mjs --base "origin/$CI_MERGE_REQUEST_TARGET_BRANCH_NAME"; fi'`
      : '# DoR gate: não instalado no nível N0',
    MAX_RODADAS: String(c.fluxo?.revisao?.max_rodadas ?? 3),
    LIMITE_LOTE: String(c.fluxo?.lacunas?.limite_lote ?? 5),
    MAX_SESSOES_DIA: String(c.capacidade?.max_sessoes_dia ?? ''),
    MAX_SUBAGENTES: String(c.capacidade?.max_subagentes ?? ''),
    TETO_DESPACHOS: String(c.fluxo?.lacunas?.teto_despachos ?? 3),
    JANELAS_REVISOR: (c.fluxo?.turnos?.revisor ?? []).join(' e ') || 'sob demanda',
    HORARIO_MAESTRO: c.fluxo?.turnos?.maestro ?? 'sob demanda',
    LACUNAS_CMD: 'node scripts/lacunas.mjs',
    CLAUDE_LACUNAS_LINHA: ['N1', 'N2', 'N3'].includes(c.fluxo?.nivel)
      ? '- **Lacuna fora do escopo:** não fica no relatório — registre com `node scripts/lacunas.mjs add` (matriz de eixos).'
      : '- **Lacuna fora do escopo:** não fica no relatório — registre em `docs/plano/lacunas.md` (a fila mecânica só existe a partir do nível N1).',
    CLAUDE_MERGE_BLOCO: ['N2', 'N3'].includes(c.fluxo?.nivel)
      ? '- `node scripts/classe-risco.mjs pr <n>`: Verde → quem tem a vez de mergear mergeia (squash); Vermelho → revisão independente antes.\n- Trabalho com 2+ PRs vive em `integration/<slug>`. Sessão aberta por sessão não abre outra: propõe cartão.'
      : `- Merge: ${c.projeto?.dono ?? 'o dono'} decide; PR vermelho pede revisão independente antes.\n- Sessão aberta por sessão não abre outra: propõe cartão.`,
    DOMINIOS: (c.fluxo?.lacunas?.dominios ?? []).join('|'),
    HEAVY_SLOTS: String(c.capacidade?.vagas_pesadas ?? ''),
    TOKENS_SESSAO: `${Math.round((c.capacidade?.tokens_sessao ?? 0) / 1000)}k`,
    MODELO_PLANEJAMENTO: m.planejamento,
    MODELO_MEDIO: m.implementacao,
    MODELO_FORTE: m.revisao,
    MODELO_BARATO: m.barato,
    CONTRATOS_DE_GERACAO: 'docs/contratos/GENERATION_CONTRACTS.md',
    CASO_A: f[0]?.se ?? 'não definido',
    TECNOLOGIA_A: f[0]?.entao ?? 'não definido',
    CASO_B: f[1]?.se ?? 'não definido',
    TECNOLOGIA_B: f[1]?.entao ?? 'não definido',
    LISTA_DE_PARE: (c.arquitetura?.stop ?? []).map((s) => s.pare_se).join('; ') || 'não definido',
  };
  return { ...Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined && v !== '')), ...(c.variaveis ?? {}) };
}

function main(argv) {
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
  const arquivo = path.resolve(opt('--config', 'harness.config.json'));
  const schemaPath = path.resolve(opt('--schema', path.join(AQUI, '..', 'schema', 'harness.config.schema.json')));
  let cfg, schema;
  try { cfg = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (e) { console.error(`config ilegível (${arquivo}): ${e.message}`); return 2; }
  try { schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8')); } catch (e) { console.error(`schema ilegível (${schemaPath}): ${e.message}`); return 2; }
  if (argv.includes('--derivar')) {
    cfg.variaveis = derivar(cfg);
    if (argv.includes('--escrever')) fs.writeFileSync(arquivo, JSON.stringify(cfg, null, 2) + '\n');
  }
  const erros = validar(cfg, schema);
  if (erros.length) { console.error(`INVÁLIDO (${erros.length}):\n- ${erros.join('\n- ')}`); return 1; }
  console.log(`válido${argv.includes('--derivar') ? ` · ${Object.keys(cfg.variaveis).length} variáveis derivadas` : ''}`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));

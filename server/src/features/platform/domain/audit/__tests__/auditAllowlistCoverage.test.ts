/**
 * CLASS GATE — todo eventType que um domínio EMITE está no catálogo de eventos DELE (PAIS-NA-BORDA F2, item 15).
 *
 * Por que existe: `canonicalizeAuditPayload` LANÇA para evento desconhecido, e `AuditService.append` roda DENTRO da transação da
 * escrita. Evento emitido e não declarado não degrada: dá 500 e desfaz a operação inteira. Os testes unit dos serviços mockam o
 * `AuditService`, então o catálogo nunca é exercitado ali; foi assim que INCR-COUNTERPARTY, INCR-DIM-COMPLETENESS e as escritas de
 * conciliação e SPED saíram quebradas com a suíte verde e revisão independente.
 *
 * Como varre: lê a árvore sintática de cada `.ts` de produção, acha cada propriedade `eventType` de objeto e resolve o valor:
 * literal, ternário, template, constante ou parâmetro. Parâmetro é seguido até quem chama a função, porque o DP, os
 * funcionários e a conta do usuário só emitem por função auxiliar. Valor que não se resolve REPROVA, em vez de passar calado.
 */
import { readFileSync, readdirSync } from 'fs';
import { join, relative, sep } from 'path';
import ts from 'typescript';
import { AUDIT_EVENT_CATALOG } from '../../../../../lib/factory';
import type { AuditEventCatalog } from '../../../models/AuditEventCatalog';

const SRC = join(__dirname, '..', '..', '..', '..', '..'); // server/src
const CATALOGO = /^features\/([^/]+)\/(?:paises\/[^/]+\/)?domain\/audit\/\w+AuditEvents\.ts$/;

const arquivos = (readdirSync(SRC, { recursive: true }) as string[])
  .map((rel) => rel.split(sep).join('/'))
  .filter((rel) => rel.endsWith('.ts') && !rel.endsWith('.d.ts') && !rel.includes('__tests__/'));

/** Catálogos achados no disco, por domínio (centro e países juntos): é o que o domínio declara. */
const declarados = new Map<string, Set<string>>();
for (const rel of arquivos) {
  const dominio = CATALOGO.exec(rel)?.[1];
  if (!dominio) continue;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const catalogos = Object.values(require(join(SRC, rel)) as Record<string, AuditEventCatalog>);
  const eventos = declarados.get(dominio) ?? new Set<string>();
  catalogos.flatMap((c) => Object.keys(c)).forEach((e) => eventos.add(e));
  declarados.set(dominio, eventos);
}

const fontes = arquivos
  .filter((rel) => !CATALOGO.test(rel))
  .map((rel) => ({ rel, texto: readFileSync(join(SRC, rel), 'utf8') }));

/** `const X = 'a.b'` de todo o código, por nome (o evento costuma morar no model, longe de quem emite). */
const constantes = new Map<string, Set<string>>();
for (const { texto } of fontes) {
  for (const [, nome, valor] of texto.matchAll(/\bconst ([A-Z][A-Z0-9_]*)(?:: \w+)? = '([a-z0-9_.]+)'/g)) {
    constantes.set(nome, (constantes.get(nome) ?? new Set()).add(valor));
  }
}

type Funcao = ts.FunctionLikeDeclaration;
interface Achado {
  eventos: string[];
  naoResolvidos: string[];
}

function varre({ rel, texto }: { rel: string; texto: string }): Achado {
  const raiz = ts.createSourceFile(rel, texto, ts.ScriptTarget.Latest, true);
  const eventos: string[] = [];
  const naoResolvidos: string[] = [];
  const nos: ts.Node[] = [];
  (function desce(no: ts.Node) {
    nos.push(no);
    no.forEachChild(desce);
  })(raiz);

  const falha = (no: ts.Node): string[] => {
    naoResolvidos.push(`${rel}:${raiz.getLineAndCharacterOfPosition(no.getStart()).line + 1} ${no.getText().slice(0, 80)}`);
    return [];
  };

  /** Valores que um tipo literal (`'a' | 'b'`) admite; `null` se o tipo não é união de literais. */
  const literaisDoTipo = (tipo: ts.TypeNode | undefined): string[] | null => {
    if (!tipo) return null;
    const partes = ts.isUnionTypeNode(tipo) ? [...tipo.types] : [tipo];
    const valores = partes.map((p) => (ts.isLiteralTypeNode(p) && ts.isStringLiteral(p.literal) ? p.literal.text : null));
    if (valores.every((v): v is string => v !== null)) return valores;
    if (partes.length === 1 && ts.isTypeReferenceNode(tipo)) {
      const alias = nos.find((n): n is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(n) && n.name.text === tipo.typeName.getText());
      return alias ? literaisDoTipo(alias.type) : null;
    }
    return null;
  };

  const nomeDa = (f: Funcao): string | undefined =>
    f.name?.getText() ?? (ts.isVariableDeclaration(f.parent) ? f.parent.name.getText() : undefined);

  const parametro = (nome: string, de: ts.Node): string[] | null => {
    for (let no: ts.Node | undefined = de.parent; no; no = no.parent) {
      if (!ts.isFunctionLike(no) || !('body' in no)) continue;
      const f = no as Funcao;
      const i = f.parameters.findIndex((p) => p.name.getText() === nome);
      if (i < 0) continue;
      const doTipo = literaisDoTipo(f.parameters[i].type);
      if (doTipo) return doTipo;
      const chamadas = nos.filter(
        (n): n is ts.CallExpression => ts.isCallExpression(n) && n.expression.getText().split('.').pop() === nomeDa(f),
      );
      return chamadas.length ? chamadas.flatMap((c) => (c.arguments[i] ? resolve(c.arguments[i]) : falha(c))) : null;
    }
    return null;
  };

  const resolve = (expr: ts.Expression): string[] => {
    if (ts.isStringLiteralLike(expr)) return [expr.text];
    if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr)) return resolve(expr.expression);
    if (ts.isConditionalExpression(expr)) return [...resolve(expr.whenTrue), ...resolve(expr.whenFalse)];
    if (ts.isTemplateExpression(expr)) {
      return expr.templateSpans.reduce<string[]>(
        (antes, vao) => antes.flatMap((a) => resolve(vao.expression).map((v) => a + v + vao.literal.text)),
        [expr.head.text],
      );
    }
    if (ts.isIdentifier(expr)) return parametro(expr.text, expr) ?? [...(constantes.get(expr.text) ?? falha(expr))];
    // `input.eventType`: repassa um objeto cujo literal já foi lido onde nasceu.
    if (ts.isPropertyAccessExpression(expr) && expr.name.text === 'eventType') return [];
    return falha(expr);
  };

  for (const no of nos) {
    if (ts.isPropertyAssignment(no) && no.name.getText() === 'eventType') eventos.push(...resolve(no.initializer));
    if (ts.isShorthandPropertyAssignment(no) && no.name.text === 'eventType') eventos.push(...resolve(no.name));
  }
  return { eventos, naoResolvidos };
}

/** Domínio → eventos que ele emite. Fora de `features/` (jobs, lib) a chave é `null`: não é domínio e não declara catálogo. */
const emitidos = new Map<string | null, Set<string>>();
const naoResolvidos: string[] = [];
for (const fonte of fontes.filter((f) => f.texto.includes('eventType'))) {
  const dominio = /^features\/([^/]+)\//.exec(fonte.rel)?.[1] ?? null;
  const achado = varre(fonte);
  naoResolvidos.push(...achado.naoResolvidos);
  const eventos = emitidos.get(dominio) ?? new Set<string>();
  achado.eventos.forEach((e) => eventos.add(e));
  if (eventos.size) emitidos.set(dominio, eventos);
}

describe('cobertura do catálogo de auditoria (class gate)', () => {
  it('todo `eventType` do código se resolve num valor', () => {
    expect(naoResolvidos).toEqual([]);
  });

  it('a soma da factory tem exatamente o que os domínios declaram: catálogo novo não fica de fora', () => {
    const doDisco = [...declarados.values()].flatMap((eventos) => [...eventos]).sort();
    expect(Object.keys(AUDIT_EVENT_CATALOG).sort()).toEqual(doDisco);
  });

  // Guarda do próprio varredor: domínio com catálogo e zero evento achado é varredor cego, não domínio em ordem.
  it.each([...declarados.keys()])('%s: o varredor acha evento emitido', (dominio) => {
    expect(emitidos.get(dominio)?.size ?? 0).toBeGreaterThan(0);
  });

  it.each([...emitidos.keys()].filter((d): d is string => d !== null))('%s: todo evento emitido está no catálogo dele', (dominio) => {
    expect([...emitidos.get(dominio)!].filter((e) => !declarados.get(dominio)?.has(e)).sort()).toEqual([]);
  });

  it('fora dos domínios (jobs, lib): todo evento emitido está em algum catálogo', () => {
    expect([...(emitidos.get(null) ?? [])].filter((e) => !(e in AUDIT_EVENT_CATALOG)).sort()).toEqual([]);
  });

  it('o varredor acha os eventos do bug de origem e os que só saem por função auxiliar', () => {
    for (const [dominio, evento] of [
      ['accounting', 'entry.posted'],
      ['accounting', 'counterparty.created'],
      ['accounting', 'collection_charge.created'],
      ['dp', 'dp.lotacao.updated'],
      ['tenantAccess', 'tenant.role.upserted'],
      ['users', 'recovery_phone.set'],
    ]) {
      expect(emitidos.get(dominio)).toContain(evento);
    }
  });
});

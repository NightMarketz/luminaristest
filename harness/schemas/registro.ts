import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { CodigoSaida } from './codigo-saida.ts';
import { Estado } from './estado.ts';
import { EstadoTarefa } from './estado-tarefa.ts';
import { Evento } from './evento.ts';
import { FrontCobertura } from './front-cobertura.ts';
import { InputEnvelope } from './input-envelope.ts';
import { Limites } from './limites.ts';
import { LinhaAuditoria } from './linha-auditoria.ts';
import { ManifestoRelease } from './manifesto-release.ts';
import { Manifesto } from './manifesto.ts';
import { OutputEnvelope } from './output-envelope.ts';

/** Nome do esquema = nome do arquivo `.ts` e do `json/<nome>.schema.json`. */
export const ESQUEMAS: Readonly<Record<string, z.ZodType>> = {
  'codigo-saida': CodigoSaida,
  estado: Estado,
  evento: Evento,
  'input-envelope': InputEnvelope,
  'output-envelope': OutputEnvelope,
  'estado-tarefa': EstadoTarefa,
  'linha-auditoria': LinhaAuditoria,
  limites: Limites,
  manifesto: Manifesto,
  'manifesto-release': ManifestoRelease,
  'front-cobertura': FrontCobertura,
};

/**
 * JSON Schema de cada contrato, por nome de arquivo. `io: 'input'` descreve o que o Zod aceita ler. O `refine` do
 * OutputEnvelope (`BLOCKED_AMBIGUITY` exige `bloqueio`) não tem forma em JSON Schema: quem valida é o Zod.
 */
export function gerar(): Map<string, string> {
  return new Map(Object.entries(ESQUEMAS).map(([nome, esquema]) => [
    `${nome}.schema.json`,
    `${JSON.stringify(z.toJSONSchema(esquema, { io: 'input' }), null, 2)}\n`,
  ]));
}

const doDisco = (arquivo: string): string => readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');

/** O que impede `pasta` de estar em sincronia com o Zod: uma linha por arquivo ausente, diferente ou sobrando. */
export function divergencias(pasta: string): string[] {
  const gerados = gerar();
  const faltas: string[] = [];
  for (const [arquivo, conteudo] of gerados) {
    const caminho = join(pasta, arquivo);
    if (!existsSync(caminho)) faltas.push(`ausente: ${arquivo}`);
    else if (doDisco(caminho) !== conteudo) faltas.push(`diferente: ${arquivo}`);
  }
  const sobrando = existsSync(pasta) ? readdirSync(pasta).filter((a) => !gerados.has(a)) : [];
  return [...faltas, ...sobrando.map((a) => `sobrando: ${a}`)];
}

export function gravar(pasta: string): void {
  mkdirSync(pasta, { recursive: true });
  const gerados = gerar();
  for (const antigo of readdirSync(pasta)) if (!gerados.has(antigo)) rmSync(join(pasta, antigo));
  for (const [arquivo, conteudo] of gerados) writeFileSync(join(pasta, arquivo), conteudo);
}

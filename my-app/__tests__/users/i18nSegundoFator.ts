import pt from '../../public/locales/pt/common.json';

/** `t` de verdade sobre o `pt/common.json`: a asserção lê o texto que a pessoa lê. Chave sem texto volta como chave. */
export function tPt(key: string, options?: unknown): string {
  let node: unknown = pt;
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part];
  if (typeof node !== 'string') return typeof options === 'string' ? options : key;
  const values = (typeof options === 'object' && options !== null ? options : {}) as Record<string, unknown>;
  return node.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(values[name]));
}

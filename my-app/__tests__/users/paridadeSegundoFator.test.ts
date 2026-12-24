import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pt from '../../public/locales/pt/common.json';
import en from '../../public/locales/en/common.json';

/** SEGUNDO-FATOR item 32: as chaves existem em pt e en, e toda chave que o código pede tem texto. */
const root = join(__dirname, '../..');
const dir = join(root, 'features/users/security');
const sources = readdirSync(dir)
  .filter((name) => /\.tsx?$/.test(name))
  .map((name) => join(dir, name))
  .concat(join(root, 'pages/users/login.tsx'), join(root, 'pages/users/profile.tsx'));

describe('textos do segundo fator', () => {
  it('pt e en têm as mesmas chaves', () => {
    expect(Object.keys(en.secondFactor).sort()).toEqual(Object.keys(pt.secondFactor).sort());
  });

  it('nenhuma chave pedida pelo código fica sem texto', () => {
    const asked = sources.flatMap((file) =>
      Array.from(readFileSync(file, 'utf8').matchAll(/['"]secondFactor\.(\w+)['"]/g), (match) => match[1]),
    );
    expect(asked.length).toBeGreaterThan(10);
    const missing = asked.filter((key) => !(key in pt.secondFactor));
    expect(missing).toEqual([]);
  });
});

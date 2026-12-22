/**
 * Todo `jobs/*Scheduler.ts` precisa ser iniciado no bootstrap: um scheduler novo esquecido nunca rodaria, sem aviso.
 * Os arquivos vêm da pasta, sem lista à mão; o `server.ts` é lido como texto (importá-lo subiria o servidor).
 */
import fs from 'node:fs';
import path from 'node:path';

const jobsDir = path.join(__dirname, '..');
const schedulers = fs.readdirSync(jobsDir).filter((f) => /Scheduler\.ts$/.test(f));

const server = fs
  .readFileSync(path.join(jobsDir, '..', 'server.ts'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const bootstrap = /async function bootstrap\(\)[\s\S]*?^\}/m.exec(server)?.[0] ?? '';

describe('bootstrap inicia todos os schedulers', () => {
  it('acha os schedulers e o corpo do bootstrap', () => {
    expect(schedulers.length).toBeGreaterThan(0);
    expect(bootstrap).toContain('app.listen(');
  });

  it.each(schedulers)('%s tem .start() no bootstrap', (file) => {
    const source = fs.readFileSync(path.join(jobsDir, file), 'utf8');
    const instance = /export const (\w+Scheduler)\b/.exec(source)?.[1];
    expect(instance).toBeDefined();
    expect(bootstrap).toMatch(new RegExp(`\\b${instance}\\.start\\(\\)`));
  });
});

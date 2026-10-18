import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_REPORTS = 50;

// Salva o relatório enviado pela página /diagnostico/ como evidência dos testes no aparelho.
// O conteúdo é só armazenado como JSON; nunca é executado nem exibido como HTML.
export function saveDiagnosticReport(dir, report, meta) {
  mkdirSync(dir, { recursive: true });
  const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(3).toString('hex')}`;
  const file = join(dir, `${id}.json`);
  writeFileSync(file, JSON.stringify({ recebido: meta, relatorio: report }, null, 2));

  const files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort();
  for (const name of files.slice(0, Math.max(0, files.length - MAX_REPORTS))) {
    rmSync(join(dir, name), { force: true });
  }
  return { id, file };
}

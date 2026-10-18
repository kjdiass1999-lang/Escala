import { join } from 'node:path';
import { createExecutor } from './actions/executor.js';
import { createDisplayRegistry, createPairingStore } from './auth.js';
import { createClaudeClient } from './claude/client.js';
import { createClaudeInterpreter } from './claude/interpreter.js';
import { createDemoInterpreter } from './demo-interpreter.js';
import { createPlatformAdapter } from './platform/index.js';
import { createClaudeSearch } from './search/claude-search.js';
import { createStateStore } from './state.js';
import { createUsageTracker } from './usage.js';

// Monta os serviços compartilhados pelos servidores HTTP e HTTPS. Os testes trocam
// qualquer peça por uma versão falsa através de `overrides`.
export function createServices(config, overrides = {}) {
  const claude = overrides.claude ?? createClaudeClient(config);
  const interpreter =
    overrides.interpreter ??
    (config.interpreter === 'demo' ? createDemoInterpreter() : createClaudeInterpreter({ claude, config }));
  const search = overrides.search ?? createClaudeSearch({ claude, config });
  const platform = overrides.platform ?? createPlatformAdapter(config.platformAdapter);

  return {
    claude,
    interpreter,
    search,
    platform,
    executor: overrides.executor ?? createExecutor({ search, platform }),
    state: overrides.state ?? createStateStore(),
    usage: overrides.usage ?? createUsageTracker({ config, file: join(config.dataDir, 'uso.json') }),
    displays: overrides.displays ?? createDisplayRegistry({ file: join(config.dataDir, 'telas.json') }),
    pairing: overrides.pairing ?? createPairingStore(),
  };
}

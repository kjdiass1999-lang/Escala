import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { loadConfig, loadEnvFile } from './config.js';
import { ConfigError } from './errors.js';
import { createServices } from './services.js';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
loadEnvFile(resolve(rootDir, '.env'));

let config;
try {
  config = loadConfig(process.env, { rootDir });
} catch (err) {
  if (!(err instanceof ConfigError)) throw err;
  console.error(`\n${err.message}\n`);
  if (err.problems.some((problem) => problem.startsWith('ACCESS_TOKEN'))) {
    console.error(`Sugestão de ACCESS_TOKEN gerada agora (copie para o .env): ${randomBytes(18).toString('base64url')}\n`);
  }
  console.error('Veja o arquivo .env.example e o README.md.\n');
  process.exit(1);
}

function lanAddresses() {
  const addresses = [];
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses.length > 0 ? addresses : ['IP-DO-COMPUTADOR'];
}

const services = createServices(config);
const servers = [];

const httpApp = await buildApp(config, services);
await httpApp.listen({ host: config.host, port: config.port });
servers.push(httpApp);

let httpsApp = null;
if (config.httpsCertFile) {
  httpsApp = await buildApp(config, services, {
    https: { cert: readFileSync(config.httpsCertFile), key: readFileSync(config.httpsKeyFile) },
  });
  await httpsApp.listen({ host: config.host, port: config.httpsPort });
  servers.push(httpsApp);
}

const lines = ['', 'Claude TV rodando.', ''];
for (const ip of lanAddresses()) {
  const phone = httpsApp ? `https://${ip}:${config.httpsPort}/controle/` : `http://${ip}:${config.port}/controle/`;
  lines.push(`  Celular:      ${phone}`);
  lines.push(`  TV:           http://${ip}:${config.port}/tv/`);
  lines.push(`  Diagnóstico:  http://${ip}:${config.port}/diagnostico/`);
  lines.push('');
}
if (config.interpreter === 'demo') {
  lines.push('  MODO DEMONSTRAÇÃO: nenhuma chamada à API do Claude será feita.');
} else if (!config.anthropicApiKey) {
  lines.push('  Atenção: ANTHROPIC_API_KEY não definida. Os comandos vão falhar até você configurar a chave.');
} else {
  lines.push(`  Modelo: ${config.claudeModel} (esforço ${config.claudeEffort}).`);
}
if (!httpsApp) {
  lines.push('  Sem HTTPS: o microfone do navegador do celular não funciona; use o microfone do teclado.');
}
lines.push('');
console.log(lines.join('\n'));

async function shutdown() {
  await Promise.allSettled(servers.map((server) => server.close()));
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { ConfigError } from './errors.js';

export const DEFAULT_MODEL = 'claude-opus-5-5';

// Lê o .env sem sobrescrever variáveis que já existem no ambiente.
export function loadEnvFile(path, env = process.env) {
  if (!existsSync(path)) return false;
  const parsed = parseEnv(readFileSync(path, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (env[key] === undefined) env[key] = value;
  }
  return true;
}

export function loadConfig(env = process.env, { rootDir = process.cwd() } = {}) {
  const problems = [];
  const text = (name, fallback = '') => (env[name] ?? '').trim() || fallback;

  const int = (name, fallback, min, max) => {
    const raw = text(name);
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(`${name} deve ser um número inteiro entre ${min} e ${max} (recebido: "${raw}").`);
      return fallback;
    }
    return value;
  };

  const num = (name, fallback, min, max) => {
    const raw = text(name);
    if (!raw) return fallback;
    const value = Number(raw.replace(',', '.'));
    if (!Number.isFinite(value) || value < min || value > max) {
      problems.push(`${name} deve ser um número entre ${min} e ${max} (recebido: "${raw}").`);
      return fallback;
    }
    return value;
  };

  const bool = (name, fallback) => {
    const raw = text(name).toLowerCase();
    if (!raw) return fallback;
    if (['1', 'true', 'sim', 'yes', 'on'].includes(raw)) return true;
    if (['0', 'false', 'nao', 'não', 'no', 'off'].includes(raw)) return false;
    problems.push(`${name} deve ser true ou false (recebido: "${raw}").`);
    return fallback;
  };

  const oneOf = (name, options, fallback) => {
    const raw = text(name).toLowerCase();
    if (!raw) return fallback;
    if (!options.includes(raw)) {
      problems.push(`${name} deve ser um destes valores: ${options.join(', ')} (recebido: "${raw}").`);
      return fallback;
    }
    return raw;
  };

  const list = (name, fallback) => {
    const raw = text(name);
    if (!raw) return fallback;
    return raw.split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  };

  const claudeModel = text('CLAUDE_MODEL', DEFAULT_MODEL);
  // Fallback no servidor para recusas: não existe para os modelos Haiku.
  const fallbackMode = oneOf('CLAUDE_FALLBACKS', ['default', 'off'], claudeModel.startsWith('claude-haiku') ? 'off' : 'default');

  const config = {
    rootDir,
    host: text('HOST', '0.0.0.0'),
    port: int('PORT', 3000, 1, 65535),
    httpsPort: int('HTTPS_PORT', 3443, 1, 65535),
    httpsCertFile: text('HTTPS_CERT_FILE') ? resolve(rootDir, text('HTTPS_CERT_FILE')) : '',
    httpsKeyFile: text('HTTPS_KEY_FILE') ? resolve(rootDir, text('HTTPS_KEY_FILE')) : '',
    accessToken: text('ACCESS_TOKEN'),
    interpreter: oneOf('INTERPRETER', ['claude', 'demo'], 'claude'),
    anthropicApiKey: text('ANTHROPIC_API_KEY'),
    claudeModel,
    claudeEffort: oneOf('CLAUDE_EFFORT', ['low', 'medium', 'high', 'xhigh', 'max'], 'low'),
    claudeFallbacks: fallbackMode === 'default',
    claudeTimeoutMs: int('CLAUDE_TIMEOUT_MS', 20000, 1000, 120000),
    searchEnabled: bool('SEARCH_ENABLED', true),
    webSearchTool: text('WEB_SEARCH_TOOL', 'web_search_20250305'),
    searchMaxUses: int('SEARCH_MAX_USES', 2, 1, 5),
    searchTimeoutMs: int('SEARCH_TIMEOUT_MS', 45000, 5000, 180000),
    searchCountry: text('SEARCH_COUNTRY', 'BR').toUpperCase(),
    videoSearchDomains: list('VIDEO_SEARCH_DOMAINS', ['youtube.com']),
    timezone: text('TIMEZONE', 'America/Sao_Paulo'),
    dailyMaxCommands: int('DAILY_MAX_COMMANDS', 200, 1, 100000),
    dailyMaxCostUsd: num('DAILY_MAX_COST_USD', 2, 0.01, 1000),
    priceInputPerMTok: text('PRICE_INPUT_PER_MTOK') ? num('PRICE_INPUT_PER_MTOK', 0, 0, 1000) : null,
    priceOutputPerMTok: text('PRICE_OUTPUT_PER_MTOK') ? num('PRICE_OUTPUT_PER_MTOK', 0, 0, 1000) : null,
    rateLimitPerMinute: int('RATE_LIMIT_PER_MINUTE', 10, 1, 1000),
    maxInputChars: int('MAX_INPUT_CHARS', 500, 10, 2000),
    platformAdapter: text('PLATFORM_ADAPTER', 'nenhum').toLowerCase(),
    dataDir: resolve(rootDir, text('DATA_DIR', 'data')),
    logLevel: oneOf('LOG_LEVEL', ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'], 'info'),
    logTranscripts: bool('LOG_TRANSCRIPTS', false),
  };

  if (config.accessToken.length < 16) {
    problems.push('ACCESS_TOKEN precisa ter pelo menos 16 caracteres (é o código de acesso do celular).');
  }
  if (Boolean(config.httpsCertFile) !== Boolean(config.httpsKeyFile)) {
    problems.push('Defina HTTPS_CERT_FILE e HTTPS_KEY_FILE juntos (ou nenhum dos dois).');
  }
  for (const file of [config.httpsCertFile, config.httpsKeyFile]) {
    if (file && !existsSync(file)) problems.push(`Arquivo de certificado não encontrado: ${file}`);
  }
  if (config.httpsCertFile && config.httpsPort === config.port) {
    problems.push('HTTPS_PORT precisa ser diferente de PORT.');
  }
  if (!/^[A-Z]{2}$/.test(config.searchCountry)) {
    problems.push('SEARCH_COUNTRY deve ser um código de país com duas letras (ex.: BR).');
  }
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: config.timezone });
  } catch {
    problems.push(`TIMEZONE inválido: "${config.timezone}" (ex.: America/Sao_Paulo).`);
  }

  if (problems.length > 0) throw new ConfigError(problems);
  return Object.freeze(config);
}

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { AppError } from './errors.js';

// Preços em US$ por milhão de tokens, conferidos em 18/10/2026 em
// https://platform.claude.com/docs/en/about-claude/pricing (Haiku: prompts de até 100 mil tokens).
// São usados só para a estimativa diária; a cobrança real é a do Console da Anthropic.
export const PRICES = Object.freeze({
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
});
export const WEB_SEARCH_USD = 10 / 1000;

function priceFor(model, config) {
  const base = PRICES[model] ?? PRICES[config.claudeModel] ?? null;
  if (config.priceInputPerMTok === null && config.priceOutputPerMTok === null) return base;
  const input = config.priceInputPerMTok ?? base?.input ?? 0;
  const output = config.priceOutputPerMTok ?? base?.output ?? 0;
  return { input, output, cacheWrite: base?.cacheWrite ?? input * 1.25, cacheRead: base?.cacheRead ?? input * 0.1 };
}

export function estimateCostUsd(usage, model, config) {
  const price = priceFor(model, config);
  if (!usage || !price) return null;
  const perToken = (value, rate) => ((value ?? 0) * rate) / 1_000_000;
  return (
    perToken(usage.input_tokens, price.input) +
    perToken(usage.output_tokens, price.output) +
    perToken(usage.cache_creation_input_tokens, price.cacheWrite) +
    perToken(usage.cache_read_input_tokens, price.cacheRead)
  );
}

function emptyDay(date) {
  return {
    date,
    commands: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheWriteTokens: 0,
    cacheReadTokens: 0,
    searches: 0,
    costUsd: 0,
    costKnown: true,
  };
}

// Contador diário persistido em disco, para que reiniciar o servidor não zere os limites.
export function createUsageTracker({ config, file, clock = () => new Date() }) {
  const dayFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = () => dayFormat.format(clock());

  let day = emptyDay(today());
  try {
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      if (saved?.date === day.date) day = { ...day, ...saved };
    }
  } catch {
    // Arquivo corrompido: começa o dia do zero.
  }

  function current() {
    const date = today();
    if (day.date !== date) day = emptyDay(date);
    return day;
  }

  function save() {
    mkdirSync(dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    writeFileSync(temp, JSON.stringify(day, null, 2));
    renameSync(temp, file);
  }

  return {
    checkAllowed() {
      const d = current();
      if (d.commands >= config.dailyMaxCommands) {
        throw new AppError(
          'daily_limit',
          `Limite diário de ${config.dailyMaxCommands} comandos atingido. Ajuste DAILY_MAX_COMMANDS no .env se quiser.`,
          429,
        );
      }
      if (d.costUsd >= config.dailyMaxCostUsd) {
        throw new AppError(
          'daily_limit',
          `Limite diário de custo estimado (US$ ${config.dailyMaxCostUsd.toFixed(2)}) atingido. Ajuste DAILY_MAX_COST_USD no .env se quiser.`,
          429,
        );
      }
    },
    recordCommand() {
      current().commands += 1;
      save();
    },
    recordApiUsage(usage, model, searches = 0) {
      if (!usage && !searches) return;
      const d = current();
      d.inputTokens += usage?.input_tokens ?? 0;
      d.outputTokens += usage?.output_tokens ?? 0;
      d.cacheWriteTokens += usage?.cache_creation_input_tokens ?? 0;
      d.cacheReadTokens += usage?.cache_read_input_tokens ?? 0;
      d.searches += searches;
      const cost = usage ? estimateCostUsd(usage, model, config) : 0;
      if (cost === null) d.costKnown = false;
      d.costUsd += (cost ?? 0) + searches * WEB_SEARCH_USD;
      save();
    },
    summary() {
      const d = current();
      return {
        date: d.date,
        commands: d.commands,
        inputTokens: d.inputTokens,
        outputTokens: d.outputTokens,
        searches: d.searches,
        costUsd: Math.round(d.costUsd * 10000) / 10000,
        costKnown: d.costKnown,
        limits: { commands: config.dailyMaxCommands, costUsd: config.dailyMaxCostUsd },
      };
    },
  };
}

import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { WEB_SEARCH_USD, createUsageTracker, estimateCostUsd } from '../src/usage.js';
import { makeConfig } from './helpers.js';

test('estima o custo com os preços do modelo', () => {
  const config = makeConfig();
  const cost = estimateCostUsd(
    { input_tokens: 1_000_000, output_tokens: 100_000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    'claude-opus-5-5',
    config,
  );
  assert.equal(cost, 4 + 2);
  const haiku = estimateCostUsd({ input_tokens: 1_000_000, output_tokens: 1_000_000 }, 'claude-haiku-5-5', config);
  assert.equal(haiku, 0.6);
});

test('modelo desconhecido sem preço configurado: custo marcado como desconhecido', () => {
  const config = makeConfig({ CLAUDE_MODEL: 'modelo-novo' });
  const tracker = createUsageTracker({ config, file: join(config.dataDir, 'uso.json') });
  tracker.recordApiUsage({ input_tokens: 10, output_tokens: 10 }, 'modelo-novo');
  assert.equal(tracker.summary().costKnown, false);

  const priced = makeConfig({ CLAUDE_MODEL: 'modelo-novo', PRICE_INPUT_PER_MTOK: '1', PRICE_OUTPUT_PER_MTOK: '2' });
  assert.equal(estimateCostUsd({ input_tokens: 1_000_000, output_tokens: 1_000_000 }, 'modelo-novo', priced), 3);
});

test('soma pesquisas, persiste em disco e zera no dia seguinte (fuso de São Paulo)', () => {
  const config = makeConfig();
  const file = join(config.dataDir, 'uso.json');
  let now = new Date('2026-10-18T23:00:00Z'); // 20h em São Paulo
  const clock = () => now;

  const tracker = createUsageTracker({ config, file, clock });
  tracker.recordCommand();
  tracker.recordApiUsage(null, null, 2);
  assert.equal(tracker.summary().searches, 2);
  assert.equal(tracker.summary().costUsd, 2 * WEB_SEARCH_USD);

  const reloaded = createUsageTracker({ config, file, clock });
  assert.equal(reloaded.summary().commands, 1, 'reiniciar o servidor não zera o contador');

  now = new Date('2026-10-19T03:30:00Z'); // 00h30 do dia 19 em São Paulo
  assert.equal(reloaded.summary().date, '2026-10-19');
  assert.equal(reloaded.summary().commands, 0);
});

test('bloqueia ao atingir o limite de comandos', () => {
  const config = makeConfig({ DAILY_MAX_COMMANDS: '2' });
  const tracker = createUsageTracker({ config, file: join(config.dataDir, 'uso.json') });
  tracker.checkAllowed();
  tracker.recordCommand();
  tracker.recordCommand();
  assert.throws(() => tracker.checkAllowed(), { code: 'daily_limit', statusCode: 429 });
});

import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, loadEnvFile } from '../src/config.js';
import { ConfigError } from '../src/errors.js';
import { ROOT, TOKEN } from './helpers.js';

const base = { ACCESS_TOKEN: TOKEN };

test('padrões: Opus 5.5 com esforço baixo e fallback de recusa ligado', () => {
  const config = loadConfig(base, { rootDir: ROOT });
  assert.equal(config.claudeModel, 'claude-opus-5-5');
  assert.equal(config.claudeEffort, 'low');
  assert.equal(config.claudeFallbacks, true);
  assert.equal(config.port, 3000);
  assert.equal(config.interpreter, 'claude');
  assert.equal(config.platformAdapter, 'nenhum');
});

test('Haiku desliga o fallback automaticamente, mas dá para forçar', () => {
  assert.equal(loadConfig({ ...base, CLAUDE_MODEL: 'claude-haiku-5-5' }, { rootDir: ROOT }).claudeFallbacks, false);
  assert.equal(loadConfig({ ...base, CLAUDE_FALLBACKS: 'off' }, { rootDir: ROOT }).claudeFallbacks, false);
});

test('reúne todos os problemas de configuração numa mensagem só', () => {
  assert.throws(
    () =>
      loadConfig(
        { ACCESS_TOKEN: 'curto', PORT: 'abc', CLAUDE_EFFORT: 'turbo', TIMEZONE: 'Lua/Base', HTTPS_CERT_FILE: 'x.pem' },
        { rootDir: ROOT },
      ),
    (err) => {
      assert.ok(err instanceof ConfigError);
      assert.equal(err.problems.length, 6);
      assert.match(err.message, /ACCESS_TOKEN/);
      assert.match(err.message, /PORT/);
      assert.match(err.message, /CLAUDE_EFFORT/);
      assert.match(err.message, /TIMEZONE/);
      assert.match(err.message, /HTTPS_KEY_FILE/);
      return true;
    },
  );
});

test('o .env não sobrescreve variáveis já definidas e aceita quebras de linha do Windows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'claude-tv-env-'));
  const file = join(dir, '.env');
  writeFileSync(file, 'PORT=4000\r\nCLAUDE_MODEL=claude-haiku-5-5\r\n# comentário\r\nACCESS_TOKEN="com aspas 1234567890"\r\n');
  const env = { PORT: '5000' };
  assert.equal(loadEnvFile(file, env), true);
  assert.equal(env.PORT, '5000');
  assert.equal(env.CLAUDE_MODEL, 'claude-haiku-5-5');
  assert.equal(env.ACCESS_TOKEN, 'com aspas 1234567890');
  assert.equal(loadEnvFile(join(dir, 'nao-existe'), env), false);
});

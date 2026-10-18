import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../src/app.js';
import { createClaudeClient } from '../src/claude/client.js';
import { loadConfig } from '../src/config.js';
import { createServices } from '../src/services.js';

export const TOKEN = 'codigo-de-teste-1234567890';
export const API_KEY = 'sk-ant-chave-falsa-de-teste';
export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const auth = { authorization: `Bearer ${TOKEN}` };

export function makeConfig(env = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'claude-tv-teste-'));
  return loadConfig(
    { ACCESS_TOKEN: TOKEN, ANTHROPIC_API_KEY: API_KEY, DATA_DIR: dataDir, LOG_LEVEL: 'silent', ...env },
    { rootDir: ROOT },
  );
}

// SDK falso: devolve as respostas programadas na ordem e registra cada pedido.
export function fakeSdk(responses) {
  const calls = [];
  const create = async (params, options) => {
    calls.push({ params, options });
    if (responses.length === 0) throw new Error('nenhuma resposta programada');
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next(params) : next;
  };
  return { calls, sdk: { messages: { create }, beta: { messages: { create } } } };
}

export function usage(extra = {}) {
  return { input_tokens: 800, output_tokens: 120, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, ...extra };
}

export function textResponse(body, extra = {}) {
  return {
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: typeof body === 'string' ? body : JSON.stringify(body) }],
    usage: usage(),
    ...extra,
  };
}

export function intent(fields) {
  return { app_id: null, query: null, speak_response: 'Ok.', ...fields };
}

export function searchResponse() {
  return {
    model: 'claude-opus-5-5',
    stop_reason: 'end_turn',
    usage: usage({ input_tokens: 6000, output_tokens: 300, server_tool_use: { web_search_requests: 1 } }),
    content: [
      { type: 'text', text: 'Vou pesquisar.' },
      { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'novidades ia' } },
      {
        type: 'web_search_tool_result',
        tool_use_id: 'srvtoolu_1',
        content: [
          {
            type: 'web_search_result',
            url: 'https://g1.globo.com/tecnologia/ia.html',
            title: 'IA no G1',
            encrypted_content: 'x',
            page_age: '18 de outubro de 2026',
          },
          { type: 'web_search_result', url: 'javascript:alert(1)', title: 'malicioso', encrypted_content: 'x' },
          { type: 'web_search_result', url: 'https://www.exemplo.com.br/a', title: 'Exemplo', encrypted_content: 'x' },
        ],
      },
      { type: 'text', text: 'As principais novidades de **IA** hoje são ', citations: null },
      {
        type: 'text',
        text: 'novos modelos.',
        citations: [
          {
            type: 'web_search_result_location',
            url: 'https://www.exemplo.com.br/a',
            title: 'Exemplo',
            encrypted_index: 'x',
            cited_text: 'novos modelos',
          },
        ],
      },
    ],
  };
}

export async function makeApp({ env, sdk, overrides = {} } = {}) {
  const config = makeConfig(env);
  const claude = sdk ? createClaudeClient(config, { sdk }) : undefined;
  const services = createServices(config, { ...(claude ? { claude } : {}), ...overrides });
  const app = await buildApp(config, services, { logger: false });
  return {
    app,
    config,
    services,
    async cleanup() {
      await app.close();
      rmSync(config.dataDir, { recursive: true, force: true });
    },
  };
}

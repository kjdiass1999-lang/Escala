import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClaudeClient } from '../src/claude/client.js';
import { createClaudeSearch, extractSearchResults, safeUrl } from '../src/search/claude-search.js';
import { fakeSdk, makeConfig, searchResponse, usage } from './helpers.js';

test('extrai resumo e fontes, citadas primeiro, sem URLs perigosas nem repetidas', () => {
  const { summary, results, errorCode } = extractSearchResults(searchResponse().content);
  assert.equal(summary, 'As principais novidades de IA hoje são novos modelos.');
  assert.equal(errorCode, null);
  assert.deepEqual(
    results.map((item) => [item.domain, item.title]),
    [
      ['exemplo.com.br', 'Exemplo'],
      ['g1.globo.com', 'IA no G1'],
    ],
  );
  assert.equal(results[1].pageAge, '18 de outubro de 2026');
});

test('filtra domínios na busca de vídeos', () => {
  const blocks = [
    {
      type: 'web_search_tool_result',
      content: [
        { type: 'web_search_result', url: 'https://www.youtube.com/watch?v=abc', title: 'Bolo de cenoura' },
        { type: 'web_search_result', url: 'https://youtube.com.golpe.example/v', title: 'Falso' },
        { type: 'web_search_result', url: 'https://m.youtube.com/watch?v=def', title: 'Bolo 2' },
      ],
    },
    { type: 'text', text: 'Encontrei dois vídeos.' },
  ];
  const { results } = extractSearchResults(blocks, { allowedDomains: ['youtube.com'] });
  assert.deepEqual(
    results.map((item) => item.domain),
    ['youtube.com', 'm.youtube.com'],
  );
});

test('repassa o código de erro da ferramenta quando não há resultados', () => {
  const blocks = [
    { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'too_many_requests' } },
  ];
  const { results, errorCode, summary } = extractSearchResults(blocks);
  assert.deepEqual(results, []);
  assert.equal(errorCode, 'too_many_requests');
  assert.equal(summary, null);
});

test('safeUrl só aceita http e https sem credenciais', () => {
  assert.ok(safeUrl('https://g1.globo.com/'));
  assert.ok(safeUrl('http://exemplo.com/a?b=1'));
  assert.equal(safeUrl('javascript:alert(1)'), null);
  assert.equal(safeUrl('data:text/html,oi'), null);
  assert.equal(safeUrl('https://usuario:senha@exemplo.com/'), null);
  assert.equal(safeUrl(`https://exemplo.com/${'a'.repeat(3000)}`), null);
  assert.equal(safeUrl(42), null);
});

test('monta a ferramenta de busca e continua turnos pausados', async () => {
  const config = makeConfig();
  const paused = {
    model: 'claude-opus-5-5',
    stop_reason: 'pause_turn',
    usage: usage({ server_tool_use: { web_search_requests: 1 } }),
    content: [{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'x' } }],
  };
  const { sdk, calls } = fakeSdk([paused, searchResponse()]);
  const search = createClaudeSearch({ claude: createClaudeClient(config, { sdk }), config });

  const found = await search.search({ query: 'receita de bolo', kind: 'video' });
  assert.equal(calls.length, 2);
  const tool = calls[0].params.tools[0];
  assert.equal(tool.type, 'web_search_20250305');
  assert.equal(tool.max_uses, 2);
  assert.deepEqual(tool.allowed_domains, ['youtube.com']);
  assert.deepEqual(tool.user_location, { type: 'approximate', country: 'BR', timezone: 'America/Sao_Paulo' });
  assert.equal(calls[0].options.timeout, 45000);
  // O segundo pedido reenvia o turno pausado sem mudanças.
  assert.deepEqual(calls[1].params.messages.at(-1), { role: 'assistant', content: paused.content });
  assert.equal(found.searches, 2);
  assert.equal(found.usage.input_tokens, 6800);
});

test('pesquisa desativada ou em modo demonstração fica indisponível', () => {
  const off = createClaudeSearch({ claude: null, config: makeConfig({ SEARCH_ENABLED: 'false' }) });
  assert.equal(off.available, false);
  assert.match(off.unavailableReason, /desativada/);
  const demo = createClaudeSearch({ claude: null, config: makeConfig({ INTERPRETER: 'demo' }) });
  assert.equal(demo.available, false);
});

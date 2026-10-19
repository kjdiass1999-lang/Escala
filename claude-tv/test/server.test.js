import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { API_KEY, ROOT, auth, fakeSdk, intent, makeApp, searchResponse, textResponse } from './helpers.js';

function command(app, text, headers = auth) {
  return app.inject({ method: 'POST', url: '/api/command', headers, payload: { text } });
}

test('comando em português: interpreta, responde ao celular e atualiza a TV', async (t) => {
  const { sdk, calls } = fakeSdk([
    textResponse(intent({ intent: 'show_answer', speak_response: 'Santos Dumont foi um inventor brasileiro.' })),
  ]);
  const { app, cleanup } = await makeApp({ sdk });
  t.after(cleanup);

  const res = await command(app, 'quem foi Santos Dumont?');
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.intent.intent, 'show_answer');
  assert.equal(body.response, 'Santos Dumont foi um inventor brasileiro.');
  assert.equal(body.result.status, 'ok');
  assert.equal(body.usage.commands, 1);
  assert.ok(body.usage.costUsd > 0);
  assert.equal(calls.length, 1);

  const state = (await app.inject({ method: 'GET', url: '/api/state', headers: auth })).json();
  assert.equal(state.status, 'done');
  assert.equal(state.transcript, 'quem foi Santos Dumont?');
  assert.equal(state.history.length, 1);
});

test('comando vazio ou longo demais: erro 400 sem chamar a API', async (t) => {
  const { sdk, calls } = fakeSdk([]);
  const { app, cleanup } = await makeApp({ sdk });
  t.after(cleanup);

  const empty = await command(app, '   \n ');
  assert.equal(empty.statusCode, 400);
  assert.equal(empty.json().error.code, 'empty_command');

  const long = await command(app, 'a'.repeat(501));
  assert.equal(long.statusCode, 400);
  assert.equal(long.json().error.code, 'command_too_long');

  const wrongType = await app.inject({ method: 'POST', url: '/api/command', headers: auth, payload: { text: { a: 1 } } });
  assert.equal(wrongType.statusCode, 400);
  const missing = await app.inject({ method: 'POST', url: '/api/command', headers: auth, payload: {} });
  assert.equal(missing.statusCode, 400);
  assert.equal(calls.length, 0);
});

test('sem código de acesso ou com código errado: 401', async (t) => {
  const { app, cleanup } = await makeApp({ sdk: fakeSdk([]).sdk });
  t.after(cleanup);
  assert.equal((await command(app, 'oi', {})).statusCode, 401);
  assert.equal((await command(app, 'oi', { authorization: 'Bearer errado-errado-errado' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/api/me' })).statusCode, 401);
  assert.equal((await app.inject({ method: 'GET', url: '/api/state' })).statusCode, 401);
});

test('chave da API ausente: 503 com mensagem clara e TV em estado de erro', async (t) => {
  const { app, services, cleanup } = await makeApp({ env: { ANTHROPIC_API_KEY: '' } });
  t.after(cleanup);
  const res = await command(app, 'oi');
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().error.code, 'missing_api_key');
  assert.equal(services.state.snapshot().status, 'error');
  const me = (await app.inject({ method: 'GET', url: '/api/me', headers: auth })).json();
  assert.equal(me.apiKeyConfigured, false);
});

test('JSON inválido, API indisponível e timeout viram erros distintos', async (t) => {
  const { sdk } = fakeSdk([
    textResponse('nada de json aqui'),
    new Anthropic.APIConnectionError({ message: 'rede fora' }),
    new Anthropic.APIConnectionTimeoutError(),
  ]);
  const { app, cleanup } = await makeApp({ sdk });
  t.after(cleanup);

  const invalid = await command(app, 'oi');
  assert.equal(invalid.statusCode, 502);
  assert.equal(invalid.json().error.code, 'invalid_model_output');

  const down = await command(app, 'oi');
  assert.equal(down.statusCode, 503);
  assert.equal(down.json().error.code, 'api_unavailable');

  const slow = await command(app, 'oi');
  assert.equal(slow.statusCode, 504);
  assert.equal(slow.json().error.code, 'api_timeout');
});

test('limite diário de comandos: 429', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'help' }))]);
  const { app, cleanup } = await makeApp({ sdk, env: { DAILY_MAX_COMMANDS: '1' } });
  t.after(cleanup);
  assert.equal((await command(app, 'ajuda')).statusCode, 200);
  const blocked = await command(app, 'ajuda de novo');
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.json().error.code, 'daily_limit');
});

test('limite de custo diário estimado: 429', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'help' })), textResponse(intent({ intent: 'help' }))]);
  const { app, cleanup } = await makeApp({ sdk, env: { DAILY_MAX_COST_USD: '0.01' } });
  t.after(cleanup);
  // Cada resposta falsa (800 tokens de entrada + 120 de saída no Opus 5.5) custa US$ 0,0056.
  assert.equal((await command(app, 'ajuda')).statusCode, 200);
  assert.equal((await command(app, 'ajuda')).statusCode, 200);
  const blocked = await command(app, 'ajuda');
  assert.equal(blocked.statusCode, 429);
  assert.match(blocked.json().error.message, /custo estimado/);
});

test('limite de pedidos por minuto: 429 com mensagem em português', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'help' })), textResponse(intent({ intent: 'help' }))]);
  const { app, cleanup } = await makeApp({ sdk, env: { RATE_LIMIT_PER_MINUTE: '2' } });
  t.after(cleanup);
  await command(app, 'um');
  await command(app, 'dois');
  const third = await command(app, 'três');
  assert.equal(third.statusCode, 429);
  assert.equal(third.json().error.code, 'rate_limited');
  assert.match(third.json().error.message, /Muitos pedidos/);
});

test('pesquisa web: mostra resumo e fontes, conta a pesquisa no custo', async (t) => {
  const { sdk, calls } = fakeSdk([
    textResponse(intent({ intent: 'search_web', query: 'novidades de IA', speak_response: 'Vou pesquisar.' })),
    searchResponse(),
  ]);
  const { app, services, cleanup } = await makeApp({ sdk });
  t.after(cleanup);

  const body = (await command(app, 'pesquise as novidades de IA')).json();
  assert.equal(body.result.status, 'ok');
  assert.equal(body.response, 'As principais novidades de IA hoje são novos modelos.');
  assert.equal(body.result.results.length, 2);
  assert.equal(body.result.usage, undefined, 'dados internos não vão para o celular');
  assert.equal(body.usage.searches, 1);
  assert.equal(calls[1].params.messages[0].content, 'Pedido de pesquisa: novidades de IA');

  const state = services.state.snapshot();
  assert.equal(state.results[0].domain, 'exemplo.com.br');
});

test('falha na pesquisa não derruba o comando: resposta 200 com status de erro', async (t) => {
  const { sdk } = fakeSdk([
    textResponse(intent({ intent: 'search_web', query: 'clima', speak_response: 'Vou pesquisar.' })),
    {
      model: 'claude-opus-5-5',
      stop_reason: 'end_turn',
      usage: { input_tokens: 100, output_tokens: 10 },
      content: [{ type: 'web_search_tool_result', content: { error_code: 'unavailable' } }],
    },
  ]);
  const { app, services, cleanup } = await makeApp({ sdk });
  t.after(cleanup);
  const res = await command(app, 'como está o clima?');
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().result.status, 'error');
  assert.match(res.json().response, /indisponível/);
  assert.equal(services.state.snapshot().status, 'error');
});

test('abrir app sem adaptador comprovado: informa a limitação, não finge sucesso', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'open_app', app_id: 'youtube', speak_response: 'Vou tentar.' }))]);
  const { app, cleanup } = await makeApp({ sdk });
  t.after(cleanup);
  const body = (await command(app, 'abre o youtube')).json();
  assert.equal(body.result.status, 'unsupported');
  assert.match(body.response, /Ainda não consigo abrir o YouTube/);
});

function fakeAdapter(outcome) {
  const opened = [];
  return {
    opened,
    adapter: {
      name: 'teste',
      label: 'adaptador de teste',
      canOpenApp: () => true,
      async openApp(appId) {
        opened.push(appId);
        if (outcome instanceof Error) throw outcome;
        return outcome;
      },
    },
  };
}

test('ação com adaptador: pede confirmação e só confirma o que o adaptador confirmou', async (t) => {
  const { sdk } = fakeSdk([
    textResponse(intent({ intent: 'open_app', app_id: 'netflix', speak_response: 'Vou tentar abrir a Netflix.' })),
  ]);
  const { adapter, opened } = fakeAdapter({ ok: true, message: 'Netflix aberta.' });
  const { app, services, cleanup } = await makeApp({ sdk, overrides: { platform: adapter } });
  t.after(cleanup);

  const body = (await command(app, 'abre a netflix')).json();
  assert.equal(body.result.status, 'needs_confirmation');
  assert.equal(opened.length, 0, 'nada é executado antes da confirmação');
  assert.equal(services.state.snapshot().status, 'confirm');

  const id = body.result.pending.id;
  const confirmed = await app.inject({ method: 'POST', url: `/api/actions/${id}/confirm`, headers: auth });
  assert.equal(confirmed.json().result.status, 'ok');
  assert.deepEqual(opened, ['netflix']);

  const again = await app.inject({ method: 'POST', url: `/api/actions/${id}/confirm`, headers: auth });
  assert.equal(again.statusCode, 404);
});

test('adaptador que falha ou não confirma: status de erro', async (t) => {
  const { sdk } = fakeSdk([
    textResponse(intent({ intent: 'open_app', app_id: 'spotify' })),
    textResponse(intent({ intent: 'open_app', app_id: 'spotify' })),
  ]);
  const { adapter } = fakeAdapter({ ok: 'talvez' });
  const { app, cleanup } = await makeApp({ sdk, overrides: { platform: adapter } });
  t.after(cleanup);

  const first = (await command(app, 'abre o spotify')).json();
  const result = (await app.inject({ method: 'POST', url: `/api/actions/${first.result.pending.id}/confirm`, headers: auth })).json();
  assert.equal(result.result.status, 'error');

  const second = (await command(app, 'abre o spotify')).json();
  const cancelled = await app.inject({ method: 'POST', url: `/api/actions/${second.result.pending.id}/cancel`, headers: auth });
  assert.equal(cancelled.json().result.status, 'cancelled');
});

test('pareamento da TV: código aprovado pelo celular vira cookie da tela', async (t) => {
  const { app, cleanup } = await makeApp({ sdk: fakeSdk([]).sdk });
  t.after(cleanup);

  const start = (await app.inject({ method: 'POST', url: '/api/pair/start' })).json();
  assert.match(start.code, /^\d{6}$/);
  const status = () => app.inject({ method: 'POST', url: '/api/pair/status', payload: { pairingId: start.pairingId } });
  assert.equal((await status()).json().status, 'pending');

  const wrong = await app.inject({ method: 'POST', url: '/api/pair/approve', headers: auth, payload: { code: '12345' } });
  assert.equal(wrong.statusCode, 404);
  const noAuth = await app.inject({ method: 'POST', url: '/api/pair/approve', payload: { code: start.code } });
  assert.equal(noAuth.statusCode, 401);
  const approved = await app.inject({
    method: 'POST',
    url: '/api/pair/approve',
    headers: auth,
    payload: { code: `${start.code.slice(0, 3)} ${start.code.slice(3)}` },
  });
  assert.equal(approved.statusCode, 200);

  const done = await status();
  assert.equal(done.json().status, 'approved');
  const setCookie = done.headers['set-cookie'];
  assert.match(setCookie, /^ctv_tela=[\w-]+; Path=\/; HttpOnly; SameSite=Strict/);
  assert.equal((await status()).json().status, 'expired', 'o pedido só pode ser usado uma vez');

  const cookie = setCookie.split(';')[0];
  const state = await app.inject({ method: 'GET', url: '/api/state', headers: { cookie } });
  assert.equal(state.statusCode, 200);
  assert.equal(state.json().history, undefined, 'a TV não recebe o histórico');
  assert.equal((await app.inject({ method: 'GET', url: '/api/tv/session', headers: { cookie } })).json().paired, true);

  await app.inject({ method: 'DELETE', url: '/api/displays', headers: auth });
  assert.equal((await app.inject({ method: 'GET', url: '/api/state', headers: { cookie } })).statusCode, 401);
});

async function pairDisplay(app) {
  const start = (await app.inject({ method: 'POST', url: '/api/pair/start' })).json();
  await app.inject({ method: 'POST', url: '/api/pair/approve', headers: auth, payload: { code: start.code } });
  const done = await app.inject({ method: 'POST', url: '/api/pair/status', payload: { pairingId: start.pairingId } });
  return done.headers['set-cookie'].split(';')[0];
}

test('TV pareada envia comandos (sugestões), mas não confirma ações', async (t) => {
  const { sdk } = fakeSdk([
    textResponse(intent({ intent: 'help', speak_response: 'Posso ajudar.' })),
    textResponse(intent({ intent: 'open_app', app_id: 'netflix' })),
  ]);
  const { adapter } = fakeAdapter({ ok: true });
  const { app, cleanup } = await makeApp({ sdk, overrides: { platform: adapter } });
  t.after(cleanup);

  const cookie = await pairDisplay(app);
  const fromTv = await command(app, 'O que você sabe fazer?', { cookie });
  assert.equal(fromTv.statusCode, 200);
  assert.equal(fromTv.json().intent.intent, 'help');

  const pending = (await command(app, 'abre a netflix', { cookie })).json();
  assert.equal(pending.result.status, 'needs_confirmation');
  const confirmFromTv = await app.inject({
    method: 'POST',
    url: `/api/actions/${pending.result.pending.id}/confirm`,
    headers: { cookie },
  });
  assert.equal(confirmFromTv.statusCode, 401, 'só o celular confirma ações');

  assert.equal((await command(app, 'oi', { cookie: 'ctv_tela=token-inventado-1234567890' })).statusCode, 401);
});

test('long-polling: responde assim que o estado muda, ou ao fim da espera', async (t) => {
  const { app, services, cleanup } = await makeApp({ sdk: fakeSdk([]).sdk });
  t.after(cleanup);

  const { version } = (await app.inject({ method: 'GET', url: '/api/state', headers: auth })).json();
  const started = Date.now();
  const waiting = app.inject({ method: 'GET', url: `/api/state?since=${version}&wait=10`, headers: auth });
  setTimeout(() => services.state.update({ status: 'listening' }), 100);
  const changed = (await waiting).json();
  assert.equal(changed.status, 'listening');
  assert.equal(changed.version, version + 1);
  assert.ok(Date.now() - started < 3000);

  const quiet = await app.inject({ method: 'GET', url: `/api/state?since=${version + 1}&wait=1`, headers: auth });
  assert.equal(quiet.json().version, version + 1);
  assert.equal(services.state.waiting, 0);
});

test('microfone ativo aparece na TV e o histórico pode ser limpo', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'help' }))]);
  const { app, services, cleanup } = await makeApp({ sdk });
  t.after(cleanup);

  await app.inject({ method: 'POST', url: '/api/activity', headers: auth, payload: { status: 'listening' } });
  assert.equal(services.state.snapshot().status, 'listening');
  await app.inject({ method: 'POST', url: '/api/activity', headers: auth, payload: { status: 'idle' } });
  assert.equal(services.state.snapshot().status, 'idle');

  await command(app, 'ajuda');
  assert.equal(services.state.snapshot({ withHistory: true }).history.length, 1);
  await app.inject({ method: 'DELETE', url: '/api/history', headers: auth });
  const cleared = services.state.snapshot({ withHistory: true });
  assert.equal(cleared.history.length, 0);
  assert.equal(cleared.transcript, null);
});

test('relatório de diagnóstico é salvo em data/diagnosticos', async (t) => {
  const { app, config, cleanup } = await makeApp({ sdk: fakeSdk([]).sdk });
  t.after(cleanup);
  const res = await app.inject({
    method: 'POST',
    url: '/api/diagnostics',
    headers: { 'user-agent': 'Mozilla/5.0 (teste) NetCast' },
    payload: { ambiente: { userAgent: 'teste' }, teclas: [{ keyCode: 461 }] },
  });
  assert.equal(res.statusCode, 200);
  const dir = join(config.dataDir, 'diagnosticos');
  const files = readdirSync(dir);
  assert.equal(files.length, 1);
  const saved = JSON.parse(readFileSync(join(dir, files[0]), 'utf8'));
  assert.equal(saved.relatorio.teclas[0].keyCode, 461);
  assert.match(saved.recebido.userAgent, /NetCast/);

  const notObject = await app.inject({ method: 'POST', url: '/api/diagnostics', payload: [1, 2] });
  assert.equal(notObject.statusCode, 400);
  const huge = await app.inject({ method: 'POST', url: '/api/diagnostics', payload: { x: 'a'.repeat(70 * 1024) } });
  assert.equal(huge.statusCode, 413);
});

test('segredos nunca chegam ao frontend', async (t) => {
  const { sdk } = fakeSdk([textResponse(intent({ intent: 'help' }))]);
  const { app, cleanup } = await makeApp({ sdk });
  t.after(cleanup);
  const responses = [
    await app.inject({ method: 'GET', url: '/api/info' }),
    await app.inject({ method: 'GET', url: '/api/me', headers: auth }),
    await command(app, 'ajuda'),
    await app.inject({ method: 'GET', url: '/api/state', headers: auth }),
  ];
  for (const res of responses) assert.equal(res.body.includes(API_KEY), false);

  const publicFiles = ['controle/controle.js', 'controle/index.html', 'tv/tv.js', 'diagnostico/diag.js', 'index.html'];
  for (const file of publicFiles) {
    const content = readFileSync(join(ROOT, 'public', file), 'utf8');
    assert.equal(/sk-ant-|x-api-key|api\.anthropic\.com/i.test(content), false, file);
  }
  assert.equal(existsSync(join(ROOT, 'public', '.env')), false);
});

test('cabeçalhos de segurança, páginas estáticas e rotas inexistentes', async (t) => {
  const { app, cleanup } = await makeApp({ sdk: fakeSdk([]).sdk });
  t.after(cleanup);
  const tv = await app.inject({ method: 'GET', url: '/tv/' });
  assert.equal(tv.statusCode, 200);
  assert.match(tv.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(tv.headers['x-content-type-options'], 'nosniff');

  const redirect = await app.inject({ method: 'GET', url: '/controle' });
  assert.equal(redirect.statusCode, 301);

  const api = await app.inject({ method: 'GET', url: '/api/info' });
  assert.equal(api.headers['cache-control'], 'no-store');

  assert.equal((await app.inject({ method: 'GET', url: '/api/nao-existe' })).json().error.code, 'not_found');
  assert.equal((await app.inject({ method: 'GET', url: '/../src/config.js' })).statusCode, 404);
});

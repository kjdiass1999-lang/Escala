import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INTENTS, cleanText, intentJsonSchema, validateIntent } from '../src/actions/catalog.js';

test('aceita os exemplos de contrato do roadmap', () => {
  const openApp = validateIntent({
    intent: 'open_app',
    app_id: 'youtube',
    query: null,
    speak_response: 'Vou tentar abrir o YouTube.',
  });
  assert.equal(openApp.ok, true);
  assert.deepEqual(openApp.value, {
    intent: 'open_app',
    app_id: 'youtube',
    query: null,
    speak_response: 'Vou tentar abrir o YouTube.',
  });

  const search = validateIntent({
    intent: 'search_web',
    app_id: null,
    query: 'novidades de inteligência artificial',
    speak_response: 'Vou pesquisar as novidades de inteligência artificial.',
  });
  assert.equal(search.ok, true);
  assert.equal(search.value.query, 'novidades de inteligência artificial');
});

test('recusa intenção fora do catálogo', () => {
  const result = validateIntent({ intent: 'delete_files', app_id: null, query: null, speak_response: 'Ok' });
  assert.equal(result.ok, false);
  assert.match(result.errors.join(), /fora do catálogo/);
});

test('recusa campos extras, tipos errados e respostas vazias', () => {
  assert.equal(validateIntent(null).ok, false);
  assert.equal(validateIntent([]).ok, false);
  assert.equal(validateIntent({ intent: 'help', app_id: null, query: null, speak_response: 'Oi', url: 'x' }).ok, false);
  assert.equal(validateIntent({ intent: 'help', app_id: null, query: 42, speak_response: 'Oi' }).ok, false);
  assert.equal(validateIntent({ intent: 'help', app_id: null, query: null, speak_response: '   ' }).ok, false);
  assert.equal(validateIntent({ intent: 'help', app_id: null, query: null }).ok, false);
});

test('exige query nas pesquisas e app conhecido em open_app', () => {
  assert.equal(validateIntent({ intent: 'search_web', app_id: null, query: null, speak_response: 'Ok' }).ok, false);
  assert.equal(validateIntent({ intent: 'search_video', app_id: null, query: '  ', speak_response: 'Ok' }).ok, false);
  assert.equal(validateIntent({ intent: 'open_app', app_id: null, query: null, speak_response: 'Ok' }).ok, false);
  assert.equal(validateIntent({ intent: 'open_app', app_id: 'tiktok', query: null, speak_response: 'Ok' }).ok, false);
});

test('limita o tamanho dos campos', () => {
  const longQuery = validateIntent({ intent: 'search_web', app_id: null, query: 'a'.repeat(201), speak_response: 'Ok' });
  assert.equal(longQuery.ok, false);
  const hugeResponse = validateIntent({ intent: 'help', app_id: null, query: null, speak_response: 'a'.repeat(1001) });
  assert.equal(hugeResponse.ok, false);
  const longResponse = validateIntent({ intent: 'help', app_id: null, query: null, speak_response: 'palavra '.repeat(80) });
  assert.equal(longResponse.ok, true);
  assert.ok(longResponse.value.speak_response.length <= 400);
  assert.ok(longResponse.value.speak_response.endsWith('…'));
});

test('normaliza maiúsculas do enum e zera campos que não se aplicam', () => {
  const result = validateIntent({ intent: 'SHOW_ANSWER', app_id: 'youtube', query: 'x', speak_response: 'Resposta.' });
  assert.equal(result.ok, true);
  assert.equal(result.value.intent, 'show_answer');
  assert.equal(result.value.app_id, null);
  assert.equal(result.value.query, null);
});

test('remove caracteres de controle e espaços repetidos', () => {
  assert.equal(cleanText('  abre\u0000 o\n\n youtube‮  '), 'abre o youtube');
  assert.equal(cleanText(42), '');
});

test('o esquema enviado à API só usa recursos suportados', () => {
  const schema = intentJsonSchema();
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.intent.enum, [...INTENTS]);
  const text = JSON.stringify(schema);
  for (const unsupported of ['minLength', 'maxLength', 'minimum', 'maximum', 'pattern']) {
    assert.equal(text.includes(unsupported), false, `${unsupported} não é aceito em structured outputs`);
  }
});

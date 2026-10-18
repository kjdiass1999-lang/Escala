import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateIntent } from '../src/actions/catalog.js';
import { interpretDemo } from '../src/demo-interpreter.js';

const cases = [
  ['O que você sabe fazer?', 'help'],
  ['ajuda', 'help'],
  ['Abre o YouTube', 'open_app', { app_id: 'youtube' }],
  ['coloca a Netflix', 'open_app', { app_id: 'netflix' }],
  ['quero ver vídeos de receita de bolo de cenoura', 'search_video', { query: 'receita de bolo de cenoura' }],
  ['Pesquise as notícias de hoje.', 'search_web', { query: 'as notícias de hoje' }],
  ['desliga a TV', 'unsupported'],
  ['instala o netflix', 'unsupported'],
  ['quanto é dois mais dois', 'show_answer'],
];

for (const [text, expectedIntent, fields = {}] of cases) {
  test(`modo demonstração: "${text}" → ${expectedIntent}`, () => {
    const result = interpretDemo(text);
    assert.equal(result.intent, expectedIntent);
    for (const [key, value] of Object.entries(fields)) assert.equal(result[key], value);
    assert.equal(validateIntent(result).ok, true, 'a saída passa na mesma validação do Claude');
  });
}

test('modo demonstração não quebra com texto longo', () => {
  const result = interpretDemo(`pesquise ${'muito '.repeat(80)}`);
  assert.equal(result.intent, 'search_web');
  assert.ok(result.query.length <= 200);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse, tokenizer } from 'acorn';
import { ROOT } from './helpers.js';

const read = (file) => readFileSync(join(ROOT, 'public', file), 'utf8');

// O navegador do NetCast 4.5 é um WebKit 537: a tela da TV e o diagnóstico precisam ser ES5.
for (const file of ['tv/tv.js', 'diagnostico/diag.js']) {
  test(`${file} é JavaScript ES5`, () => {
    assert.doesNotThrow(() => parse(read(file), { ecmaVersion: 5, sourceType: 'script' }));
  });
}

test('a tela da TV não usa APIs modernas que o NetCast pode não ter', () => {
  // Compara identificadores do código (comentários e textos não contam).
  const names = new Set();
  for (const token of tokenizer(read('tv/tv.js'), { ecmaVersion: 5 })) {
    if (token.type.label === 'name') names.add(token.value);
  }
  for (const api of ['fetch', 'Promise', 'classList', 'EventSource', 'WebSocket', 'localStorage']) {
    assert.equal(names.has(api), false, `tv.js não deve usar ${api}`);
  }
});

test('o CSS da TV não depende de flexbox nem grid', () => {
  const css = read('tv/tv.css');
  assert.equal(/display\s*:\s*(flex|inline-flex|grid)/.test(css), false);
});

test('os testes de sintaxe moderna do diagnóstico usam mesmo a sintaxe que testam', () => {
  assert.throws(() => parse(read('diagnostico/es2015.js'), { ecmaVersion: 5 }));
  assert.throws(() => parse(read('diagnostico/es2017.js'), { ecmaVersion: 2016 }));
  assert.throws(() => parse(read('diagnostico/es2020.js'), { ecmaVersion: 2019 }));
  assert.doesNotThrow(() => parse(read('diagnostico/es2020.js'), { ecmaVersion: 2020 }));
});

test('o controle do celular é JavaScript válido', () => {
  assert.doesNotThrow(() => parse(read('controle/controle.js'), { ecmaVersion: 2022, sourceType: 'script' }));
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FICHA, SLUG, TEMPLATE, swap } from './ayudas-test.mjs';
import { parseFicha } from './ficha.mjs';

const lineOf = (text, part) => text.split('\n').findIndex((line) => line.includes(part)) + 1;

function assertError(text, pattern, line) {
  const { errors } = parseFicha(text);
  const found = errors.find((error) => pattern.test(error.message));
  assert.ok(found, `No error matches ${pattern}: ${JSON.stringify(errors)}`);
  if (line) assert.equal(found.line, line);
}

test('parses a correct ficha', () => {
  const { ficha, errors } = parseFicha(FICHA);

  assert.deepEqual(errors, []);
  assert.equal(ficha.meta.slug.value, SLUG);
  assert.equal(ficha.meta.titulo.value, 'Cinta con contador: lote de 5 cajas');
  assert.deepEqual(ficha.meta.areas.value, ['automatizacion', 'programacion']);
  assert.equal(ficha.sections.summary.text, 'Una cinta cuenta cajas y para al llegar a cinco.');
  assert.deepEqual(ficha.sections.solution.blocks, [
    { type: 'ul', items: ['Un contador CTU con flanco de subida.', 'Dos segmentos.'] },
  ]);
  assert.deepEqual(ficha.problems, [{
    symptom: 'Contaba doble',
    cause: 'rebote del sensor',
    fix: 'flanco de subida',
    check: 'veinte cajas seguidas.',
  }]);
  assert.equal(ficha.captures[1].file, '02_programa.png');
  assert.equal(ficha.captures[1].alt, 'Segmento con un CTU');
  assert.equal(ficha.clips[0].duration, '10 s');
  assert.deepEqual(ficha.links, { code: 'https://github.com/ejemplo/cinta', docs: [] });
});

test('accepts the structure of the real template', () => {
  assert.deepEqual(parseFicha(readFileSync(TEMPLATE, 'utf8')).errors, []);
});

test('accepts Windows line endings and a BOM', () => {
  const { ficha, errors } = parseFicha(`﻿${FICHA.replaceAll('\n', '\r\n')}`);
  assert.deepEqual(errors, []);
  assert.equal(ficha.meta.slug.value, SLUG);
});

test('separates paragraphs and ordered lists', () => {
  const text = swap(FICHA, 'Cuenta cinco cajas y para.', 'Uno\ndos.\n\nTres.\n1. A\n2. B');
  assert.deepEqual(parseFicha(text).ficha.sections.result.blocks, [
    { type: 'p', text: 'Uno dos.' },
    { type: 'p', text: 'Tres.' },
    { type: 'ol', items: ['A', 'B'] },
  ]);
});

const FRONT_MATTER_CASES = [
  ['unknown key', 'estado: done', 'estadoo: done', /desconocido/],
  ['repeated key', 'estado: done', 'idioma: es', /repetido/],
  ['missing key', 'estado: done\n', '', /Falta.*estado/],
  ['empty value', 'estado: done', 'estado:', /vacío/],
  ['line without a key', 'estado: done', 'done', /clave: valor/],
  ['unclosed quote', 'lote de 5 cajas"', 'lote de 5 cajas', /comillas/],
  ['unclosed list', 'programacion]', 'programacion', /lista/],
  ['text where a list is expected', '[TIA Portal V16, S7-1200]', 'TIA', /lista/],
  ['empty list item', '[TIA Portal V16, S7-1200]', '[TIA,]', /lista/],
];
for (const [name, from, to, pattern] of FRONT_MATTER_CASES) {
  test(`rejects front matter with ${name}`, () => assertError(swap(FICHA, from, to), pattern));
}

test('rejects a ficha without front matter or with it unclosed', () => {
  assertError('# Resumen\nHola', /empezar/, 1);
  assertError('---\nslug: a', /cerrar/);
});

const BODY_CASES = [
  ['unknown section', '# Reto', '# Retos', /desconocida/, '# Retos'],
  ['subsection outside Evidencias', 'Cuenta cinco cajas', '## Detalle\nCuenta cinco cajas', /no se admite/, '## Detalle'],
  ['code block', 'Cuenta cinco cajas', '```', /no se admite/, '```'],
  ['bold text', 'A filtrar rebotes.', 'A **filtrar** rebotes.', /no se admite/, '**filtrar**'],
  ['nested list', '- Dos segmentos.', '- Dos segmentos.\n  - Uno', /anidada/, '  - Uno'],
  ['problem with three parts', ' → veinte cajas seguidas.', '', /síntoma.*causa.*solución.*comprobación/i, 'Contaba doble'],
  ['problem with an empty part', 'rebote del sensor', ' ', /síntoma.*causa/i, 'Contaba doble'],
  ['problem outside a list', '1. Contaba doble', 'Contaba doble', /lista/, 'Contaba doble'],
  ['list in the summary', 'Una cinta cuenta', '- Una cinta cuenta', /Resumen/, '- Una cinta'],
  ['row with missing cells', '| Escena general | Cinta con cinco cajas |', '| Escena general |', /columnas/, '01_escena.png | '],
  ['wrong table header', '| Qué muestra |', '| Descripción |', /cabecera/, '| Descripción |'],
  ['loose text in Capturas', '## Clips', 'Texto suelto\n## Clips', /fuera de la tabla/, 'Texto suelto'],
  ['unknown evidence block', '## Clips', '## Vídeos', /desconocido/, '## Vídeos'],
  ['text before the first section', '# Resumen', 'Hola\n# Resumen', /antes de/, 'Hola'],
];
for (const [name, from, to, pattern, marker] of BODY_CASES) {
  test(`rejects ${name} with its line number`, () => {
    const text = swap(FICHA, from, to);
    assertError(text, pattern, lineOf(text, marker));
  });
}

test('rejects missing and repeated sections', () => {
  assertError(swap(FICHA, '# Qué aprendí\nA filtrar rebotes.\n', ''), /Falta.*Qué aprendí/);
  assertError(swap(FICHA, '# Qué aprendí', '# Reto'), /repetida/);
  assertError(FICHA.slice(0, FICHA.indexOf('# Evidencias')), /Falta.*Evidencias/);
  assertError(swap(FICHA, '## Clips (en clips/)', '## Capturas'), /repetido/);
});

test('rejects links that are not safe https addresses', () => {
  const code = 'https://github.com/ejemplo/cinta';
  assertError(swap(FICHA, code, 'http://github.com/ejemplo/cinta'), /https/);
  assertError(swap(FICHA, code, 'javascript:alert(1)'), /https/);
  assertError(swap(FICHA, code, 'https://usuario:x@github.com/ejemplo'), /https/);
  assertError(swap(FICHA, code, 'https://github.com.malo.example/x'), /github\.com/);
  assertError(swap(FICHA, '- Código o exportación en GitHub:', '- Otro:'), /Enlace/);
});

test('keeps documentation links', () => {
  const text = swap(FICHA, '(enlazar, no copiar):', '(enlazar, no copiar): https://example.com/guia');
  assert.deepEqual(parseFicha(text).ficha.links.docs, ['https://example.com/guia']);
});

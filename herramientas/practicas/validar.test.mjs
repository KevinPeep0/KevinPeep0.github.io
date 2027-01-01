import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FICHA, SLUG, TEMPLATE, makeMp4, makeSite, swap } from './ayudas-test.mjs';
import { ROOT } from './comun.mjs';
import { validatePractice } from './validar.mjs';

const CLIP = 'clips/01_ciclo.mp4';

function assertBlocked(site, pattern) {
  const { errors, practice } = validatePractice(site);
  assert.ok(errors.some((e) => pattern.test(e.message)), `No error matches ${pattern}: ${JSON.stringify(errors)}`);
  assert.equal(practice, null);
}

test('accepts a correct practice', (t) => {
  const { errors, warnings, practice } = validatePractice(makeSite(t));
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(practice.clips[0].info.duration, 10);
});

const FICHA_CASES = [
  ['title over 160', 'Cinta con contador: lote de 5 cajas', 'a'.repeat(161), /título.*160/i],
  ['summary over 1200', 'Una cinta cuenta', 'a'.repeat(1201), /Resumen.*1200/],
  ['section over 4000', 'Cuenta cinco cajas', 'a'.repeat(4001), /Resultado.*4000/],
  ['problems over 4000', 'Contaba doble', 'a'.repeat(4001), /Problemas.*4000/],
  ['slug with capitals', `slug: ${SLUG}`, 'slug: Practica', /slug/i],
  ['slug different from the folder', `slug: ${SLUG}`, 'slug: otra-practica', /carpeta/],
  ['impossible date', '2026-12-10', '2026-02-30', /fecha/i],
  ['date in another format', '2026-12-10', '10/12/2026', /fecha/i],
  ['unknown area', '[automatizacion, programacion]', '[robotica]', /área/i],
  ['repeated area', '[automatizacion, programacion]', '[ia, ia]', /área/i],
  ['unknown status', 'estado: done', 'estado: hecho', /estado/i],
  ['unsupported language', 'idioma: es', 'idioma: es+en', /idioma/i],
  ['missing parent project', 'formacion-plc-s7-1200', 'no-existe', /proyecto/i],
  ['empty section', 'A filtrar rebotes.', '', /Qué aprendí.*vacía/],
  ['template text left in place', 'A filtrar rebotes.', '2-4 puntos concretos.', /ejemplo/],
  ['template note left after real text', 'A filtrar rebotes.', 'A filtrar. Dónde se usa esto en una planta real y qué buena práctica se aplica.', /ejemplo/],
  ['empty alt', '| Cinta con cinco cajas |', '| |', /alternativo/],
  ['empty caption', '| Escena general |', '| |', /muestra/],
  ['cover not in the table', 'portada: capturas/01_escena.png', 'portada: capturas/09.png', /portada/i],
  ['cover outside capturas', 'portada: capturas/01_escena.png', 'portada: ../01_escena.png', /portada/i],
  ['file name with a path', '| 02_programa.png', '| ../02_programa.png', /nombre/i],
  ['repeated file', '| 02_programa.png', '| 01_escena.png', /repetid/],
  ['missing file', '| 02_programa.png', '| 03_otra.png', /No existe.*03_otra/],
  ['file not in the ficha', '| 02_programa.png | Programa en TIA | Segmento con un CTU |\n', '', /02_programa\.png.*no aparece/],
  ['clip with another extension', '| 01_ciclo.mp4', '| 01_ciclo.mov', /MP4/],
  ['clip without duration', '| 10 s |', '| |', /duración/i],
  ['clip with a malformed duration', '| 10 s |', '| diez |', /duración/i],
  ['email in the text', 'A filtrar rebotes.', 'Dudas a nombre@example.com', /email/],
  ['password in the text', 'A filtrar rebotes.', 'Contraseña: hola', /contraseña/],
  ['user path in the text', 'A filtrar rebotes.', 'En C:\\Users\\alguien', /ruta/],
];
for (const [name, from, to, pattern] of FICHA_CASES) {
  test(`blocks: ${name}`, (t) => assertBlocked(makeSite(t, { ficha: swap(FICHA, from, to) }), pattern));
}

const FILE_CASES = [
  ['clip of 61 s', { [CLIP]: makeMp4({ seconds: 61 }) }, /5.*60/],
  ['clip of 4 s', { [CLIP]: makeMp4({ seconds: 4 }) }, /5.*60/],
  ['clip with audio', { [CLIP]: makeMp4({ tracks: ['vide', 'soun'] }) }, /audio/],
  ['clip with a data track', { [CLIP]: makeMp4({ tracks: ['vide', 'meta'] }) }, /pista/],
  ['clip without video', { [CLIP]: makeMp4({ tracks: [] }) }, /pista/],
  ['clip that is not MP4 inside', { [CLIP]: Buffer.from('hola, no soy vídeo') }, /MP4/],
  ['image that is not PNG or JPG inside', { 'capturas/01_escena.png': Buffer.from('<svg/>') }, /PNG/],
  ['unlisted clip', { 'clips/02_otro.mp4': makeMp4() }, /02_otro\.mp4.*no aparece/],
];
for (const [name, files, pattern] of FILE_CASES) {
  test(`blocks: ${name}`, (t) => assertBlocked(makeSite(t, { files }), pattern));
}

const SPLIT_CASES = [
  ['phone', 'Llama al 612 345\n678.', /teléfono/],
  ['password', 'La contraseña:\nhola.', /contraseña/],
  ['phone in a list', '- Llama al 612 345\n  678.', /teléfono/],
];
for (const [name, text, pattern] of SPLIT_CASES) {
  test(`blocks a ${name} split over two lines`, (t) => {
    assertBlocked(makeSite(t, { ficha: swap(FICHA, 'A filtrar rebotes.', text) }), pattern);
  });
}

test('warns about a private term split over two lines', (t) => {
  const ficha = swap(FICHA, 'A filtrar rebotes.', 'En el Instituto\nInventado.');
  assert.equal(validatePractice(makeSite(t, { ficha })).warnings.length, 1);
});

test('reports data found in one line only once', (t) => {
  const ficha = swap(FICHA, 'A filtrar rebotes.', 'Dudas a nombre@example.com');
  assert.equal(validatePractice(makeSite(t, { ficha })).errors.length, 1);
});

for (const seconds of [5, 33, 60]) {
  test(`accepts a clip of ${seconds} s`, (t) => {
    const { errors, practice } = validatePractice(makeSite(t, { files: { [CLIP]: makeMp4({ seconds }) } }));
    assert.deepEqual(errors, []);
    assert.equal(practice.clips[0].info.duration, seconds);
  });
}

test('blocks a clip of 51 MB', (t) => {
  const site = makeSite(t);
  truncateSync(join(site.dir, CLIP), 51 * 1024 * 1024);
  assertBlocked(site, /50 MB/);
});

test('warns about a clip over 10 MB', (t) => {
  const tail = Buffer.alloc(11 * 1024 * 1024);
  tail.writeUInt32BE(tail.length, 0);
  tail.write('free', 4, 'latin1');
  const files = { [CLIP]: Buffer.concat([makeMp4(), tail]) };
  const { errors, warnings } = validatePractice(makeSite(t, { files }));
  assert.deepEqual(errors, []);
  assert.match(warnings[0].message, /10 MB/);
});

test('blocks two images that would become the same WebP', (t) => {
  const ficha = swap(FICHA, '| 02_programa.png', '| 01_escena.jpg');
  assertBlocked(makeSite(t, { ficha }), /repetid/);
});

test('blocks folders inside capturas', (t) => {
  const site = makeSite(t);
  mkdirSync(join(site.dir, 'capturas', 'viejas'));
  assertBlocked(site, /viejas/);
});

test('reports every problem at once', (t) => {
  const ficha = swap(swap(FICHA, 'estado: done', 'estado: x'), 'idioma: es', 'idioma: fr');
  const { errors } = validatePractice(makeSite(t, { ficha, files: { [CLIP]: makeMp4({ seconds: 61 }) } }));
  assert.equal(errors.length, 3);
});

test('accepts practices without clips or parent project', (t) => {
  const noClips = FICHA.replace(/## Clips[\s\S]*?(?=## Enlaces)/, '');
  const ficha = swap(noClips, 'formacion-plc-s7-1200', 'ninguno');
  assert.deepEqual(validatePractice(makeSite(t, { ficha, files: { [CLIP]: null } })).errors, []);
});

test('rejects the untouched template', (t) => {
  const ficha = readFileSync(TEMPLATE, 'utf8');
  const { errors } = validatePractice(makeSite(t, { ficha }));
  assert.ok(errors.filter((e) => /ejemplo/.test(e.message)).length >= 7);
  assert.ok(errors.some((e) => /alternativo/.test(e.message)));
});

test('warns about template alt text and private terms', (t) => {
  const alt = swap(FICHA, 'Cinta con cinco cajas', 'Cinta con emisor, sensor y cuadro de mando');
  const ficha = swap(alt, 'A filtrar rebotes.', 'En el instituto inventado.');
  const { errors, warnings } = validatePractice(makeSite(t, { ficha }));
  assert.deepEqual(errors, []);
  assert.equal(warnings.length, 2);
});

test('warns when the private term list is missing', (t) => {
  assert.match(validatePractice(makeSite(t, { privado: null })).warnings[0].message, /\.privado\.txt/);
});

test('blocks a missing ficha and an invalid slug', (t) => {
  const site = makeSite(t, { ficha: null });
  assertBlocked(site, /ficha\.md/);
  assert.throws(() => validatePractice({ root: site.root, slug: '../fuera' }), /slug/);
});

test('command line reports errors and sets the exit code', () => {
  const script = fileURLToPath(new URL('./validar.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd: ROOT });

  const missing = run('evidencias/practica-que-no-existe');
  assert.equal(missing.status, 1);
  assert.match(missing.stdout + missing.stderr, /ficha\.md/);

  assert.match(run().stderr, /Uso/);
  assert.match(run('js').stderr, /evidencias/);
  assert.match(run('evidencias/../js').stderr, /evidencias/);
});

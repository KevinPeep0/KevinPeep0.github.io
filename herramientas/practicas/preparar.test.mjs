import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { FICHA, SLUG, makePng, makeSite, swap } from './ayudas-test.mjs';
import { convertImages } from './chrome.mjs';
import { preparePractice } from './preparar.mjs';

// Conversion itself is covered by the Chrome tests below.
const convert = async (images) => images.map(() => ({ data: Buffer.from('webp'), width: 40, height: 20 }));

test('builds the package', async (t) => {
  const site = makeSite(t);
  const result = await preparePractice({ ...site, convert });
  const out = join(site.dir, '.preparado');
  const data = JSON.parse(readFileSync(join(out, 'repo', 'practicas', SLUG, 'practica.json'), 'utf8'));

  assert.match(result.fingerprint, /^[0-9a-f]{64}$/);
  assert.equal(readFileSync(join(out, 'huella.txt'), 'utf8').trim(), result.fingerprint);
  assert.deepEqual(result.files.map((f) => f.path), [
    `Recursos/practicas/${SLUG}/01_ciclo.mp4`,
    `Recursos/practicas/${SLUG}/01_escena.webp`,
    `Recursos/practicas/${SLUG}/02_programa.webp`,
    `Recursos/practicas/${SLUG}/compartir.jpg`,
    `practicas/${SLUG}/index.html`,
    `practicas/${SLUG}/practica.json`,
  ]);
  assert.equal(data.project, 'formacion-plc-s7-1200');
  assert.deepEqual(data.cover, {
    src: `Recursos/practicas/${SLUG}/01_escena.webp`, w: 40, h: 20, alt: 'Cinta con cinco cajas', caption: 'Escena general',
  });
  assert.deepEqual(data.captures.map((c) => c.alt), ['Segmento con un CTU']);
  assert.deepEqual(data.clips, [{
    src: `Recursos/practicas/${SLUG}/01_ciclo.mp4`, w: 1280, h: 720, caption: 'El ciclo completo', duration: 10,
  }]);
});

test('builds the final page and a local copy of it for review', async (t) => {
  const site = makeSite(t);
  const { page } = await preparePractice({ ...site, convert });
  const final = readFileSync(join(site.dir, '.preparado', 'repo', 'practicas', SLUG, 'index.html'), 'utf8');
  const local = readFileSync(page, 'utf8');
  assert.ok(final.includes(`src="../../Recursos/practicas/${SLUG}/01_escena.webp"`));
  assert.ok(local.includes(`src="repo/Recursos/practicas/${SLUG}/01_escena.webp"`));
  assert.ok(local.includes('href="../../../css/styles.css"'));
  assert.ok(final.includes('Formación PLC S7-1200'));
});

test('removes metadata from clips', async (t) => {
  const site = makeSite(t);
  await preparePractice({ ...site, convert });
  const clip = readFileSync(join(site.dir, '.preparado', 'repo', 'Recursos', 'practicas', SLUG, '01_ciclo.mp4'), 'latin1');
  assert.ok(!clip.includes('OCULTO'));
});

test('escapes the text in the preview and shows all of it', async (t) => {
  const site = makeSite(t);
  const { preview } = await preparePractice({ ...site, convert });
  const html = readFileSync(preview, 'utf8');
  assert.ok(html.includes('Contar cajas &lt;sin&gt; perder ninguna.'));
  for (const text of ['Contaba doble', 'veinte cajas seguidas.', 'Segmento con un CTU', 'El ciclo completo', 'practica.json']) {
    assert.ok(html.includes(text), text);
  }
});

test('gives the same fingerprint for the same content and another for a change', async (t) => {
  const site = makeSite(t);
  const first = await preparePractice({ ...site, convert });
  const second = await preparePractice({ ...site, convert });
  writeFileSync(join(site.dir, 'ficha.md'), swap(FICHA, 'Cuenta cinco', 'Cuenta seis'));
  const third = await preparePractice({ ...site, convert });
  assert.equal(first.fingerprint, second.fingerprint);
  assert.notEqual(first.fingerprint, third.fingerprint);
});

test('does not prepare an invalid practice', async (t) => {
  const site = makeSite(t, { ficha: swap(FICHA, 'estado: done', 'estado: x') });
  await assert.rejects(preparePractice({ ...site, convert }), /estado/i);
  assert.equal(existsSync(join(site.dir, '.preparado')), false);
});

test('Chrome converts to WebP, limits the size and drops metadata', async () => {
  const [large, small] = await convertImages([
    { name: 'grande.png', type: 'image/png', data: makePng(2400, 1200) },
    { name: 'pequena.png', type: 'image/png', data: makePng(40, 20) },
  ]);
  assert.deepEqual([large.width, large.height, small.width, small.height], [1920, 960, 40, 20]);
  assert.equal(large.data.toString('latin1', 0, 4), 'RIFF');
  assert.equal(large.data.toString('latin1', 8, 12), 'WEBP');
  assert.ok(!large.data.includes('METADATO-OCULTO'));
});

test('Chrome makes a JPEG cropped to an exact size', async () => {
  const crop = { width: 1200, height: 627 };
  const [share] = await convertImages([{ name: 'a.png', type: 'image/png', data: makePng(500, 900), output: 'image/jpeg', crop }]);
  assert.deepEqual([share.width, share.height], [1200, 627]);
  assert.ok(share.data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])));
  assert.ok(!share.data.includes('METADATO-OCULTO'));
});

test('Chrome names the image it cannot read', async () => {
  const broken = { name: 'rota.png', type: 'image/png', data: makePng().subarray(0, 30) };
  await assert.rejects(convertImages([broken]), /rota\.png/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { FICHA, SLUG, makePng, makeSite, swap } from './ayudas-test.mjs';
import { ROOT } from './comun.mjs';
import { preparePractice } from './preparar.mjs';
import { publishPractice } from './publicar.mjs';

const convert = async (images) => images.map(() => ({ data: Buffer.from('webp'), width: 40, height: 20 }));

async function prepared(t) {
  const site = makeSite(t);
  const { fingerprint } = await preparePractice({ ...site, convert });
  return { ...site, fingerprint };
}

const mediaDir = (site) => join(site.root, 'Recursos', 'practicas', SLUG);

function assertRefused(site, pattern) {
  assert.throws(() => publishPractice(site), pattern);
  assert.equal(existsSync(join(site.root, 'practicas')), false);
  assert.equal(existsSync(mediaDir(site)), false);
}

test('copies only the approved files', async (t) => {
  const site = await prepared(t);
  const { written, removed } = publishPractice(site);
  assert.equal(written.length, 7);
  assert.equal(written.at(-1), 'js/practicas.js');
  assert.match(readFileSync(join(site.root, 'js', 'practicas.js'), 'utf8'), new RegExp(`practicas/${SLUG}/index.html`));
  assert.deepEqual(removed, []);
  assert.deepEqual(readdirSync(mediaDir(site)).sort(), ['01_ciclo.mp4', '01_escena.webp', '02_programa.webp', 'compartir.jpg']);
  assert.deepEqual(readdirSync(join(site.root, 'practicas', SLUG)).sort(), ['index.html', 'practica.json']);
});

test('refuses a malformed or different fingerprint', async (t) => {
  const site = await prepared(t);
  assertRefused({ ...site, fingerprint: undefined }, /huella/);
  assertRefused({ ...site, fingerprint: 'abc' }, /huella/);
  assertRefused({ ...site, fingerprint: 'a'.repeat(64) }, /huella/);
});

test('refuses when one letter of the package changes', async (t) => {
  const site = await prepared(t);
  appendFileSync(join(site.dir, '.preparado', 'repo', 'practicas', SLUG, 'practica.json'), ' ');
  assertRefused(site, /huella/);
});

test('refuses when the preview changes', async (t) => {
  const site = await prepared(t);
  appendFileSync(join(site.dir, '.preparado', 'vista-previa.html'), ' ');
  assertRefused(site, /huella/);
});

test('refuses when the ficha changes after approval', async (t) => {
  const site = await prepared(t);
  writeFileSync(join(site.dir, 'ficha.md'), swap(FICHA, 'Cuenta cinco', 'Cuenta seis'));
  assertRefused(site, /ficha\.md/);
});

test('refuses when a capture changes after approval', async (t) => {
  const site = await prepared(t);
  writeFileSync(join(site.dir, 'capturas', '01_escena.png'), makePng(50, 50));
  assertRefused(site, /01_escena\.png/);
});

test('refuses when the practice is no longer valid', async (t) => {
  const site = await prepared(t);
  writeFileSync(join(site.root, 'js', 'data.js'), 'window.SiteData = { areas: {}, projects: [] };');
  assertRefused(site, /proyecto/i);
});

test('refuses without a prepared package', (t) => {
  assertRefused({ ...makeSite(t), fingerprint: 'a'.repeat(64) }, /preparar/);
});

test('publishing twice updates instead of duplicating', async (t) => {
  const site = await prepared(t);
  publishPractice(site);
  const row = '| 02_programa.png | Programa en TIA | Segmento con un CTU |\n';
  writeFileSync(join(site.dir, 'ficha.md'), swap(swap(FICHA, row, ''), 'Cuenta cinco', 'Cuenta seis'));
  rmSync(join(site.dir, 'capturas', '02_programa.png'));
  const { fingerprint } = await preparePractice({ ...site, convert });

  const { removed } = publishPractice({ ...site, fingerprint });

  assert.deepEqual(removed, [`Recursos/practicas/${SLUG}/02_programa.webp`]);
  assert.deepEqual(readdirSync(mediaDir(site)).sort(), ['01_ciclo.mp4', '01_escena.webp', 'compartir.jpg']);
  assert.equal(readFileSync(join(site.root, 'js', 'practicas.js'), 'utf8').split('index.html').length, 2);
  assert.match(readFileSync(join(site.root, 'practicas', SLUG, 'practica.json'), 'utf8'), /Cuenta seis/);
});

test('command line requires the fingerprint', () => {
  const script = fileURLToPath(new URL('./publicar.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, 'evidencias/practica-que-no-existe'], { encoding: 'utf8', cwd: ROOT });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /huella/);
});

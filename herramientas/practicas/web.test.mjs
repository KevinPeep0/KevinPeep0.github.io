// The real site files, with a practice published in a temporary copy.
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { SLUG, dumpDom, makePng, makeSite } from './ayudas-test.mjs';
import { ROOT } from './comun.mjs';
import { preparePractice } from './preparar.mjs';
import { publishPractice } from './publicar.mjs';

let pages;
let cleanup;

before(async () => {
  const site = makeSite({ after: (remove) => { cleanup = remove; } }, { files: { 'capturas/01_escena.png': makePng(800, 450) } });
  for (const path of ['js', 'css', 'index.html', 'proyectos.html']) cpSync(join(ROOT, path), join(site.root, path), { recursive: true });
  for (const name of ['index.html', 'proyectos.html']) {
    const path = join(site.root, name);
    // No network in the tests.
    writeFileSync(path, readFileSync(path, 'utf8').replace(/<(?:script|link)[^>]*https:[^>]*>(?:<\/script>)?/g, ''));
  }
  const { fingerprint } = await preparePractice(site);
  publishPractice({ ...site, fingerprint });
  pages = {
    home: dumpDom(join(site.root, 'index.html')),
    projects: dumpDom(join(site.root, 'proyectos.html')),
    practice: dumpDom(join(site.root, 'practicas', SLUG, 'index.html')),
  };
  cleanup();
});

const card = (html) => html.slice(html.indexOf('class="card post"')).split('</article>')[0];

test('home shows the practice card first, with date and link', () => {
  const html = card(pages.home);
  assert.ok(html.includes('Cinta con contador: lote de 5 cajas'));
  assert.ok(html.includes('Formación PLC S7-1200'));
  assert.ok(html.includes('Foto · 3'));
  assert.ok(html.includes('10 dic 2026'));
  assert.match(html, new RegExp(`<a[^>]*href="practicas/${SLUG}/index.html"[^>]*>Leer la práctica</a>`));
});

test('projects page shows the parent project with the practice in its logbook', () => {
  const row = pages.projects.slice(pages.projects.indexOf('id="formacion-plc-s7-1200"')).split('id="variador"')[0];
  assert.ok(row.includes('En desarrollo'));
  assert.ok(row.includes('Última actualización: 10 dic 2026'));
  assert.ok(row.includes('Leer la práctica'));
});

test('posts without a page keep their card without a link', () => {
  const html = pages.projects.slice(pages.projects.indexOf('id="robot-ur"')).split('id="gemma"')[0];
  assert.ok(html.includes('Robot UR sincronizado con el PLC'));
  assert.ok(!html.includes('Leer la práctica'));
});

test('practice page marks the first index link and adds the play button', () => {
  assert.match(pages.practice, /<a href="#reto" aria-current="true"/);
  assert.match(pages.practice, /<button[^>]*aria-label="Reproducir: El ciclo completo"/);
});

test('safeUrl admits practice pages and rejects other origins', () => {
  const window = {};
  runInNewContext(readFileSync(join(ROOT, 'js', 'render.js'), 'utf8'), { window, URL, Intl });
  const { safeUrl } = window.Render;
  for (const url of ['practicas/x/index.html', 'Recursos/a.webp', './a', '/a', 'https://example.com/']) assert.equal(safeUrl(url), url);
  for (const url of ['javascript:alert(1)', 'practicas/javascript:alert(1)', '//malo.example', '/\\malo.example', '/\t/malo.example', '/\n/malo.example', 'http://example.com/', 'otra/x', '', null]) {
    assert.equal(safeUrl(url), null, String(url));
  }
});

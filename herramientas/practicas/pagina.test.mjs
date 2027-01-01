import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT } from './comun.mjs';
import { renderPage } from './pagina.mjs';

const TEMPLATE = readFileSync(join(ROOT, 'plantillas', 'practica.html'), 'utf8');
const SITE = { areas: { automatizacion: 'Automatización', ia: 'IA' }, projects: { padre: 'Formación <PLC>' } };
const media = (name) => ({ src: `Recursos/practicas/mi-practica/${name}.webp`, w: 800, h: 450, alt: `Alt ${name}`, caption: `Pie ${name}` });
const DATA = {
  version: 1,
  slug: 'mi-practica',
  title: 'Cinta & "contador" <script>alert(1)</script>',
  date: '2026-12-01',
  project: 'padre',
  areas: ['automatizacion', 'ia'],
  tags: ['S7-1200', '<b>KOP</b>'],
  status: 'done',
  lang: 'es',
  summary: 'Primera frase.\n\nSegunda con {{title}}.',
  sections: {
    challenge: [{ type: 'p', text: 'Contar <cajas>.' }],
    solution: [{ type: 'ul', items: ['TON para la espera. Cuenta tres segundos.', 'Dos segmentos'] }],
    problems: [{ symptom: 'Se para', cause: 'El sensor', fix: 'Una marca', check: 'Diez piezas' }],
    result: [{ type: 'p', text: 'Funciona:' }, { type: 'ul', items: ['START arranca'] }],
    learning: [{ type: 'ol', items: ['Mirar el sensor'] }],
    industry: [{ type: 'p', text: 'Envasado.' }],
  },
  cover: media('portada'),
  captures: [media('programa'), media('driver')],
  clips: [{ src: 'Recursos/practicas/mi-practica/ciclo.mp4', w: 1280, h: 720, caption: 'El ciclo', duration: 10 }],
  share: { src: 'Recursos/practicas/mi-practica/compartir.jpg', w: 1200, h: 627 },
  links: { code: 'https://github.com/ejemplo/cinta', docs: ['https://example.com/guia?a=1&b=2'] },
};
const PUBLIC = { site: '../../', media: '../../' };
const render = (changes = {}, base = PUBLIC) => renderPage({ template: TEMPLATE, data: { ...DATA, ...changes }, site: SITE, base });

test('shows all the content, escaped', () => {
  const html = render();
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<b>KOP'));
  for (const text of [
    'Cinta &amp; &quot;contador&quot; &lt;script&gt;', 'Primera frase.', 'Contar &lt;cajas&gt;.', 'Cuenta tres segundos.',
    'Se para', 'El sensor', 'Una marca', 'Diez piezas', 'START arranca', 'Mirar el sensor', 'Envasado.',
    'Terminada', '1 dic 2026', 'Automatización + IA', '3 capturas · 1 clip', 'Alt driver', 'Pie programa', 'El ciclo', '10 s',
    'https://example.com/guia?a=1&amp;b=2', 'Formación &lt;PLC&gt;',
  ]) assert.ok(html.includes(text), text);
});

test('does not expand placeholders that come from the content', () => {
  assert.ok(render().includes('Segunda con {{title}}.'));
});

test('carries absolute data for link previews', () => {
  const html = render();
  const page = 'https://kevinpeep0.github.io/practicas/mi-practica/';
  assert.ok(html.includes(`<link rel="canonical" href="${page}">`));
  assert.ok(html.includes(`<meta property="og:url" content="${page}">`));
  assert.ok(html.includes('<meta property="og:image" content="https://kevinpeep0.github.io/Recursos/practicas/mi-practica/compartir.jpg">'));
  assert.match(html, /<meta property="og:title" content="Cinta &amp; &quot;contador&quot;/);
});

test('shortens a long description at a word', () => {
  const [, description] = render({ summary: 'palabra '.repeat(80).trim() }).match(/<meta name="description" content="([^"]*)"/);
  assert.ok(description.length <= 160);
  assert.match(description, /palabra…$/);
});

test('index links match the sections of the page', () => {
  const html = render();
  const targets = [...new Set([...html.matchAll(/<a href="#([\w-]+)"/g)].map(([, id]) => id))].filter((id) => id !== 'main');
  assert.deepEqual(targets, ['reto', 'solucion', 'problemas', 'resultado', 'capturas', 'clips', 'aprendizaje', 'industria']);
  for (const id of targets) assert.equal(html.split(`id="${id}"`).length, 2, id);
});

test('omits what the practice does not have', () => {
  const html = render({ captures: [], clips: [], links: { code: null, docs: [] }, project: null, status: 'wip' });
  assert.ok(!html.includes('#capturas') && !html.includes('#clips'));
  assert.ok(!html.includes('Código en GitHub') && !html.includes('Documentación externa'));
  assert.ok(html.includes('1 captura<') && html.includes('En desarrollo'));
  assert.ok(html.includes('href="../../proyectos.html"'));
});

test('uses the base paths for site files and media', () => {
  const html = render({}, { site: '../../../', media: 'repo/' });
  assert.ok(html.includes('href="../../../css/styles.css"'));
  assert.ok(html.includes('src="repo/Recursos/practicas/mi-practica/portada.webp"'));
  assert.ok(html.includes('href="../../../proyectos.html#padre"'));
});

test('emphasises a short opening sentence only when text follows', () => {
  const html = render();
  assert.ok(html.includes('<strong>TON para la espera.</strong> Cuenta tres segundos.'));
  assert.ok(html.includes('<li>Dos segmentos</li>'));
});

test('works without JavaScript: no inline handlers, native video controls', () => {
  const html = render();
  assert.match(html, /<video [^>]*controls/);
  assert.ok(!/\son\w+="/.test(html));
});

test('fails if the template has an unknown placeholder', () => {
  assert.throws(() => renderPage({ template: '{{nada}}', data: DATA, site: SITE, base: PUBLIC }), /nada/);
});

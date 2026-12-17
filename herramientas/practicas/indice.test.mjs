import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { makeSite } from './ayudas-test.mjs';
import { writeIndex } from './indice.mjs';

const image = (name) => ({ src: `Recursos/practicas/x/${name}.webp`, w: 8, h: 4, alt: name, caption: name });
const practice = (slug, date) => ({
  slug, date, project: 'formacion-plc-s7-1200', title: `Título ${slug}`, summary: 'Resumen',
  cover: image('portada'), captures: [image('otra')],
  clips: [{ src: 'Recursos/practicas/x/c.mp4', w: 16, h: 9, caption: 'Ciclo', duration: 10 }],
});

function addPractice(root, data) {
  mkdirSync(join(root, 'practicas', data.slug), { recursive: true });
  writeFileSync(join(root, 'practicas', data.slug, 'practica.json'), JSON.stringify(data));
}

/** Runs the generated file the way a browser does and returns the posts. */
function postsAfter(root, posts) {
  const window = { SiteData: Object.freeze({ areas: { ia: 'IA' }, posts: Object.freeze(posts) }) };
  runInNewContext(readFileSync(join(root, 'js', 'practicas.js'), 'utf8'), { window });
  assert.equal(window.SiteData.areas.ia, 'IA');
  assert.ok(Object.isFrozen(window.SiteData) && Object.isFrozen(window.SiteData.posts));
  return JSON.parse(JSON.stringify(window.SiteData.posts));
}

test('adds the practices to the posts, newest first and undated last', (t) => {
  const { root } = makeSite(t);
  addPractice(root, practice('primera', '2026-01-01'));
  addPractice(root, practice('segunda', '2026-03-01'));
  assert.equal(writeIndex(root), 'js/practicas.js');

  const posts = postsAfter(root, [{ title: 'Sin fecha', date: null }, { title: 'Manual', date: '2026-02-01' }]);

  assert.deepEqual(posts.map((post) => post.title), ['Título segunda', 'Manual', 'Título primera', 'Sin fecha']);
  assert.deepEqual(posts[0], {
    project: 'formacion-plc-s7-1200',
    title: 'Título segunda',
    body: 'Resumen',
    date: '2026-03-01',
    url: 'practicas/segunda/index.html',
    media: [
      { type: 'image', src: 'Recursos/practicas/x/portada.webp', w: 8, h: 4, alt: 'portada' },
      { type: 'image', src: 'Recursos/practicas/x/otra.webp', w: 8, h: 4, alt: 'otra' },
      { type: 'video', src: 'Recursos/practicas/x/c.mp4', w: 16, h: 9, alt: 'Ciclo' },
    ],
  });
});

test('works with no practices and gives the same result twice', (t) => {
  const { root } = makeSite(t);
  writeIndex(root);
  const first = readFileSync(join(root, 'js', 'practicas.js'), 'utf8');
  writeIndex(root);
  assert.equal(readFileSync(join(root, 'js', 'practicas.js'), 'utf8'), first);
  assert.deepEqual(postsAfter(root, [{ title: 'A', date: null }]), [{ title: 'A', date: null }]);
});

test('names the practica.json that cannot be read', (t) => {
  const { root } = makeSite(t);
  mkdirSync(join(root, 'practicas', 'rota'), { recursive: true });
  writeFileSync(join(root, 'practicas', 'rota', 'practica.json'), '{');
  assert.throws(() => writeIndex(root), /practicas\/rota\/practica\.json/);
  writeFileSync(join(root, 'practicas', 'rota', 'practica.json'), '{}');
  assert.throws(() => writeIndex(root), /practicas\/rota\/practica\.json/);
});

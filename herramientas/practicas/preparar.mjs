// Validates, converts and packs a practice for review. Touches nothing outside evidencias/.
// Usage: node herramientas/practicas/preparar.mjs evidencias/<slug>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { convertImages } from './chrome.mjs';
import { ROOT, formatIssues, practiceDir, runCli, slugFromArg } from './comun.mjs';
import { stripMp4Metadata } from './medios.mjs';
import {
  FINGERPRINT_FILE, PACKAGE_DIR, PREVIEW_FILE, REPO_PREFIX, SOURCES_FILE, fingerprintOf, mediaPath, pagePath, sha256,
} from './paquete.mjs';
import { formatSize, renderPreview } from './previa.mjs';
import { validatePractice } from './validar.mjs';

const toJson = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

/** Public data of the practice. Keys follow the naming of js/data.js. */
function buildData({ slug, meta, sections, problems, links }, images, clips) {
  const coverFile = meta.portada.value.slice('capturas/'.length);
  const isCover = ({ file }) => file === coverFile;
  const publicImage = ({ src, w, h, alt, caption }) => ({ src, w, h, alt, caption });
  const { summary, ...rest } = sections;
  const blocks = Object.fromEntries(Object.entries(rest).map(([key, value]) => [key, value.blocks]));
  return {
    version: 1,
    slug,
    title: meta.titulo.value,
    date: meta.fecha.value,
    project: meta.proyecto_padre.value === 'ninguno' ? null : meta.proyecto_padre.value,
    areas: meta.areas.value,
    tags: meta.etiquetas.value,
    status: meta.estado.value,
    lang: meta.idioma.value,
    summary: summary.text,
    sections: { ...blocks, problems },
    cover: publicImage(images.find(isCover)),
    captures: images.filter((image) => !isCover(image)).map(publicImage),
    clips: clips.map(({ src, caption, info }) => ({ src, w: info.width, h: info.height, caption, duration: info.duration })),
    links,
  };
}

async function buildMedia(dir, { slug, captures, clips }, convert) {
  const base = mediaPath(slug);
  const load = (folder) => (row) => ({ ...row, source: `${folder}/${row.file}`, original: readFileSync(join(dir, folder, row.file)) });
  const rawImages = captures.map(load('capturas'));
  const rawClips = clips.map(load('clips'));
  const converted = await convert(rawImages.map(({ file, type, original }) => ({ name: file, type, data: original })));
  return {
    images: rawImages.map((image, index) => ({
      ...image,
      src: `${base}/${image.file.replace(/\.[^.]+$/, '.webp')}`,
      data: converted[index].data,
      w: converted[index].width,
      h: converted[index].height,
    })),
    clips: rawClips.map((clip) => ({
      ...clip,
      src: `${base}/${clip.file.replace(/\.[^.]+$/, '.mp4')}`,
      data: stripMp4Metadata(clip.original),
    })),
  };
}

function writePackage(dir, files, fingerprint) {
  const base = join(dir, PACKAGE_DIR);
  rmSync(base, { recursive: true, force: true });
  for (const [path, data] of [...files, [FINGERPRINT_FILE, `${fingerprint}\n`]]) {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), data);
  }
  return join(base, PREVIEW_FILE);
}

/** @returns {Promise<{ fingerprint: string, preview: string, files: {path: string, size: number}[], warnings: object[] }>} */
export async function preparePractice({ root = ROOT, slug, convert = convertImages }) {
  const { errors, warnings, practice } = validatePractice({ root, slug });
  if (!practice) throw new Error(formatIssues('Errores', errors));

  const dir = practiceDir(root, slug);
  const { images, clips } = await buildMedia(dir, practice, convert);
  const data = buildData(practice, images, clips);
  const published = [
    ...[...images, ...clips].map((media) => [media.src, media.data]),
    [`${pagePath(slug)}/practica.json`, toJson(data)],
  ].sort(([a], [b]) => (a < b ? -1 : 1));
  const files = published.map(([path, content]) => ({ path, size: content.length }));
  const sections = Object.entries(practice.sections)
    .filter(([key]) => key !== 'summary').map(([key, { title }]) => ({ key, title }));
  const sources = Object.fromEntries([
    ['ficha.md', sha256(practice.source)],
    ...[...images, ...clips].map(({ source, original }) => [source, sha256(original)]),
  ]);
  const contents = new Map([
    ...published.map(([path, content]) => [REPO_PREFIX + path, content]),
    [PREVIEW_FILE, Buffer.from(renderPreview({ data, sections, files, warnings }))],
    [SOURCES_FILE, toJson(sources)],
  ]);
  const fingerprint = fingerprintOf(contents);
  return { fingerprint, files, warnings, preview: writePackage(dir, contents, fingerprint) };
}

if (import.meta.main) {
  await runCli(async ([arg]) => {
    const slug = slugFromArg(arg, 'node herramientas/practicas/preparar.mjs evidencias/<slug>');
    const { fingerprint, files, warnings, preview } = await preparePractice({ slug });
    if (warnings.length) console.log(formatIssues('Avisos', warnings));
    console.log('Archivos que se publicarán:');
    files.forEach(({ path, size }) => console.log(`  - ${path} (${formatSize(size)})`));
    console.log(`Vista previa: ${preview}\nHuella: ${fingerprint}`);
  });
}

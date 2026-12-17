// Validates, converts and packs a practice for review. Touches nothing outside evidencias/.
// Usage: node herramientas/practicas/preparar.mjs evidencias/<slug>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { convertImages } from './chrome.mjs';
import { ROOT, formatIssues, practiceDir, runCli, slugFromArg } from './comun.mjs';
import { stripMp4Metadata } from './medios.mjs';
import { renderPage } from './pagina.mjs';
import {
  FINGERPRINT_FILE, LOCAL_PAGE_FILE, PACKAGE_DIR, PREVIEW_FILE, REPO_PREFIX, SOURCES_FILE, fingerprintOf, mediaPath, pagePath, sha256,
} from './paquete.mjs';
import { formatSize, renderPreview } from './previa.mjs';
import { readSiteData } from './sitio.mjs';
import { validatePractice } from './validar.mjs';

// LinkedIn does not reliably show WebP, so shared links use a JPEG of the cover.
const SHARE_SIZE = { width: 1200, height: 627 };
// From practicas/<slug>/ and from evidencias/<slug>/.preparado/ to the root of the site.
const PUBLIC_BASE = { site: '../../', media: '../../' };
const LOCAL_BASE = { site: '../../../', media: REPO_PREFIX };

const toJson = (value) => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);

/** Public data of the practice. Keys follow the naming of js/data.js. */
function buildData({ slug, meta, sections, problems, links }, { images, clips, share }) {
  const isCover = ({ source }) => source === meta.portada.value;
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
    share: { src: share.src, w: share.w, h: share.h },
    links,
  };
}

async function buildMedia(dir, { slug, meta, captures, clips }, convert) {
  const base = mediaPath(slug);
  const load = (folder) => (row) => ({ ...row, source: `${folder}/${row.file}`, original: readFileSync(join(dir, folder, row.file)) });
  const rawImages = captures.map(load('capturas'));
  const rawClips = clips.map(load('clips'));
  const toInput = ({ file, type, original }) => ({ name: file, type, data: original });
  const cover = rawImages.find(({ source }) => source === meta.portada.value);
  const converted = await convert([
    ...rawImages.map(toInput),
    { ...toInput(cover), output: 'image/jpeg', crop: SHARE_SIZE },
  ]);
  return {
    share: { src: `${base}/compartir.jpg`, data: converted.at(-1).data, w: SHARE_SIZE.width, h: SHARE_SIZE.height },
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
  return { preview: join(base, PREVIEW_FILE), page: join(base, LOCAL_PAGE_FILE) };
}

/** @returns {Promise<{ fingerprint: string, preview: string, page: string, files: {path: string, size: number}[], warnings: object[] }>} */
export async function preparePractice({ root = ROOT, slug, convert = convertImages }) {
  const { errors, warnings, practice } = validatePractice({ root, slug });
  if (!practice) throw new Error(formatIssues('Errores', errors));

  const dir = practiceDir(root, slug);
  const { images, clips, share } = await buildMedia(dir, practice, convert);
  const data = buildData(practice, { images, clips, share });
  const template = readFileSync(join(root, 'plantillas', 'practica.html'), 'utf8');
  const site = readSiteData(root);
  const page = (base) => Buffer.from(renderPage({ template, data, site, base }));
  const published = [
    ...[...images, ...clips, share].map((media) => [media.src, media.data]),
    [`${pagePath(slug)}/index.html`, page(PUBLIC_BASE)],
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
    [LOCAL_PAGE_FILE, page(LOCAL_BASE)],
    [SOURCES_FILE, toJson(sources)],
  ]);
  const fingerprint = fingerprintOf(contents);
  return { fingerprint, files, warnings, ...writePackage(dir, contents, fingerprint) };
}

if (import.meta.main) {
  await runCli(async ([arg]) => {
    const slug = slugFromArg(arg, 'node herramientas/practicas/preparar.mjs evidencias/<slug>');
    const { fingerprint, files, warnings, preview, page } = await preparePractice({ slug });
    if (warnings.length) console.log(formatIssues('Avisos', warnings));
    console.log('Archivos que se publicarán:');
    files.forEach(({ path, size }) => console.log(`  - ${path} (${formatSize(size)})`));
    console.log(`Vista previa: ${preview}\nPágina final: ${page}\nHuella: ${fingerprint}`);
  });
}

// Copies an approved package into the repository. It does not commit or push.
// Usage: node herramientas/practicas/publicar.mjs evidencias/<slug> --huella <sha256>
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, formatIssues, practiceDir, runCli, slugFromArg } from './comun.mjs';
import { writeIndex } from './indice.mjs';
import { REPO_PREFIX, SOURCES_FILE, fingerprintOf, mediaPath, pagePath, readPackage, sha256 } from './paquete.mjs';
import { validatePractice } from './validar.mjs';

const USAGE = 'node herramientas/practicas/publicar.mjs evidencias/<slug> --huella <sha256>';
const REDO = 'Vuelve a preparar la práctica y a revisar la vista previa.';
const MEDIA_NAME = /^[\w-]+\.(?:webp|mp4|jpg)$/;
const PAGE_FILES = ['index.html', 'practica.json'];

function assertApproved(files, fingerprint) {
  if (!files) throw new Error('No hay nada preparado: ejecuta antes preparar.mjs.');
  if (fingerprintOf(files) !== fingerprint) throw new Error(`La huella no coincide con la aprobada. ${REDO}`);
}

function assertSourcesUnchanged(dir, files) {
  const sources = JSON.parse(files.get(SOURCES_FILE).toString('utf8'));
  const changed = Object.entries(sources).filter(([path, hash]) => {
    const source = join(dir, path);
    return !existsSync(source) || sha256(readFileSync(source)) !== hash;
  });
  if (changed.length) throw new Error(`Ha cambiado después de aprobar: ${changed.map(([path]) => path).join(', ')}. ${REDO}`);
}

function isAllowed(path, slug) {
  const [folder, name] = [dirname(path), path.slice(path.lastIndexOf('/') + 1)];
  return (folder === mediaPath(slug) && MEDIA_NAME.test(name))
    || (folder === pagePath(slug) && PAGE_FILES.includes(name));
}

function selectFiles(files, slug) {
  const selected = [...files].filter(([path]) => path.startsWith(REPO_PREFIX))
    .map(([path, data]) => [path.slice(REPO_PREFIX.length), data]);
  const strange = selected.find(([path]) => !isAllowed(path, slug));
  if (strange) throw new Error(`El paquete contiene un archivo no permitido: ${strange[0]}`);
  return selected;
}

/** Media of an earlier version that the new one no longer uses. */
function removeStale(root, slug, kept) {
  const base = mediaPath(slug);
  const dir = join(root, base);
  if (!existsSync(dir)) return [];
  const stale = readdirSync(dir).filter((name) => MEDIA_NAME.test(name) && !kept.includes(`${base}/${name}`));
  stale.forEach((name) => rmSync(join(dir, name)));
  return stale.map((name) => `${base}/${name}`);
}

/** @returns {{ written: string[], removed: string[] }} */
export function publishPractice({ root = ROOT, slug, fingerprint }) {
  if (!/^[0-9a-f]{64}$/.test(fingerprint ?? '')) throw new Error(`Falta la huella aprobada (--huella). Uso: ${USAGE}`);
  const dir = practiceDir(root, slug);
  const files = readPackage(dir);
  assertApproved(files, fingerprint);
  assertSourcesUnchanged(dir, files);
  const { errors } = validatePractice({ root, slug });
  if (errors.length) throw new Error(formatIssues('La práctica ya no es válida', errors));

  const selected = selectFiles(files, slug);
  for (const [path, data] of selected) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  }
  const paths = selected.map(([path]) => path);
  const removed = removeStale(root, slug, paths);
  return { written: [...paths, writeIndex(root)], removed };
}

if (import.meta.main) {
  await runCli((args) => {
    const { values, positionals } = parseArgs({ args, options: { huella: { type: 'string' } }, allowPositionals: true });
    const slug = slugFromArg(positionals[0], USAGE);
    const { written, removed } = publishPractice({ slug, fingerprint: values.huella });
    written.forEach((path) => console.log(`Copiado: ${path}`));
    removed.forEach((path) => console.log(`Borrado: ${path}`));
  });
}

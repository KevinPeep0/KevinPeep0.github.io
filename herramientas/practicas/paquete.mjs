// The prepared package and its fingerprint.
//   .preparado/repo/             files for the repository, with their final paths
//   .preparado/vista-previa.html text, media and file list to review
//   .preparado/pagina.html       the final page, with paths that work from here
//   .preparado/origen.json       hashes of the ficha and media it was built from
//   .preparado/huella.txt        fingerprint of everything above
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const PACKAGE_DIR = '.preparado';
export const REPO_PREFIX = 'repo/';
export const PREVIEW_FILE = 'vista-previa.html';
export const LOCAL_PAGE_FILE = 'pagina.html';
export const SOURCES_FILE = 'origen.json';
export const FINGERPRINT_FILE = 'huella.txt';

export const mediaPath = (slug) => `Recursos/practicas/${slug}`;
export const pagePath = (slug) => `practicas/${slug}`;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** @param {Map<string, Buffer>} files package path → content */
export function fingerprintOf(files) {
  const entries = [...files].map(([path, data]) => [path, sha256(data)]).sort(([a], [b]) => (a < b ? -1 : 1));
  return sha256(JSON.stringify(entries));
}

/** Loads the whole package so that what is hashed is exactly what gets copied. */
export function readPackage(dir) {
  const base = join(dir, PACKAGE_DIR);
  if (!existsSync(base)) return null;
  const files = readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => [relative(base, path).split(sep).join('/'), path])
    .filter(([name]) => name !== FINGERPRINT_FILE);
  return new Map(files.map(([name, path]) => [name, readFileSync(path)]));
}

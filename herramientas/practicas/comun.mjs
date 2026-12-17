// Shared paths and command-line helpers.
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const MB = 1024 * 1024;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isSlug(value) {
  return typeof value === 'string' && value.length >= 2 && value.length <= 60 && SLUG_PATTERN.test(value);
}

/** Every function that builds a path from a slug goes through here. */
export function practiceDir(root, slug) {
  if (!isSlug(slug)) throw new Error('El slug solo admite minúsculas, números y guiones (2-60 caracteres).');
  return join(root, 'evidencias', slug);
}

/** Turns the "evidencias/<slug>" argument into a slug, rejecting anything outside that folder. */
export function slugFromArg(arg, usage) {
  if (!arg) throw new Error(`Uso: ${usage}`);
  const slug = relative(join(ROOT, 'evidencias'), resolve(arg));
  if (!isSlug(slug)) throw new Error('La ruta debe ser evidencias/<slug>, con minúsculas, números y guiones.');
  return slug;
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export function formatIssue({ line, message }) {
  return line ? `Línea ${line}: ${message}` : message;
}

export function formatIssues(title, issues) {
  return [`${title} (${issues.length}):`, ...issues.map((issue) => `  - ${formatIssue(issue)}`)].join('\n');
}

/** Runs a command and turns any failure into a plain message and exit code 1. */
export async function runCli(main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

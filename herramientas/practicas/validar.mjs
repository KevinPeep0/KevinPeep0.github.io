// Checks a practice and lists every problem at once.
// Usage: node herramientas/practicas/validar.mjs evidencias/<slug>
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { MB, ROOT, formatIssues, isSlug, practiceDir, runCli, slugFromArg } from './comun.mjs';
import { parseFicha } from './ficha.mjs';
import { imageType, probeMp4 } from './medios.mjs';
import { scanText } from './sensibles.mjs';

const TITLE_MAX = 160;
const SUMMARY_MAX = 1200;
const SECTION_MAX = 4000;
const IMAGE_MAX_MB = 30; // Limit of what is sent to Chrome in one message.
const CLIP_MAX_MB = 50;
const CLIP_HEAVY_MB = 10;
const CLIP_MIN_SECONDS = 5;
const CLIP_MAX_SECONDS = 15;
const NO_PARENT = 'ninguno';
const IMAGE_NAME = /^[a-z0-9][a-z0-9_-]*\.(?:png|jpe?g)$/i;
const CLIP_NAME = /^[a-z0-9][a-z0-9_-]*\.mp4$/i;
const DURATION = /^\d+(?:-\d+)? s$/;
const SYSTEM_FILES = ['thumbs.db', 'desktop.ini', '.ds_store'];
const MIN_FRAGMENT = 15;

const length = (text) => [...text].length;
const stem = (file) => file.replace(/\.[^.]+$/, '').toLowerCase();

/** data.js is the site's own file; it only assigns window.SiteData. */
function readSiteData(root) {
  const window = {};
  runInNewContext(readFileSync(join(root, 'js', 'data.js'), 'utf8'), { window });
  return { areas: Object.keys(window.SiteData.areas), projects: window.SiteData.projects.map((project) => project.slug) };
}

function readPrivateTerms(root) {
  const path = join(root, 'evidencias', '.privado.txt');
  if (!existsSync(path)) return null;
  return readFileSync(path, 'utf8').replace(/^﻿/, '').split(/\r?\n/)
    .map((term) => term.trim()).filter((term) => term && !term.startsWith('#'));
}

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function checkMeta(meta, slug, site) {
  const rules = {
    slug: (value) => (!isSlug(value) && 'El slug solo admite minúsculas, números y guiones (2-60 caracteres).')
      || (value !== slug && `El slug debe ser igual que la carpeta («${slug}»).`),
    titulo: (value) => length(value) > TITLE_MAX && `El título tiene ${length(value)} caracteres (máximo ${TITLE_MAX}).`,
    fecha: (value) => !isRealDate(value) && 'La fecha debe existir y tener el formato AAAA-MM-DD.',
    areas: (value) => (value.some((area) => !site.areas.includes(area)) || new Set(value).size < value.length)
      && `Área no válida o repetida. Opciones: ${site.areas.join(', ')}.`,
    estado: (value) => !['done', 'wip'].includes(value) && 'El estado debe ser done o wip.',
    idioma: (value) => value !== 'es' && 'El idioma debe ser es.',
    proyecto_padre: (value) => value !== NO_PARENT && !site.projects.includes(value)
      && `El proyecto padre «${value}» no existe en js/data.js.`,
  };
  return Object.entries(rules).flatMap(([key, check]) => {
    const field = meta[key];
    const message = field && field.value !== null && check(field.value);
    return message ? [{ line: field.line, message }] : [];
  });
}

/** Sentences of the template that must not reach the site. */
function exampleFragments(template) {
  return Object.values(template.sections)
    .flatMap(({ text }) => text.split(/\n+|(?<=\.)\s+/))
    .map((fragment) => fragment.trim())
    .filter((fragment) => fragment.length >= MIN_FRAGMENT);
}

function checkSections(sections, template) {
  const fragments = exampleFragments(template);
  return Object.entries(sections).flatMap(([key, { title, line, text }]) => {
    if (!text) return [{ line, message: `La sección «${title}» está vacía.` }];
    const max = key === 'summary' ? SUMMARY_MAX : SECTION_MAX;
    const issues = [];
    if (length(text) > max) issues.push({ line, message: `«${title}» tiene ${length(text)} caracteres (máximo ${max}).` });
    if (fragments.some((fragment) => text.includes(fragment))) {
      issues.push({ line, message: `«${title}» conserva texto de ejemplo de la plantilla.` });
    }
    return issues;
  });
}

// ---------- files ----------

function checkRows(rows, { pattern, nameHelp }) {
  const seen = new Set();
  return rows.flatMap((row) => {
    const { line, file, caption } = row;
    const issues = [];
    if (!pattern.test(file)) issues.push({ line, message: `Nombre de archivo no válido. ${nameHelp}` });
    if (seen.has(stem(file))) issues.push({ line, message: `Nombre repetido: «${file}».` });
    if (!caption) issues.push({ line, message: 'Falta decir qué muestra el archivo.' });
    seen.add(stem(file));
    return issues;
  });
}

function checkFolder(dir, folder, rows, pattern) {
  const path = join(dir, folder);
  const entries = existsSync(path) ? readdirSync(path, { withFileTypes: true }) : [];
  const relevant = entries.filter(({ name }) => !SYSTEM_FILES.includes(name.toLowerCase()));
  // Links and folders are rejected: only plain files can be published.
  const files = relevant.filter((entry) => entry.isFile()).map(({ name }) => name);
  const listed = rows.map(({ file }) => file);
  return [
    ...relevant.filter((entry) => !entry.isFile())
      .map(({ name }) => ({ message: `${folder}/${name} no es un archivo normal: sácalo de la carpeta.` })),
    ...files.filter((name) => !listed.includes(name))
      .map((name) => ({ message: `${folder}/${name} no aparece en la ficha.` })),
    ...rows.filter(({ file }) => pattern.test(file) && !files.includes(file))
      .map(({ line, file }) => ({ line, message: `No existe ${folder}/${file} (se distinguen mayúsculas).` })),
  ];
}

function inspectImage(path) {
  if (statSync(path).size > IMAGE_MAX_MB * MB) throw new Error(`pesa más de ${IMAGE_MAX_MB} MB.`);
  const type = imageType(readFileSync(path));
  if (!type) throw new Error('no es un PNG o JPG válido.');
  return { type };
}

function inspectClip(path) {
  const { size } = statSync(path);
  if (size > CLIP_MAX_MB * MB) throw new Error(`pesa más de ${CLIP_MAX_MB} MB.`);
  const info = probeMp4(readFileSync(path));
  const seconds = Math.round(info.duration * 10) / 10;
  if (seconds < CLIP_MIN_SECONDS || seconds > CLIP_MAX_SECONDS) {
    throw new Error(`dura ${seconds} s; debe durar entre ${CLIP_MIN_SECONDS} y ${CLIP_MAX_SECONDS} s.`);
  }
  if (info.handlers.includes('soun')) throw new Error('tiene audio: expórtalo sin sonido.');
  if (info.handlers.join() !== 'vide') throw new Error('debe tener una sola pista, de vídeo.');
  return { info: { duration: seconds, width: info.width, height: info.height }, heavy: size > CLIP_HEAVY_MB * MB };
}

/** Adds what the inspection finds to each row; unreadable files become errors. */
function inspectFiles(dir, folder, rows, { pattern, inspect }, errors) {
  return rows.flatMap((row) => {
    const path = join(dir, folder, row.file);
    if (!pattern.test(row.file) || !existsSync(path)) return [];
    try {
      return [{ ...row, ...inspect(path) }];
    } catch (error) {
      errors.push({ line: row.line, message: `${folder}/${row.file}: ${error.message}` });
      return [];
    }
  });
}

function checkEvidence(dir, { meta, captures, clips }) {
  const cover = meta.portada;
  const issues = [
    ...checkRows(captures, { pattern: IMAGE_NAME, nameHelp: 'Debe ser PNG o JPG, sin espacios, tildes ni carpetas.' }),
    ...checkRows(clips, { pattern: CLIP_NAME, nameHelp: 'Debe ser MP4, sin espacios, tildes ni carpetas.' }),
    ...captures.filter(({ alt }) => !alt).map(({ line }) => ({ line, message: 'Falta el texto alternativo.' })),
    ...clips.filter(({ duration }) => !DURATION.test(duration))
      .map(({ line }) => ({ line, message: 'La duración debe tener el formato «10 s» o «5-8 s».' })),
    ...checkFolder(dir, 'capturas', captures, IMAGE_NAME),
    ...checkFolder(dir, 'clips', clips, CLIP_NAME),
  ];
  if (cover?.value && !captures.some(({ file }) => cover.value === `capturas/${file}`)) {
    issues.push({ line: cover.line, message: 'La portada debe ser una de las capturas de la tabla (capturas/archivo.png).' });
  }
  return issues;
}

// ---------- entry point ----------

/** Scans the raw lines and also the joined text, where data split over two lines shows up. */
function scanFicha(text, sections, privateTerms) {
  const raw = scanText(text, privateTerms);
  const addJoined = (kind) => Object.values(sections).flatMap((section) => {
    const known = raw[kind].filter(({ line }) => line >= section.line && line <= section.lastLine).map(({ message }) => message);
    const messages = scanText(section.text, privateTerms)[kind].map(({ message }) => message);
    return [...new Set(messages)].filter((message) => !known.includes(message))
      .map((message) => ({ line: section.line, message: `${message} Está repartido en varias líneas de «${section.title}».` }));
  });
  return { errors: [...raw.errors, ...addJoined('errors')], warnings: [...raw.warnings, ...addJoined('warnings')] };
}

function collectWarnings({ captures, clips, template, privateTerms, scan }) {
  const exampleAlts = template.captures.map(({ alt }) => alt).filter(Boolean);
  return [
    ...(privateTerms ? [] : [{ message: 'No existe evidencias/.privado.txt: no se buscan nombres de tu lista.' }]),
    ...scan.warnings,
    ...captures.filter(({ alt }) => exampleAlts.includes(alt))
      .map(({ line }) => ({ line, message: 'El texto alternativo es el de la plantilla: comprueba que describe tu captura.' })),
    ...clips.filter(({ heavy }) => heavy)
      .map(({ line, file }) => ({ line, message: `clips/${file} pesa más de ${CLIP_HEAVY_MB} MB.` })),
  ];
}

/** @returns {{ errors: object[], warnings: object[], practice: object|null }} */
export function validatePractice({ root = ROOT, slug }) {
  const dir = practiceDir(root, slug);
  const path = join(dir, 'ficha.md');
  if (!existsSync(path)) {
    return { errors: [{ message: `No existe evidencias/${slug}/ficha.md.` }], warnings: [], practice: null };
  }
  const source = readFileSync(path);
  const text = source.toString('utf8');
  const privateTerms = readPrivateTerms(root);
  const { ficha, errors: formatErrors } = parseFicha(text);
  const scan = scanFicha(text, ficha?.sections ?? {}, privateTerms ?? []);
  if (!ficha) return { errors: [...formatErrors, ...scan.errors], warnings: scan.warnings, practice: null };

  const { ficha: template } = parseFicha(readFileSync(join(root, 'plantillas', 'ficha.md'), 'utf8'));
  const fileErrors = [];
  const captures = inspectFiles(dir, 'capturas', ficha.captures, { pattern: IMAGE_NAME, inspect: inspectImage }, fileErrors);
  const clips = inspectFiles(dir, 'clips', ficha.clips, { pattern: CLIP_NAME, inspect: inspectClip }, fileErrors);
  const errors = [
    ...formatErrors,
    ...checkMeta(ficha.meta, slug, readSiteData(root)),
    ...checkSections(ficha.sections, template),
    ...checkEvidence(dir, ficha),
    ...fileErrors,
    ...scan.errors,
  ].sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity) || 0);
  const warnings = collectWarnings({ captures, clips, template, privateTerms, scan });
  return { errors, warnings, practice: errors.length ? null : { ...ficha, slug, source, captures, clips } };
}

if (import.meta.main) {
  await runCli(([arg]) => {
    const slug = slugFromArg(arg, 'node herramientas/practicas/validar.mjs evidencias/<slug>');
    const { errors, warnings } = validatePractice({ slug });
    if (warnings.length) console.log(formatIssues('Avisos', warnings));
    if (errors.length) throw new Error(formatIssues('Errores', errors));
    console.log('La práctica es válida.');
  });
}

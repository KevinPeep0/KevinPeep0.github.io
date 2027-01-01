// Reads ficha.md. Accepts only the format of plantillas/ficha.md: anything else
// is an error with its line number, never a guess.

const TEXT_KEYS = ['slug', 'titulo', 'fecha', 'proyecto_padre', 'estado', 'idioma', 'portada'];
const LIST_KEYS = ['areas', 'etiquetas'];
const META_KEYS = [...TEXT_KEYS, ...LIST_KEYS];

/** Heading in the ficha → key in the parsed result. */
export const SECTIONS = Object.freeze({
  Resumen: 'summary',
  Reto: 'challenge',
  'Cómo lo resolví': 'solution',
  'Problemas y cómo los resolví': 'problems',
  Resultado: 'result',
  'Qué aprendí': 'learning',
  'Relación con la industria': 'industry',
});
const EVIDENCE = 'Evidencias';
const EVIDENCE_BLOCKS = ['Capturas', 'Clips', 'Enlaces'];
const CAPTURE_COLUMNS = ['Archivo', 'Qué muestra', 'Texto alternativo (alt)'];
const CLIP_COLUMNS = ['Archivo', 'Qué debe verse', 'Duración'];
// Instructions that come with the template and may stay: they are never published.
const TEMPLATE_HINTS = ['El texto alternativo es obligatorio.', 'Consejo de grabación:'];
const GITHUB_HOSTS = ['github.com', 'gist.github.com'];

const UNSUPPORTED = [
  [/^#{2,}\s/, 'Un subtítulo'],
  [/^\s*\|/, 'Una tabla'],
  [/^\s*>/, 'Una cita'],
  [/^\s*[*+]\s/, 'Una lista con * o + (usa -)'],
  [/`/, 'El formato de código (`)'],
  [/\*\*/, 'La negrita (**)'],
  [/\[[^\]]*\]\(/, 'Un enlace o imagen en el texto'],
];

const headingName = (text) => text.replace(/\s*\(.*$/, '').trim();

// ---------- front matter ----------

function parseQuoted(raw) {
  const match = raw.match(/^(["'])(.*?)\1\s*(?:#.*)?$/);
  if (!match) throw new Error('Las comillas no están bien cerradas.');
  return match[2].trim();
}

function parseList(raw) {
  const match = raw.match(/^\[(.*)\]$/);
  const items = match ? match[1].split(',').map((item) => item.trim()) : [''];
  if (items.includes('')) throw new Error('Se esperaba una lista con el formato [uno, dos].');
  return items;
}

function parseValue(key, raw) {
  if (/^["']/.test(raw) && !LIST_KEYS.includes(key)) return parseQuoted(raw);
  const value = raw.replace(/(^|\s)#.*$/, '').trim();
  if (!value) throw new Error(`El campo «${key}» está vacío.`);
  return LIST_KEYS.includes(key) ? parseList(value) : value;
}

function parseMetaLine(text, meta) {
  const match = text.match(/^([A-Za-z_]+):(?:\s+(.*))?$/);
  if (!match) throw new Error('Se esperaba «clave: valor».');
  const [, key, raw = ''] = match;
  if (!META_KEYS.includes(key)) throw new Error(`Campo desconocido: «${key}».`);
  if (Object.hasOwn(meta, key)) throw new Error(`Campo repetido: «${key}».`);
  return [key, parseValue(key, raw.trim())];
}

function parseFrontMatter(lines, errors) {
  if (lines[0]?.trim() !== '---') {
    errors.push({ line: 1, message: 'La ficha debe empezar con «---».' });
    return null;
  }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end === -1) {
    errors.push({ line: lines.length, message: 'Falta cerrar los datos iniciales con «---».' });
    return null;
  }
  const meta = {};
  lines.slice(1, end).forEach((text, index) => {
    if (!text.trim() || text.trim().startsWith('#')) return;
    const line = index + 2;
    try {
      const [key, value] = parseMetaLine(text, meta);
      meta[key] = { value, line };
    } catch (error) {
      errors.push({ line, message: error.message });
      // Keep the key so that a bad value is not also reported as missing.
      const key = text.split(':')[0];
      if (META_KEYS.includes(key) && !Object.hasOwn(meta, key)) meta[key] = { value: null, line };
    }
  });
  for (const key of META_KEYS.filter((name) => !Object.hasOwn(meta, name))) {
    errors.push({ line: end + 1, message: `Falta el campo «${key}».` });
  }
  return { meta, end };
}

// ---------- sections ----------

/** Splits lines under headings. Text before the first heading is an error. */
function splitByHeading(lines, pattern, { known, label, gender, where }, errors) {
  const parts = {};
  let current = null;
  for (const entry of lines) {
    const match = entry.text.match(pattern);
    if (!match) {
      if (current) current.lines.push(entry);
      else if (entry.text.trim()) errors.push({ line: entry.line, message: `Hay texto antes de ${where}.` });
      continue;
    }
    const name = headingName(match[1]);
    current = { line: entry.line, lines: [] };
    if (!known.includes(name)) {
      errors.push({ line: entry.line, message: `${label} desconocid${gender}: «${name}».` });
    } else if (Object.hasOwn(parts, name)) {
      errors.push({ line: entry.line, message: `${label} repetid${gender}: «${name}».` });
    } else {
      parts[name] = current;
    }
  }
  return parts;
}

/** Paragraphs and flat lists. Each text keeps the line where it starts. */
function parseBlocks(lines, errors) {
  const blocks = [];
  let open = false;
  for (const { line, text } of lines) {
    if (!text.trim()) {
      open = false;
      continue;
    }
    const unsupported = UNSUPPORTED.find(([pattern]) => pattern.test(text));
    if (unsupported) {
      errors.push({ line, message: `${unsupported[1]} no se admite en esta sección.` });
      continue;
    }
    if (/^\s+(?:-|\d+\.)\s/.test(text)) {
      errors.push({ line, message: 'Lista anidada: solo se admite un nivel.' });
      continue;
    }
    const last = blocks.at(-1);
    const item = text.match(/^(-|\d+\.)\s+(.+)$/);
    const type = item ? (item[1] === '-' ? 'ul' : 'ol') : 'p';
    const entry = { line, text: (item ? item[2] : text).trim() };
    const continues = open && (last.type === 'p' ? type === 'p' : type === 'p' && /^\s/.test(text));
    if (continues) last.entries.at(-1).text += ` ${entry.text}`;
    else if (item && last?.type === type) last.entries.push(entry);
    else blocks.push({ type, entries: [entry] });
    open = true;
  }
  return blocks;
}

function toSection({ line, lines }, blocks) {
  return {
    line,
    lastLine: lines.at(-1)?.line ?? line,
    blocks: blocks.map(({ type, entries }) => (
      type === 'p' ? { type, text: entries[0].text } : { type, items: entries.map((entry) => entry.text) }
    )),
    text: blocks.map(({ entries }) => entries.map((entry) => entry.text).join('\n')).join('\n\n'),
  };
}

function parseProblem({ line, text }, errors) {
  const parts = text.split('→').map((part) => part.trim());
  if (parts.length !== 4 || parts.includes('')) {
    errors.push({ line, message: 'Cada problema necesita cuatro partes separadas por «→»: síntoma → causa → solución → comprobación.' });
  }
  const [symptom, cause, fix, check] = parts;
  return { symptom, cause, fix, check };
}

function parseProblems(blocks, errors) {
  return blocks.flatMap(({ type, entries }) => {
    if (type !== 'p') return entries.map((entry) => parseProblem(entry, errors));
    errors.push({ line: entries[0].line, message: 'Los problemas van en una lista numerada.' });
    return [];
  });
}

// ---------- evidence ----------

function splitRow(text) {
  return text.trim().slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.replaceAll('\\|', '|').trim());
}

function parseTable({ line: headingLine, lines }, columns, errors) {
  const rows = [];
  for (const { line, text } of lines) {
    if (!text.trim() || TEMPLATE_HINTS.some((hint) => text.startsWith(hint))) continue;
    if (/^\s*\|.*\|\s*$/.test(text)) rows.push({ line, text, cells: splitRow(text) });
    else errors.push({ line, message: 'Hay texto fuera de la tabla.' });
  }
  if (!rows.length) return [];
  const [header, separator, ...body] = rows;
  if (header.cells.join('|') !== columns.join('|')) {
    errors.push({ line: header.line, message: `La cabecera de la tabla debe ser: ${columns.join(' | ')}.` });
  }
  if (!separator || !/^[\s|:-]+$/.test(separator.text)) {
    errors.push({ line: separator?.line ?? headingLine, message: 'Falta la línea |---|---|---| bajo la cabecera de la tabla.' });
  }
  return body.filter(({ line, cells }) => {
    if (cells.length === columns.length) return true;
    errors.push({ line, message: `La fila debe tener ${columns.length} columnas.` });
    return false;
  });
}

function parseUrl(raw) {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (url?.protocol !== 'https:' || url.username || url.password) {
    throw new Error('El enlace debe ser una dirección https:// sin usuario ni contraseña.');
  }
  return url;
}

function parseLink(text, links) {
  const match = text.match(/^- ([^:]+):\s*(.*)$/);
  const name = match && headingName(match[1]);
  if (name !== 'Código o exportación en GitHub' && name !== 'Documentación externa') {
    throw new Error('Enlace desconocido: usa las dos líneas de la plantilla.');
  }
  if (!match[2]) return links;
  const url = parseUrl(match[2].trim());
  if (name === 'Documentación externa') return { ...links, docs: [...links.docs, url.href] };
  if (!GITHUB_HOSTS.includes(url.hostname)) throw new Error('El enlace al código debe ser de github.com.');
  if (links.code) throw new Error('Solo se admite un enlace al código.');
  return { ...links, code: url.href };
}

function parseLinks(block, errors) {
  let links = { code: null, docs: [] };
  for (const { line, text } of block?.lines ?? []) {
    if (!text.trim()) continue;
    try {
      links = parseLink(text, links);
    } catch (error) {
      errors.push({ line, message: error.message });
    }
  }
  return links;
}

function parseEvidence(section, errors) {
  const rules = { known: EVIDENCE_BLOCKS, label: 'Bloque', gender: 'o', where: 'los bloques de Evidencias' };
  const blocks = splitByHeading(section.lines, /^##\s+(.+)$/, rules, errors);
  const captures = blocks.Capturas ? parseTable(blocks.Capturas, CAPTURE_COLUMNS, errors) : [];
  const clips = blocks.Clips ? parseTable(blocks.Clips, CLIP_COLUMNS, errors) : [];
  return {
    captures: captures.map(({ line, cells: [file, caption, alt] }) => ({ line, file, caption, alt })),
    clips: clips.map(({ line, cells: [file, caption, duration] }) => ({ line, file, caption, duration })),
    links: parseLinks(blocks.Enlaces, errors),
  };
}

// ---------- entry point ----------

/** @returns {{ ficha: object|null, errors: {line: number, message: string}[] }} */
export function parseFicha(source) {
  const errors = [];
  const lines = source.replace(/^﻿/, '').split(/\r?\n/);
  const front = parseFrontMatter(lines, errors);
  if (!front) return { ficha: null, errors };

  const body = lines.map((text, index) => ({ line: index + 1, text })).slice(front.end + 1);
  const known = [...Object.keys(SECTIONS), EVIDENCE];
  const rules = { known, label: 'Sección', gender: 'a', where: 'la primera sección' };
  const parts = splitByHeading(body, /^#\s+(.+)$/, rules, errors);
  for (const name of known.filter((title) => !Object.hasOwn(parts, title))) {
    errors.push({ line: lines.length, message: `Falta la sección «${name}».` });
  }

  const sections = {};
  let problems = [];
  for (const [name, key] of Object.entries(SECTIONS)) {
    if (!parts[name]) continue;
    const blocks = parseBlocks(parts[name].lines, errors);
    sections[key] = { title: name, ...toSection(parts[name], blocks) };
    if (key === 'problems') problems = parseProblems(blocks, errors);
    const list = key === 'summary' && blocks.find(({ type }) => type !== 'p');
    if (list) errors.push({ line: list.entries[0].line, message: 'El Resumen no admite listas, solo frases.' });
  }
  const evidence = parseEvidence(parts[EVIDENCE] ?? { lines: [] }, errors);
  return { ficha: { meta: front.meta, sections, problems, ...evidence }, errors };
}

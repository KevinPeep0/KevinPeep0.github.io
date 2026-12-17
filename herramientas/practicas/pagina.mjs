// Builds the static page of a practice from plantillas/practica.html.
import { escapeHtml } from './comun.mjs';
import { pagePath } from './paquete.mjs';
import { SITE_URL } from './sitio.mjs';

const DESCRIPTION_MAX = 160;
const LEAD_MAX = 45;
const STATUS = { done: 'Terminada', wip: 'En desarrollo' };
// Practice dates have no time: UTC keeps the day from shifting.
const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function shorten(text) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= DESCRIPTION_MAX) return flat;
  const cut = flat.slice(0, DESCRIPTION_MAX);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s.,;:]+$/, '')}…`;
}

// ---------- text ----------

/** A short opening sentence works as the title of its point. */
function renderItem(text) {
  const [, lead, rest] = text.match(/^([^.]+\.)\s+(\S.*)$/s) ?? [];
  if (!lead || lead.length > LEAD_MAX) return `<li>${escapeHtml(text)}</li>`;
  return `<li><strong>${escapeHtml(lead)}</strong> ${escapeHtml(rest)}</li>`;
}

const renderBlocks = (blocks) => blocks.map(({ type, text, items }) => (
  type === 'p' ? `<p>${escapeHtml(text)}</p>` : `<${type}>${items.map(renderItem).join('')}</${type}>`
)).join('\n');

const renderParagraphs = (text) => text.split('\n\n').map((part) => `<p>${escapeHtml(part)}</p>`).join('');

function renderProblem({ symptom, cause, fix, check }) {
  const part = (kind, name, text) => `<div class="problem__${kind}"><dt class="mono">${name}</dt><dd>${escapeHtml(text)}</dd></div>`;
  return `<dl class="panel problem">
${part('symptom', 'Síntoma', symptom)}
${part('cause', 'Causa', cause)}
${part('fix', 'Solución', fix)}
${part('check', 'Comprobación', check)}
</dl>`;
}

// ---------- media ----------

const image = ({ src, w, h, alt }, media, extra) => (
  `<img src="${escapeHtml(media + src)}" width="${Number(w)}" height="${Number(h)}" alt="${escapeHtml(alt)}" ${extra}>`
);

const renderCover = (cover, { media }) => `${image(cover, media, 'fetchpriority="high"')}
      <figcaption>${escapeHtml(cover.caption)}</figcaption>`;

/** The link opens the full image: captures contain small text. */
const renderCapture = (capture, { media }) => `<figure class="practice-figure">
<a class="practice-media" href="${escapeHtml(media + capture.src)}">${image(capture, media, 'loading="lazy"')}</a>
<figcaption>${escapeHtml(capture.caption)}</figcaption>
</figure>`;

const renderClip = ({ src, w, h, caption, duration }, { media }) => `<figure class="practice-figure">
<div class="practice-media"><video src="${escapeHtml(media + src)}" width="${Number(w)}" height="${Number(h)}" controls muted playsinline preload="metadata" aria-label="${escapeHtml(caption)}"></video></div>
<figcaption>${escapeHtml(caption)}<span class="practice-figure__time">${Number(duration)} s</span></figcaption>
</figure>`;

// ---------- page ----------

function listSections({ sections, captures, clips }, base) {
  const text = (blocks, variant = '') => `<div class="practice-text${variant}">\n${renderBlocks(blocks)}\n</div>`;
  const grid = (variant, figures) => `<div class="practice-grid${variant}">\n${figures.join('\n')}\n</div>`;
  return [
    { id: 'reto', title: 'Reto', content: text(sections.challenge, ' practice-text--lead') },
    { id: 'solucion', title: 'Cómo lo resolví', content: text(sections.solution) },
    { id: 'problemas', title: 'Problemas y cómo los resolví', short: 'Problemas', content: sections.problems.map(renderProblem).join('\n') },
    { id: 'resultado', title: 'Resultado', content: text(sections.result, ' practice-text--checks') },
    captures.length && { id: 'capturas', title: 'Capturas', content: grid(' practice-grid--lead', captures.map((item) => renderCapture(item, base))) },
    clips.length && { id: 'clips', title: 'Clips', content: grid('', clips.map((item) => renderClip(item, base))) },
    { id: 'aprendizaje', title: 'Qué aprendí', content: text(sections.learning) },
    { id: 'industria', title: 'Relación con la industria', short: 'En la industria', content: text(sections.industry) },
  ].filter(Boolean);
}

const renderSection = ({ id, title, content }) => `<section class="practice-section" id="${id}" aria-labelledby="${id}-titulo">
<h2 id="${id}-titulo">${title}</h2>
${content}
</section>`;

function renderFacts({ status, date, areas, captures, clips }, site) {
  // The cover is also a capture.
  const evidence = [plural(captures.length + 1, 'captura'), clips.length && plural(clips.length, 'clip')].filter(Boolean).join(' · ');
  const fact = (name, value, attributes = '') => `<div><dt class="mono">${name}</dt><dd${attributes}>${escapeHtml(value)}</dd></div>`;
  return [
    fact('Estado', STATUS[status], ` class="card__status--${escapeHtml(status)}"`),
    fact('Fecha', DATE_FORMAT.format(new Date(date))),
    fact(areas.length === 1 ? 'Área' : 'Áreas', areas.map((area) => site.areas[area] ?? area).join(' + ')),
    fact('Evidencias', evidence),
  ].join('');
}

const projectHref = (project, base) => `${base.site}proyectos.html${project ? `#${encodeURIComponent(project)}` : ''}`;

function renderBreadcrumb(project, site, base) {
  const all = `<a href="${base.site}proyectos.html">Proyectos</a>`;
  if (!project) return `<p class="practice-crumbs mono">${all}</p>`;
  const parent = `<a href="${projectHref(project, base)}">${escapeHtml(site.projects[project] ?? project)}</a>`;
  return `<p class="practice-crumbs mono"><span class="practice-crumbs__root">${all} / </span>${parent}</p>`;
}

function renderLinks({ code, docs }) {
  const link = (className, url, text) => `<a class="${className}" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`;
  return [
    code && link('btn', code, 'Código en GitHub'),
    ...docs.map((url) => link('link-arrow', url, `Documentación externa: ${new URL(url).hostname}`)),
  ].filter(Boolean).join('\n');
}

/** One pass only, so braces inside the content are left alone. */
function fillTemplate(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`La plantilla usa un campo desconocido: «${name}».`);
    return values[name];
  });
}

/**
 * @param {{ template: string, data: object, site: object, base: { site: string, media: string } }} options
 *   base: path from the page to the site files and to its media
 */
export function renderPage({ template, data, site, base }) {
  const sections = listSections(data, base);
  return fillTemplate(template, {
    site: base.site,
    lang: escapeHtml(data.lang),
    title: escapeHtml(data.title),
    description: escapeHtml(shorten(data.summary)),
    date: escapeHtml(data.date),
    pageUrl: `${SITE_URL}${pagePath(data.slug)}/`,
    shareUrl: escapeHtml(SITE_URL + data.share.src),
    shareWidth: Number(data.share.w),
    shareHeight: Number(data.share.h),
    coverAlt: escapeHtml(data.cover.alt),
    breadcrumb: renderBreadcrumb(data.project, site, base),
    summary: renderParagraphs(data.summary),
    facts: renderFacts(data, site),
    tags: data.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join(''),
    cover: renderCover(data.cover, base),
    index: sections.map(({ id, title, short }) => `<li><a href="#${id}">${short ?? title}</a></li>`).join(''),
    sections: sections.map(renderSection).join('\n'),
    moreHref: projectHref(data.project, base),
    links: renderLinks(data.links),
  });
}

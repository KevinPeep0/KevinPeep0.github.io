// Local review page: complete text, media and file list. Plain on purpose;
// the final design is in pagina.html, next to it.
import { MB, escapeHtml as escape, formatIssue } from './comun.mjs';
import { LOCAL_PAGE_FILE, REPO_PREFIX } from './paquete.mjs';

export function formatSize(bytes) {
  return bytes < MB ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / MB).toFixed(1)} MB`;
}

const list = (tag, items) => `<${tag}>${items.map((item) => `<li>${escape(item)}</li>`).join('')}</${tag}>`;
const section = (title, content) => `<section><h2>${escape(title)}</h2>${content}</section>`;
const renderBlock = ({ type, text, items }) => (type === 'p' ? `<p>${escape(text)}</p>` : list(type, items));

function renderProblem({ symptom, cause, fix, check }) {
  const rows = [['Síntoma', symptom], ['Causa', cause], ['Solución', fix], ['Comprobación', check]];
  return `<dl>${rows.map(([name, text]) => `<dt>${name}</dt><dd>${escape(text)}</dd>`).join('')}</dl>`;
}

const renderImage = ({ src, w, h, alt, caption }) => `<figure><img src="${escape(REPO_PREFIX + src)}" width="${w}" height="${h}" alt="${escape(alt)}">
<figcaption>${escape(caption)}<br><small>Texto alternativo: ${escape(alt)}</small></figcaption></figure>`;

const renderClip = ({ src, caption, duration }) => `<figure><video src="${escape(REPO_PREFIX + src)}" controls muted></video>
<figcaption>${escape(caption)} (${duration} s)</figcaption></figure>`;

function renderFacts(data) {
  const facts = [
    ['Slug', data.slug], ['Fecha', data.date], ['Estado', data.status], ['Proyecto', data.project ?? 'ninguno'],
    ['Áreas', data.areas.join(', ')], ['Etiquetas', data.tags.join(', ')],
    ['Código', data.links.code ?? 'sin enlace'], ['Documentación', data.links.docs.join(', ') || 'sin enlaces'],
  ];
  return `<dl>${facts.map(([name, value]) => `<dt>${name}</dt><dd>${escape(value)}</dd>`).join('')}</dl>`;
}

export function renderPreview({ data, sections, files, warnings }) {
  const texts = sections.map(({ key, title }) => section(title, key === 'problems'
    ? data.sections.problems.map(renderProblem).join('')
    : data.sections[key].map(renderBlock).join('')));
  const summary = data.summary.split('\n\n').map((text) => `<p>${escape(text)}</p>`).join('');
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vista previa: ${escape(data.title)}</title>
<style>
body { max-width: 60rem; margin: 2rem auto; padding: 0 1rem; font: 1rem/1.6 system-ui, sans-serif; }
img, video { max-width: 100%; height: auto; }
figure { margin: 1rem 0; }
dt { font-weight: 600; }
.warnings { border: 2px solid #b45309; padding: 0 1rem; }
</style>
</head>
<body>
<h1>${escape(data.title)}</h1>
<p><a href="${LOCAL_PAGE_FILE}">Ver la página con su diseño final</a></p>
${warnings.length ? `<div class="warnings">${section('Avisos', list('ul', warnings.map(formatIssue)))}</div>` : ''}
${renderFacts(data)}
${section('Resumen', summary)}
${section('Portada', renderImage(data.cover))}
${texts.join('\n')}
${section('Capturas', data.captures.map(renderImage).join('') || '<p>Solo la portada.</p>')}
${section('Clips', data.clips.map(renderClip).join('') || '<p>Sin clips.</p>')}
${section('Imagen al compartir el enlace', `<img src="${escape(REPO_PREFIX + data.share.src)}" width="${data.share.w}" height="${data.share.h}" alt="">`)}
${section('Archivos que se publicarán', list('ul', files.map(({ path, size }) => `${path} (${formatSize(size)})`)))}
</body>
</html>
`;
}

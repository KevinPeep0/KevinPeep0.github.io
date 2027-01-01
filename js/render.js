// Renders projects, logbook posts and certifications from window.SiteData.
// Every string goes through textContent and every URL through safeUrl(),
// so content coming from the database can never inject HTML or scripts.

(function () {
  const STATUS = { wip: 'En desarrollo', done: 'Completado' };
  const DATE_FMT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); // Post dates have no time.
  const EMBED_HOSTS = ['www.youtube-nocookie.com', 'www.youtube.com', 'youtube.com', 'youtu.be', 'player.vimeo.com', 'vimeo.com'];

  /** Create an element with props and children (strings become text nodes). */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, String(value));
    });
    children.flat().forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  /** Relative paths and https URLs only. Browsers drop tabs and line breaks inside
   *  URLs, so control characters could turn a path into another site. */
  function safeUrl(url) {
    if (typeof url !== 'string' || !url) return null;
    if (/^(?:Recursos\/|practicas\/|\.\/|\/(?![\/\\]))[^:\x00-\x1f]*$/.test(url)) return url;
    try {
      const u = new URL(url);
      return u.protocol === 'https:' ? u.href : null;
    } catch {
      return null;
    }
  }

  /** Turn a YouTube or Vimeo link into its privacy-friendly embed URL. */
  function embedUrl(url) {
    let u;
    try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'https:' || !EMBED_HOSTS.includes(u.hostname)) return null;
    const yt = u.hostname === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || (u.pathname.match(/\/(?:embed|shorts)\/([\w-]{6,})/) || [])[1];
    if (u.hostname.includes('youtu') && yt && /^[\w-]{6,20}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}`;
    const vm = (u.pathname.match(/\/(?:video\/)?(\d{6,12})/) || [])[1];
    if (u.hostname.includes('vimeo') && vm) return `https://player.vimeo.com/video/${vm}`;
    return null;
  }

  function formatDate(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? null : DATE_FMT.format(d);
  }

  /** One media item (image, uploaded video or YouTube/Vimeo embed). */
  function mediaNode(m, { eager = false, controls = true } = {}) {
    if (!m) return null;
    if (m.type === 'embed') {
      const src = embedUrl(m.src);
      return src ? el('iframe', { src, title: m.alt || 'Vídeo', loading: 'lazy', allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' }) : null;
    }
    const src = safeUrl(m.src);
    if (!src) return null;
    if (m.type === 'video') {
      return el('video', { src, poster: safeUrl(m.poster), controls: controls ? '' : null, muted: controls ? null : '', preload: 'metadata', playsinline: '', 'aria-label': m.alt || 'Vídeo' });
    }
    return el('img', { src, width: m.w, height: m.h, alt: m.alt || '', loading: eager ? null : 'lazy' });
  }

  function mediaBox(m, opts) {
    const node = mediaNode(m, opts);
    return node ? el('div', { class: 'card__media' }, node) : null;
  }

  function tags(list) {
    return el('ul', { class: 'tags' }, (list || []).map((t) => el('li', { text: t })));
  }

  function areaLabel(areas) {
    return (areas || []).map((a) => window.SiteData.areas[a] || a).join(' + ');
  }

  function postsFor(slug) {
    return window.SiteData.posts.filter((p) => p.project === slug);
  }

  function lastUpdate(slug) {
    const dated = postsFor(slug).map((p) => p.date).filter(Boolean).sort().reverse();
    return formatDate(dated[0]);
  }

  /** A project card. variant: 'lead' | 'side' | '' */
  function projectCard(p, variant = '') {
    const updated = lastUpdate(p.slug);
    return el('article', { class: `card ${variant ? 'card--' + variant : ''}`.trim(), id: variant ? null : p.slug, 'data-reveal': '' },
      p.image ? mediaBox({ type: 'image', ...p.image }, { eager: variant === 'lead' }) : null,
      el('div', { class: 'card__body' },
        el('p', { class: 'card__meta mono' },
          el('span', { text: [p.code, areaLabel(p.areas)].filter(Boolean).join(' · ') }),
          el('span', { class: `card__status--${p.status}`, text: STATUS[p.status] || '' })),
        el('h3', { text: p.title }),
        variant === 'side' ? null : el('p', { class: 'card__desc', text: p.summary }),
        tags(p.tags),
        el('p', { class: 'card__foot' },
          el('span', { text: updated ? `Última actualización: ${updated}` : (p.year ? String(p.year) : '') }),
          el('a', { class: 'link-arrow', href: `proyectos.html#${encodeURIComponent(p.slug)}`, text: 'Ver bitácora' }))));
  }

  function matches(p, filter) {
    return filter === 'all' || (p.areas || []).includes(filter);
  }

  function emptyNote(text) {
    return el('p', { class: 'empty', text });
  }

  /** Home: lead card, two side cards, the rest in pairs. */
  function renderBento(container, filter = 'all') {
    const list = window.SiteData.projects.filter((p) => matches(p, filter));
    container.replaceChildren(...list.map((p, i) => {
      if (list.length >= 3 && i === 0) return projectCard(p, 'lead');
      if (list.length >= 3 && i <= 2) return projectCard(p, 'side');
      return projectCard(p);
    }));
    if (!list.length) container.append(emptyNote('Todavía no hay proyectos en esta área.'));
    return list.length;
  }

  /** A post card: first media large, the rest as thumbnails; all open the viewer.
   *  With its own page (post.url) the card links there instead of showing thumbnails. */
  function postCard(post, projectTitle) {
    const media = (post.media || []).filter((m) => mediaNode(m));
    const first = media[0];
    const date = formatDate(post.date);
    const url = safeUrl(post.url);
    const kind = first ? ({ image: 'Foto', video: 'Vídeo', embed: 'Vídeo' }[first.type] || '') : 'Nota';
    const openAt = (i) => () => Viewer.open(media, i, post.title);

    let lead = null;
    if (first && first.type === 'image') {
      lead = el('button', { type: 'button', class: 'card__media media-btn', 'aria-label': `Ver ${media.length > 1 ? 'galería' : 'imagen'}: ${post.title}` }, mediaNode(first));
      lead.addEventListener('click', openAt(0));
    } else if (first) {
      lead = mediaBox(first);
    }

    const thumbs = media.length > 1 && !url ? el('div', { class: 'thumbs' }, media.slice(1, 5).map((m, i) => {
      const b = el('button', { type: 'button', class: 'thumb', 'aria-label': `Abrir elemento ${i + 2} de ${media.length}` },
        m.type === 'image' ? mediaNode(m) : el('span', { class: 'thumb__play mono', text: 'Vídeo' }),
        i === 3 && media.length > 5 ? el('span', { class: 'thumb__more mono', text: `+${media.length - 5}` }) : null);
      b.addEventListener('click', openAt(i + 1));
      return b;
    })) : null;

    const time = date ? el('time', { class: 'mono', datetime: post.date, text: date }) : null;

    return el('article', { class: 'card post', 'data-reveal': '' },
      lead,
      el('div', { class: 'card__body' },
        el('p', { class: 'card__meta mono' },
          el('span', { class: 'post__project', text: projectTitle || '' }),
          el('span', { text: media.length > 1 ? `${kind} · ${media.length}` : kind })),
        el('h3', { text: post.title }),
        post.body ? el('p', { class: url ? 'card__desc card__desc--short' : 'card__desc', text: post.body }) : null,
        thumbs,
        url ? el('div', { class: 'card__foot' }, time, el('a', { class: 'link-arrow', href: url, text: 'Leer la práctica' })) : time));
  }

  function projectTitles() {
    return Object.fromEntries(window.SiteData.projects.map((p) => [p.slug, p.title]));
  }

  function renderPosts(container, limit = 3) {
    const titles = projectTitles();
    const posts = window.SiteData.posts.slice(0, limit);
    if (!posts.length) {
      container.replaceChildren(emptyNote('Pronto publicaré los primeros avances.'));
      return 0;
    }
    container.replaceChildren(...posts.map((post) => postCard(post, titles[post.project])));
    return posts.length;
  }

  /** Projects page: one row per project with its logbook underneath. */
  function renderProjectList(container, filter = 'all') {
    const list = window.SiteData.projects.filter((p) => matches(p, filter));
    container.replaceChildren(...list.map((p) => {
      const card = projectCard(p);
      card.classList.add('project-row');
      if (!p.image) card.classList.add('project-row--text');
      const log = postsFor(p.slug);
      card.append(el('div', { class: 'project-row__log' },
        el('h4', { class: 'mono', text: 'Bitácora' }),
        log.length
          ? el('div', { class: 'posts posts--log' }, log.map((post) => postCard(post, null)))
          : el('p', { class: 'muted', text: 'Aún sin publicaciones.' })));
      return card;
    }));
    if (!list.length) container.append(emptyNote('Todavía no hay proyectos en esta área.'));
    return list.length;
  }

  function renderCerts(container) {
    container.replaceChildren(...window.SiteData.certifications.map((c) => {
      const url = safeUrl(c.url);
      return el('li', { 'data-reveal': '' },
        url ? el('a', { href: url, target: '_blank', rel: 'noopener' }, el('strong', { text: c.name })) : el('strong', { text: c.name }),
        el('span', { class: 'muted', text: c.issuer || '' }),
        el('span', { class: 'mono muted', text: c.kind || '' }),
        el('span', { class: 'year', text: c.year ? String(c.year) : '' }));
    }));
  }

  /** Filter buttons wired to a render function. */
  function initFilters(bar, onChange) {
    if (!bar) return;
    const options = [['all', 'Todos'], ...Object.entries(window.SiteData.areas)];
    bar.replaceChildren(...options.map(([value, label], i) =>
      el('button', { type: 'button', class: 'filter-btn', 'data-filter': value, 'aria-pressed': i === 0 ? 'true' : 'false', text: label })));
    bar.onclick = (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      bar.querySelectorAll('.filter-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      onChange(btn.dataset.filter);
    };
  }

  /** Full-screen viewer for a post's media, built on <dialog>. */
  const Viewer = (() => {
    let dialog; let stage; let caption; let items = []; let index = 0; let title = '';
    function build() {
      dialog = el('dialog', { class: 'viewer', 'aria-label': 'Visor de imágenes y vídeos' });
      stage = el('div', { class: 'viewer__stage' });
      caption = el('p', { class: 'viewer__caption mono' });
      const prev = el('button', { type: 'button', class: 'btn btn--sm', text: 'Anterior' });
      const next = el('button', { type: 'button', class: 'btn btn--sm', text: 'Siguiente' });
      const close = el('button', { type: 'button', class: 'btn btn--sm btn--primary', text: 'Cerrar' });
      prev.addEventListener('click', () => show(index - 1));
      next.addEventListener('click', () => show(index + 1));
      close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') show(index - 1);
        if (e.key === 'ArrowRight') show(index + 1);
      });
      dialog.addEventListener('close', () => stage.replaceChildren());
      dialog.append(stage, el('div', { class: 'viewer__bar' }, caption, el('div', { class: 'viewer__nav' }, prev, next, close)));
      document.body.append(dialog);
    }
    function show(i) {
      index = (i + items.length) % items.length;
      stage.replaceChildren(mediaNode(items[index], { eager: true }));
      caption.textContent = `${title} · ${index + 1} / ${items.length}`;
      dialog.querySelector('.viewer__nav').hidden = false;
      dialog.querySelectorAll('.viewer__nav .btn:not(.btn--primary)').forEach((b) => { b.hidden = items.length < 2; });
    }
    function open(list, i, t) {
      if (!list.length) return;
      if (!dialog) build();
      items = list; title = t || '';
      show(i);
      dialog.showModal();
    }
    return { open };
  })();

  window.Render = Object.freeze({ renderBento, renderProjectList, renderPosts, renderCerts, initFilters, safeUrl, embedUrl });
})();

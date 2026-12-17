// What each admin tab edits: table, fields, validation and row mapping.
// Limits mirror the CHECK constraints in supabase/schema.sql.

(function () {
  const { slugify } = window.AdminUI;
  const SLUG_RE = /^[a-z0-9-]{2,60}$/;
  const DATE_FMT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

  const fmtDate = (d) => (d ? DATE_FMT.format(new Date(d)) : 'Sin fecha');
  const urlsIn = (media) => (media || []).flatMap((m) => [m && m.src, m && m.poster]).filter(Boolean);
  const tooLong = (v, max) => typeof v === 'string' && v.length > max;

  const posts = {
    table: 'posts',
    key: 'id',
    title: 'Bitácora',
    description: 'Publicaciones con fotos y vídeos. Las más recientes salen en la portada.',
    newLabel: 'Nueva publicación',
    emptyText: 'Aún no hay publicaciones. Crea la primera.',
    order: [['date', false], ['created_at', false]],
    fields: [
      { name: 'title', label: 'Título', required: true, max: 160 },
      { name: 'project_id', label: 'Proyecto', type: 'select', options: (ctx) => [['', 'Sin proyecto'], ...ctx.projects.map((p) => [p.id, p.title])] },
      { name: 'date', label: 'Fecha', type: 'date' },
      { name: 'body', label: 'Texto', type: 'textarea', max: 4000, rows: 6 },
      { name: 'media', label: 'Fotos y vídeos', type: 'media', hint: 'La primera es la portada de la publicación. Puedes reordenarlas.' },
      { name: 'published', label: 'Publicado (desmarca para guardar como borrador)', type: 'checkbox', default: true },
    ],
    rowTitle: (r) => r.title,
    rowMeta: (r, ctx) => [fmtDate(r.date), (ctx.projects.find((p) => p.id === r.project_id) || {}).title, `${(r.media || []).length} archivo(s)`].filter(Boolean).join(' · '),
    fromRow: (r) => ({ ...r }),
    toRow: (v) => ({ title: v.title, project_id: v.project_id || null, date: v.date || null, body: v.body || '', media: v.media || [], published: v.published }),
    validate: (v) => {
      if (!v.title) return 'El título es obligatorio.';
      if (tooLong(v.title, 160)) return 'El título es demasiado largo (máx. 160).';
      if (!v.body && !(v.media || []).length) return 'Añade texto o al menos una foto o vídeo.';
      return null;
    },
    mediaUrls: (r) => urlsIn(r.media),
  };

  const projects = {
    table: 'projects',
    key: 'id',
    title: 'Proyectos',
    description: 'El primero según el orden sale en grande en la portada.',
    newLabel: 'Nuevo proyecto',
    emptyText: 'Aún no hay proyectos.',
    order: [['sort', true], ['created_at', false]],
    fields: [
      { name: 'title', label: 'Título', required: true, max: 120 },
      { name: 'slug', label: 'Identificador para la URL', max: 60, placeholder: 'se genera del título', hint: 'Minúsculas y guiones. Ej.: robot-ur' },
      { name: 'code', label: 'Código', max: 20, placeholder: 'PRJ-06' },
      { name: 'summary', label: 'Resumen', type: 'textarea', max: 1200, rows: 4 },
      { name: 'areas', label: 'Áreas', type: 'areas', hint: 'Marca una o varias.' },
      { name: 'status', label: 'Estado', type: 'select', options: [['done', 'Completado'], ['wip', 'En desarrollo']] },
      { name: 'year', label: 'Año', type: 'number', min: 1990, maxValue: 2100 },
      { name: 'image', label: 'Imagen de portada', type: 'image' },
      { name: 'tags', label: 'Tecnologías (separadas por comas)', type: 'tags' },
      { name: 'sort', label: 'Orden (1 = primero)', type: 'number', min: 0, maxValue: 999 },
      { name: 'published', label: 'Publicado', type: 'checkbox', default: true },
    ],
    rowTitle: (r) => r.title,
    rowMeta: (r, ctx) => [r.code, (r.areas || []).map((a) => (ctx.areas.find((x) => x.slug === a) || {}).name || a).join(' + '), r.status === 'wip' ? 'En desarrollo' : 'Completado'].filter(Boolean).join(' · '),
    fromRow: (r) => ({ ...r }),
    toRow: (v, row) => ({
      title: v.title,
      slug: v.slug || slugify(v.title) || (row && row.slug),
      code: v.code, summary: v.summary || '', areas: v.areas, status: v.status || 'done',
      year: v.year, image: v.image, tags: v.tags, sort: v.sort ?? 0, published: v.published,
    }),
    validate: (v, row, rows) => {
      if (!v.title) return 'El título es obligatorio.';
      const slug = v.slug || slugify(v.title);
      if (!SLUG_RE.test(slug)) return 'El identificador solo admite minúsculas, números y guiones (2 a 60).';
      if (rows.some((r) => r.slug === slug && (!row || r.id !== row.id))) return 'Ya hay un proyecto con ese identificador.';
      if (!v.areas.length) return 'Marca al menos un área.';
      return null;
    },
    mediaUrls: (r) => urlsIn(r.image ? [r.image] : []),
  };

  const certifications = {
    table: 'certifications',
    key: 'id',
    title: 'Certificaciones',
    description: 'Títulos y cursos. Se muestran en el orden indicado.',
    newLabel: 'Nueva certificación',
    emptyText: 'Aún no hay certificaciones.',
    order: [['sort', true]],
    fields: [
      { name: 'name', label: 'Nombre', required: true, max: 160 },
      { name: 'issuer', label: 'Emisor', max: 120, placeholder: 'Udemy, instituto…' },
      { name: 'kind', label: 'Tipo', max: 40, placeholder: 'Título, curso, certificado' },
      { name: 'year', label: 'Año', type: 'number', min: 1990, maxValue: 2100 },
      { name: 'url', label: 'Enlace a la credencial', type: 'url', placeholder: 'https://…' },
      { name: 'sort', label: 'Orden', type: 'number', min: 0, maxValue: 999 },
    ],
    rowTitle: (r) => r.name,
    rowMeta: (r) => [r.issuer, r.kind, r.year].filter(Boolean).join(' · '),
    fromRow: (r) => ({ ...r }),
    toRow: (v) => ({ name: v.name, issuer: v.issuer, kind: v.kind, year: v.year, url: v.url, sort: v.sort ?? 0 }),
    validate: (v) => {
      if (!v.name) return 'El nombre es obligatorio.';
      if (v.url && !/^https:\/\//.test(v.url)) return 'El enlace debe empezar por https://';
      return null;
    },
    mediaUrls: () => [],
  };

  const areas = {
    table: 'areas',
    key: 'slug',
    title: 'Áreas',
    description: 'Categorías para filtrar proyectos (Programación, Automatización, IA…).',
    newLabel: 'Nueva área',
    emptyText: 'Aún no hay áreas.',
    order: [['sort', true]],
    fields: [
      { name: 'name', label: 'Nombre', required: true, max: 60 },
      { name: 'slug', label: 'Identificador', max: 40, placeholder: 'se genera del nombre', hint: 'No lo cambies si ya hay proyectos usándolo.' },
      { name: 'sort', label: 'Orden', type: 'number', min: 0, maxValue: 999 },
    ],
    rowTitle: (r) => r.name,
    rowMeta: (r) => r.slug,
    fromRow: (r) => ({ ...r }),
    toRow: (v) => ({ name: v.name, slug: v.slug || slugify(v.name).slice(0, 40), sort: v.sort ?? 0 }),
    validate: (v, row, rows) => {
      if (!v.name) return 'El nombre es obligatorio.';
      const slug = v.slug || slugify(v.name).slice(0, 40);
      if (!/^[a-z0-9-]{2,40}$/.test(slug)) return 'Identificador no válido.';
      if (rows.some((r) => r.slug === slug && (!row || r.slug !== row.slug))) return 'Ya existe esa área.';
      return null;
    },
    mediaUrls: () => [],
  };

  window.AdminEntities = Object.freeze({ posts, projects, certifications, areas });
})();

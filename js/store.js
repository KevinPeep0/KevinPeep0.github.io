// Loads site content from Supabase into window.SiteData, in the same shape
// js/data.js uses. Falls back to js/data.js when Supabase is not configured
// or the request fails, so the public site never renders empty.

(function () {
  const TIMEOUT_MS = 6000;

  function isConfigured() {
    const c = window.SUPABASE_CONFIG;
    return Boolean(c && c.url && c.anonKey && window.supabase && window.supabase.createClient);
  }

  let client = null;
  function getClient() {
    if (!isConfigured()) return null;
    if (!client) {
      const { url, anonKey } = window.SUPABASE_CONFIG;
      client = window.supabase.createClient(url, anonKey, { auth: { persistSession: false } });
    }
    return client;
  }

  function withTimeout(promise) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error('Supabase timeout')), TIMEOUT_MS)),
    ]);
  }

  function unwrap({ data, error }) {
    if (error) throw new Error(error.message);
    return data || [];
  }

  /** Map database rows to the SiteData shape. */
  function toSiteData(areas, projects, posts, certs) {
    const slugById = Object.fromEntries(projects.map((p) => [p.id, p.slug]));
    return Object.freeze({
      areas: Object.freeze(Object.fromEntries(areas.map((a) => [a.slug, a.name]))),
      projects: Object.freeze(projects.map((p) => ({
        slug: p.slug,
        code: p.code || '',
        title: p.title,
        summary: p.summary || '',
        areas: p.areas || [],
        status: p.status,
        year: p.year,
        image: p.image || null,
        tags: p.tags || [],
      }))),
      posts: Object.freeze(posts.map((post) => ({
        project: slugById[post.project_id] || null,
        title: post.title,
        body: post.body || '',
        date: post.date,
        media: Array.isArray(post.media) ? post.media : [],
      }))),
      certifications: Object.freeze(certs.map((c) => ({
        name: c.name, issuer: c.issuer, kind: c.kind, year: c.year, url: c.url,
      }))),
    });
  }

  async function load() {
    const db = getClient();
    if (!db) return window.SiteData;
    try {
      const [areas, projects, posts, certs] = await withTimeout(Promise.all([
        db.from('areas').select('slug,name').order('sort').then(unwrap),
        db.from('projects').select('*').order('sort').order('created_at', { ascending: false }).then(unwrap),
        db.from('posts').select('*').order('date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).then(unwrap),
        db.from('certifications').select('*').order('sort').then(unwrap),
      ]));
      window.SiteData = toSiteData(areas, projects, posts, certs);
    } catch (err) {
      // Keep the bundled content; the visitor still sees a complete page.
      console.warn('[store] Supabase no disponible, uso datos locales:', err.message);
    }
    return window.SiteData;
  }

  window.Store = Object.freeze({ load, isConfigured });
})();

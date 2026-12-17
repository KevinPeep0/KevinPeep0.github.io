// Supabase access for the admin panel: auth, table CRUD and storage.
// Row level security on the server is what actually protects the data;
// these helpers only call the API.

(function () {
  const BUCKET = 'media';
  const cfg = window.SUPABASE_CONFIG || {};
  const configured = Boolean(cfg.url && cfg.anonKey && window.supabase);
  const db = configured ? window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true } }) : null;

  function check({ data, error }) {
    if (error) throw new Error(error.message);
    return data;
  }

  const auth = {
    async session() {
      const { data } = await db.auth.getSession();
      return data.session;
    },
    async signIn(email, password) {
      return check(await db.auth.signInWithPassword({ email, password }));
    },
    async signOut() {
      await db.auth.signOut();
    },
    async isAdmin(userId) {
      const rows = check(await db.from('admins').select('user_id').eq('user_id', userId));
      return rows.length > 0;
    },
    onChange(fn) {
      db.auth.onAuthStateChange((_event, session) => fn(session));
    },
  };

  const table = {
    async list(name, order) {
      let q = db.from(name).select('*');
      (order || []).forEach(([col, asc]) => { q = q.order(col, { ascending: asc, nullsFirst: false }); });
      return check(await q);
    },
    async insert(name, row) {
      return check(await db.from(name).insert(row).select().single());
    },
    async update(name, key, id, row) {
      return check(await db.from(name).update(row).eq(key, id).select().single());
    },
    async remove(name, key, id) {
      check(await db.from(name).delete().eq(key, id));
    },
  };

  const storage = {
    /** Upload a blob under folder/ and return its public URL. */
    async upload(blob, folder, ext) {
      const rand = Math.random().toString(36).slice(2, 8);
      const path = `${folder}/${Date.now()}-${rand}.${ext}`;
      check(await db.storage.from(BUCKET).upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false }));
      return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    },
    /** Delete files that live in our bucket; other URLs (Recursos/, YouTube) are ignored. */
    async removeUrls(urls) {
      const marker = `/storage/v1/object/public/${BUCKET}/`;
      const paths = urls.filter((u) => typeof u === 'string' && u.includes(marker)).map((u) => decodeURIComponent(u.split(marker)[1]));
      if (paths.length) await db.storage.from(BUCKET).remove(paths);
    },
  };

  window.AdminAPI = Object.freeze({ configured, auth, table, storage });
})();

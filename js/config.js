// Supabase connection. Both values are public by design: the anon key only
// allows what the row level security policies in supabase/schema.sql allow.
// Leave them empty and the site falls back to js/data.js.
window.SUPABASE_CONFIG = Object.freeze({
  url: '',      // e.g. https://abcdefghijklmnop.supabase.co
  anonKey: '',  // Project Settings > API > Project API keys > anon public
});

// Home page: paint the bundled content at once, then repaint if Supabase
// returns newer content.

(function () {
  const projects = document.querySelector('[data-projects]');
  const posts = document.querySelector('[data-posts]');
  const certs = document.querySelector('[data-certs]');
  const filters = document.querySelector('[data-filters]');

  const announce = (target) =>
    document.dispatchEvent(new CustomEvent('content:rendered', { detail: { target } }));

  function paint() {
    window.Render.initFilters(filters, (f) => { window.Render.renderBento(projects, f); announce(projects); });
    window.Render.renderBento(projects);
    window.Render.renderPosts(posts, 3);
    window.Render.renderCerts(certs);
  }

  paint();
  if (window.Store.isConfigured()) {
    window.Store.load().then(() => {
      paint();
      [projects, posts, certs].forEach(announce);
    });
  }
})();

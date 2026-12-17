// Projects page: full list with its logbook, filtered by area.

(function () {
  const list = document.querySelector('[data-project-list]');
  const count = document.getElementById('count');
  const filters = document.querySelector('[data-filters]');
  if (!list || !window.Render) return;

  const render = (filter) => {
    const n = window.Render.renderProjectList(list, filter);
    if (count) count.textContent = String(n);
    document.dispatchEvent(new CustomEvent('content:rendered', { detail: { target: list } }));
  };

  function paint() {
    window.Render.initFilters(filters, render);
    render('all');
    // Deep links such as proyectos.html#robot-ur land on the rendered card.
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }

  paint();
  if (window.Store.isConfigured()) window.Store.load().then(paint);
})();

// Admin panel entry: setup check, login, admin check, tabs.

(function () {
  const { el, toast, errorMessage } = window.AdminUI;
  const API = window.AdminAPI;
  const root = document.getElementById('app');
  const TABS = [
    ['posts', 'Bitácora'],
    ['projects', 'Proyectos'],
    ['certifications', 'Certificaciones'],
    ['areas', 'Áreas'],
  ];

  function screen(...children) {
    root.replaceChildren(el('div', { class: 'container admin-narrow' }, ...children));
  }

  function showSetup() {
    screen(
      el('h1', { text: 'Falta conectar Supabase' }),
      el('p', { class: 'muted', text: 'Rellena la URL y la clave anon en js/config.js y recarga esta página. Los pasos están en supabase/README.md.' }));
  }

  function showLogin() {
    const email = el('input', { id: 'email', type: 'email', autocomplete: 'username', required: true });
    const password = el('input', { id: 'password', type: 'password', autocomplete: 'current-password', required: true });
    const submit = el('button', { type: 'submit', class: 'btn btn--primary', text: 'Entrar' });
    const help = el('p', { class: 'field__hint', 'aria-live': 'polite' });
    const form = el('form', { class: 'panel login' },
      el('p', { class: 'mono', style: 'color: var(--amber)', text: 'Panel de edición' }),
      el('h1', { text: 'Iniciar sesión' }),
      el('div', { class: 'field' }, el('label', { for: 'email', text: 'Email' }), email),
      el('div', { class: 'field' }, el('label', { for: 'password', text: 'Contraseña' }), password),
      submit, help);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!email.value || !password.value) { help.textContent = 'Escribe tu email y tu contraseña.'; return; }
      submit.disabled = true;
      submit.textContent = 'Entrando…';
      try {
        await API.auth.signIn(email.value.trim(), password.value);
      } catch (err) {
        help.textContent = /Invalid login/i.test(err.message) ? 'Email o contraseña incorrectos.' : errorMessage(err);
        submit.disabled = false;
        submit.textContent = 'Entrar';
      }
    });
    screen(form);
    email.focus();
  }

  function showNotAdmin(session) {
    screen(
      el('h1', { text: 'Tu usuario no es administrador' }),
      el('p', { class: 'muted', text: 'Ejecuta esta línea en el SQL Editor de Supabase y recarga:' }),
      el('pre', { class: 'code' }, el('code', { text: `insert into public.admins (user_id) values ('${session.user.id}');` })),
      el('button', { type: 'button', class: 'btn', text: 'Cerrar sesión', onclick: () => API.auth.signOut() }));
  }

  async function loadContext() {
    const [areas, projects] = await Promise.all([
      API.table.list('areas', [['sort', true]]),
      API.table.list('projects', [['sort', true]]),
    ]);
    return { areas, projects };
  }

  function showApp(session) {
    const tabBar = el('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Secciones' });
    const panel = el('section', { class: 'tab-panel', role: 'tabpanel' });
    const select = (key) => {
      tabBar.querySelectorAll('[role="tab"]').forEach((t) => {
        const on = t.dataset.tab === key;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
      });
      panel.setAttribute('aria-label', TABS.find(([k]) => k === key)[1]);
      window.AdminEditor.mount(panel, window.AdminEntities[key], loadContext);
      history.replaceState(null, '', `#${key}`);
    };
    TABS.forEach(([key, label]) => tabBar.append(el('button', { type: 'button', role: 'tab', class: 'tab', 'data-tab': key, text: label, onclick: () => select(key) })));
    tabBar.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const tabs = [...tabBar.children];
      const i = tabs.indexOf(document.activeElement);
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });

    root.replaceChildren(el('div', { class: 'container' },
      el('div', { class: 'admin-top' },
        el('p', { class: 'mono muted', text: session.user.email }),
        el('div', { class: 'admin-top__actions' },
          el('a', { class: 'btn btn--sm', href: '../index.html', target: '_blank', rel: 'noopener', text: 'Ver la web' }),
          el('button', { type: 'button', class: 'btn btn--sm', text: 'Cerrar sesión', onclick: () => API.auth.signOut() }))),
      tabBar, panel));
    const start = location.hash.slice(1);
    select(TABS.some(([k]) => k === start) ? start : 'posts');
  }

  let lastUser = undefined;
  async function route(session) {
    const userId = session ? session.user.id : null;
    if (userId === lastUser) return;
    lastUser = userId;
    if (!session) { showLogin(); return; }
    try {
      if (await API.auth.isAdmin(session.user.id)) showApp(session);
      else showNotAdmin(session);
    } catch (err) {
      toast(errorMessage(err), 'error');
      showLogin();
    }
  }

  async function boot() {
    if (!API.configured) { showSetup(); return; }
    API.auth.onChange(route);
    route(await API.auth.session());
  }

  boot();
})();

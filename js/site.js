// Shared chrome: mobile menu and the header that hides while scrolling down.

document.documentElement.classList.add('js');

(function () {
  const MOBILE_QUERY = window.matchMedia('(max-width: 52rem)');
  const HIDE_AFTER_PX = 160;

  function initMenu() {
    const toggle = document.querySelector('.nav-toggle');
    const navMenu = document.getElementById('mobile-menu');
    const backdrop = document.querySelector('.mobile-menu-backdrop');
    if (!toggle || !navMenu || !backdrop) return;

    const syncHidden = () => {
      const isOpen = navMenu.classList.contains('open');
      if (MOBILE_QUERY.matches && !isOpen) navMenu.setAttribute('aria-hidden', 'true');
      else navMenu.removeAttribute('aria-hidden');
    };

    const setOpen = (open) => {
      navMenu.classList.toggle('open', open);
      backdrop.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      toggle.textContent = open ? 'Cerrar' : 'Menú';
      document.body.style.overflow = open ? 'hidden' : '';
      syncHidden();
      if (open) navMenu.querySelector('a')?.focus();
    };

    toggle.addEventListener('click', () => setOpen(!navMenu.classList.contains('open')));
    backdrop.addEventListener('click', () => setOpen(false));
    navMenu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navMenu.classList.contains('open')) { setOpen(false); toggle.focus(); }
    });
    MOBILE_QUERY.addEventListener('change', () => { if (!MOBILE_QUERY.matches) setOpen(false); else syncHidden(); });
    syncHidden();
  }

  function initHidingHead() {
    const head = document.querySelector('[data-head]');
    if (!head) return;
    let lastY = window.scrollY;
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        const menuOpen = document.getElementById('mobile-menu')?.classList.contains('open');
        head.classList.toggle('is-hidden', !menuOpen && y > HIDE_AFTER_PX && y > lastY);
        lastY = y;
        ticking = false;
      });
    }, { passive: true });
    head.addEventListener('focusin', () => head.classList.remove('is-hidden'));
  }

  initMenu();
  initHidingHead();
})();

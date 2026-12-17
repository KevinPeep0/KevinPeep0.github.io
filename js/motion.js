// Page motion with GSAP + ScrollTrigger (loaded from cdnjs).
// Content is visible by default. The `motion` class that hides [data-reveal]
// is only added once GSAP is loaded and the visitor has not asked for
// reduced motion, so a failed CDN or a reduced-motion setting hides nothing.

(function () {
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'expo.out';

  /** Wrap each word in a mask so it can rise into view. Keeps <br>. */
  function splitWords(el) {
    if (el.dataset.splitDone) return [...el.querySelectorAll('.wi')];
    const out = [];
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(part); return; }
            const mask = document.createElement('span');
            mask.className = 'w';
            mask.setAttribute('aria-hidden', 'true');
            const inner = document.createElement('span');
            inner.className = 'wi';
            inner.textContent = part;
            mask.append(inner);
            frag.append(mask);
            out.push(inner);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== 'BR') {
          walk(child);
        }
      });
    };
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    walk(el);
    el.dataset.splitDone = '1';
    return out;
  }

  function heroIn() {
    const tl = gsap.timeline({ defaults: { ease: EASE } });
    const head = document.querySelector('.hero [data-split], .page-head [data-split]');
    if (head) tl.from(splitWords(head), { yPercent: 110, duration: 1, stagger: 0.06 });
    tl.from('[data-rise]', { y: 18, opacity: 0, duration: 0.7, stagger: 0.08 }, '-=0.6');
    if (document.querySelector('[data-hud]')) {
      tl.from('[data-hud]', { clipPath: 'inset(0 0 100% 0)', duration: 1 }, '-=0.9')
        .from('.readouts > div', { opacity: 0, y: 10, duration: 0.5, stagger: 0.08 }, '-=0.4');
    }
  }

  function counters() {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const end = Number(el.dataset.count);
      const suffix = el.dataset.suffix || '';
      const state = { v: 0 };
      gsap.to(state, {
        v: end, duration: 1.4, ease: 'power2.out', delay: 0.6,
        onUpdate: () => { el.textContent = Math.round(state.v) + suffix; },
      });
    });
  }

  function headsOnScroll() {
    document.querySelectorAll('main [data-split]').forEach((el) => {
      if (el.closest('.hero, .page-head')) return;
      gsap.from(splitWords(el), {
        yPercent: 110, duration: 0.9, ease: EASE, stagger: 0.05,
        scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      });
    });
  }

  /** Fade-up for every [data-reveal] not yet shown. Safe to call again after re-renders. */
  function reveals(scope = document) {
    scope.querySelectorAll('[data-reveal]:not([data-revealed])').forEach((el) => {
      el.dataset.revealed = '1';
      gsap.to(el, {
        opacity: 1, y: 0, duration: 0.8, ease: EASE,
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      });
    });
    ScrollTrigger.refresh();
  }

  function skillBars() {
    document.querySelectorAll('.skills .panel').forEach((panel) => {
      gsap.from(panel.querySelectorAll('.segs i.on'), {
        scaleX: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05,
        scrollTrigger: { trigger: panel, start: 'top 80%', once: true },
      });
    });
  }

  function pathLines() {
    const items = document.querySelectorAll('[data-path] li');
    items.forEach((li, i) => {
      gsap.fromTo(li, { '--line': 0 }, {
        '--line': 1, duration: 0.8, ease: 'power2.out', delay: i * 0.15,
        scrollTrigger: { trigger: li, start: 'top 85%', once: true },
      });
    });
  }

  function run() {
    if (REDUCED || !window.gsap || !window.ScrollTrigger) return;
    gsap.registerPlugin(ScrollTrigger);
    document.documentElement.classList.add('motion');
    heroIn();
    counters();
    headsOnScroll();
    reveals();
    skillBars();
    pathLines();
    document.addEventListener('content:rendered', (e) => {
      const target = e.detail && e.detail.target;
      if (!target) return;
      target.querySelectorAll('[data-reveal]').forEach((el) => { el.dataset.revealed = '1'; });
      gsap.fromTo(target.querySelectorAll('[data-reveal]'), { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: EASE, stagger: 0.06 });
    });
  }

  run();
})();

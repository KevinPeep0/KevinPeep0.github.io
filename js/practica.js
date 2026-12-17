// Practice page extras. Without this file the page still works: the index links
// jump to their section and the clips use the browser's own controls.

(function () {
  /** Highlights in the index the section being read. */
  function initIndex() {
    const links = [...document.querySelectorAll('.practice-index a, .practice-index-mobile a')];
    const sections = [...document.querySelectorAll('.practice-section')];
    if (!links.length || !sections.length) return;
    const mark = (id) => links.forEach((link) => {
      if (link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    mark(sections[0].id);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.find((entry) => entry.isIntersecting);
      if (visible) mark(visible.target.id);
    }, { rootMargin: '-20% 0px -70% 0px' });
    sections.forEach((section) => observer.observe(section));
  }

  /** Closes the folded index after choosing a section. */
  function initMobileIndex() {
    const details = document.querySelector('.practice-index-mobile');
    details?.addEventListener('click', (e) => {
      if (e.target.closest('a')) details.open = false;
    });
  }

  /** Covers each clip with a play button until it is used. */
  function initClips() {
    document.querySelectorAll('.practice-media video').forEach((video) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'practice-play';
      button.setAttribute('aria-label', `Reproducir: ${video.getAttribute('aria-label')}`);
      video.controls = false;
      button.addEventListener('click', () => {
        button.remove();
        video.controls = true;
        video.focus();
        // If the browser refuses to play, its controls are already visible.
        video.play().catch(() => {});
      });
      video.after(button);
    });
  }

  initIndex();
  initMobileIndex();
  initClips();
})();

// Media field for the editor: drag and drop or pick files, compress images
// in the browser, upload to Supabase Storage, reorder, caption and remove.
// Also accepts YouTube/Vimeo links, stored as { type: 'embed', src }.

(function () {
  const { el, toast, errorMessage } = window.AdminUI;
  const MAX_SIDE = 1920;
  const WEBP_QUALITY = 0.82;
  const MAX_IMAGE_MB = 10;
  const MAX_VIDEO_MB = 50;
  const VIDEO_TYPES = ['video/mp4', 'video/webm'];
  const MB = 1024 * 1024;

  /** Resize to MAX_SIDE and re-encode as WebP. GIFs pass through to keep animation. */
  async function compressImage(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    if (file.type === 'image/gif') return { blob: file, w: bitmap.width, h: bitmap.height, ext: 'gif' };
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la imagen'))), 'image/webp', WEBP_QUALITY));
    return { blob, w, h, ext: 'webp' };
  }

  async function uploadFile(file, folder) {
    if (file.type.startsWith('image/')) {
      if (file.size > MAX_IMAGE_MB * 4 * MB) throw new Error(`"${file.name}" es demasiado grande.`);
      const { blob, w, h, ext } = await compressImage(file);
      if (blob.size > MAX_IMAGE_MB * MB) throw new Error(`"${file.name}" sigue pesando más de ${MAX_IMAGE_MB} MB tras comprimirla.`);
      const src = await window.AdminAPI.storage.upload(blob, folder, ext);
      return { type: 'image', src, w, h, alt: '' };
    }
    if (VIDEO_TYPES.includes(file.type)) {
      if (file.size > MAX_VIDEO_MB * MB) throw new Error(`"${file.name}" pesa más de ${MAX_VIDEO_MB} MB. Súbelo a YouTube y pega el enlace.`);
      const src = await window.AdminAPI.storage.upload(file, folder, file.type === 'video/webm' ? 'webm' : 'mp4');
      return { type: 'video', src, alt: '' };
    }
    throw new Error(`"${file.name}": formato no admitido. Usa JPG, PNG, WebP, GIF, MP4 o WebM.`);
  }

  /**
   * Create a media field.
   * @param {{ initial: object[], folder: string, single?: boolean, imagesOnly?: boolean }} opts
   * @returns {{ node: HTMLElement, value: () => object[], uploaded: () => string[], busy: () => boolean }}
   */
  function createMediaField({ initial = [], folder, single = false, imagesOnly = false }) {
    let items = initial.map((m) => ({ ...m }));
    const uploaded = [];
    let pending = 0;

    const list = el('ol', { class: 'media-list' });
    const status = el('p', { class: 'media-status mono', 'aria-live': 'polite' });
    const input = el('input', { type: 'file', multiple: !single, accept: imagesOnly ? 'image/*' : 'image/*,video/mp4,video/webm', class: 'visually-hidden', id: `file-${folder}-${Date.now()}` });
    const drop = el('label', { class: 'dropzone', for: input.id },
      el('strong', { text: single ? 'Arrastra una imagen o haz clic' : 'Arrastra fotos o vídeos, o haz clic' }),
      el('span', { class: 'muted', text: imagesOnly ? 'JPG, PNG, WebP. Se comprime automáticamente.' : `Imágenes (se comprimen) y vídeos MP4/WebM de hasta ${MAX_VIDEO_MB} MB.` }));

    const embedInput = el('input', { type: 'url', placeholder: 'https://www.youtube.com/watch?v=…', 'aria-label': 'Enlace de YouTube o Vimeo' });
    const embedRow = imagesOnly ? null : el('div', { class: 'embed-row' }, embedInput,
      el('button', { type: 'button', class: 'btn btn--sm', text: 'Añadir vídeo enlazado', onclick: addEmbed }));

    function addEmbed() {
      const url = embedInput.value.trim();
      if (!window.Render.embedUrl(url)) { toast('Pega un enlace válido de YouTube o Vimeo.', 'error'); return; }
      items = [...items, { type: 'embed', src: url, alt: '' }];
      embedInput.value = '';
      paint();
    }

    function move(i, delta) {
      const j = i + delta;
      if (j < 0 || j >= items.length) return;
      const next = [...items];
      [next[i], next[j]] = [next[j], next[i]];
      items = next;
      paint();
    }

    // Paths like Recursos/x.jpg are relative to the site root, one level up from /admin/.
    const siteUrl = (src) => (/^https?:\/\//.test(src) || src.startsWith('/') ? src : `../${src}`);

    function preview(m) {
      if (m.type === 'image') return el('img', { src: siteUrl(m.src), alt: '' });
      if (m.type === 'video') return el('video', { src: siteUrl(m.src), muted: true, preload: 'metadata' });
      return el('span', { class: 'mono', text: 'Vídeo enlazado' });
    }

    function paint() {
      list.replaceChildren(...items.map((m, i) => el('li', { class: 'media-item' },
        el('div', { class: 'media-item__preview' }, preview(m)),
        el('div', { class: 'media-item__fields' },
          el('label', { class: 'mono muted', text: m.type === 'image' ? 'Texto alternativo (qué se ve)' : 'Descripción del vídeo' }),
          el('input', { type: 'text', value: m.alt || '', maxlength: 200, oninput: (e) => { items = items.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)); } })),
        el('div', { class: 'media-item__actions' },
          single ? null : el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Subir', text: '↑', onclick: () => move(i, -1), disabled: i === 0 }),
          single ? null : el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Bajar', text: '↓', onclick: () => move(i, 1), disabled: i === items.length - 1 }),
          el('button', { type: 'button', class: 'icon-btn icon-btn--danger', 'aria-label': 'Quitar', text: '×', onclick: () => { items = items.filter((_, k) => k !== i); paint(); } })))));
      drop.hidden = single && items.length >= 1;
      status.textContent = pending ? `Subiendo ${pending} archivo(s)…` : '';
    }

    async function handleFiles(files) {
      const chosen = single ? [...files].slice(0, 1) : [...files];
      pending += chosen.length;
      paint();
      for (const file of chosen) {
        try {
          const item = await uploadFile(file, folder);
          uploaded.push(item.src);
          items = single ? [item] : [...items, item];
        } catch (err) {
          toast(errorMessage(err), 'error');
        } finally {
          pending -= 1;
          paint();
        }
      }
    }

    input.addEventListener('change', () => { handleFiles(input.files); input.value = ''; });
    ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('is-over')));
    drop.addEventListener('drop', (e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); });

    paint();
    return {
      node: el('div', { class: 'media-field' }, list, drop, input, embedRow, status),
      value: () => items.map((m) => ({ ...m, alt: (m.alt || '').trim() })),
      uploaded: () => [...uploaded],
      busy: () => pending > 0,
    };
  }

  window.AdminMedia = Object.freeze({ createMediaField });
})();

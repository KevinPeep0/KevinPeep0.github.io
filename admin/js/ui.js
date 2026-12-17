// Small DOM helpers for the admin panel. Text always goes through
// textContent; nothing here builds HTML from strings.

(function () {
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (value === null || value === undefined || value === false) return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (key === 'value') node.value = value;
      else if (key === 'checked') node.checked = Boolean(value);
      else node.setAttribute(key, value === true ? '' : String(value));
    });
    children.flat().forEach((child) => {
      if (child === null || child === undefined || child === false) return;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  const TOAST_MS = 4000;
  function toast(message, kind = 'ok') {
    const region = document.getElementById('toasts');
    if (!region) return;
    const node = el('p', { class: `toast toast--${kind}`, role: kind === 'error' ? 'alert' : 'status', text: message });
    region.append(node);
    setTimeout(() => node.remove(), TOAST_MS);
  }

  /** Native confirm dialog with our styles. Resolves true or false. */
  function confirmBox(message, okLabel = 'Borrar') {
    return new Promise((resolve) => {
      const dialog = el('dialog', { class: 'confirm' },
        el('p', { text: message }),
        el('div', { class: 'confirm__actions' },
          el('button', { type: 'button', class: 'btn btn--sm', text: 'Cancelar', onclick: () => dialog.close('no') }),
          el('button', { type: 'button', class: 'btn btn--sm btn--danger', text: okLabel, onclick: () => dialog.close('yes') })));
      dialog.addEventListener('close', () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  function slugify(text) {
    return String(text || '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  }

  function errorMessage(err) {
    const msg = (err && err.message) || String(err);
    if (/duplicate key/i.test(msg)) return 'Ya existe un elemento con ese identificador.';
    if (/row-level security|permission denied/i.test(msg)) return 'Sin permiso: tu usuario no es administrador.';
    if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sin conexión con Supabase. Revisa tu internet.';
    return msg;
  }

  window.AdminUI = Object.freeze({ el, toast, confirmBox, slugify, errorMessage });
})();

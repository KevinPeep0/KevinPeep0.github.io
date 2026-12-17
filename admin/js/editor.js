// Generic list + form editor driven by an entity definition (see entities.js).
// Field types: text, textarea, number, date, url, select, checkbox, tags,
// areas (multi checkbox), media (gallery), image (single image).

(function () {
  const { el, toast, confirmBox, errorMessage } = window.AdminUI;
  const API = window.AdminAPI;

  function fieldId(entity, name) { return `f-${entity.table}-${name}`; }

  /** Build one form control; returns { node, read() }. */
  function control(entity, f, value, ctx) {
    const id = fieldId(entity, f.name);
    const label = el('label', { for: id, text: f.label + (f.required ? ' *' : '') });
    const hint = f.hint ? el('p', { class: 'field__hint muted', text: f.hint }) : null;
    let input;
    let read;

    switch (f.type) {
      case 'textarea':
        input = el('textarea', { id, rows: f.rows || 5, maxlength: f.max, required: f.required, value: value ?? '' });
        read = () => input.value.trim();
        break;
      case 'number':
        input = el('input', { id, type: 'number', min: f.min, max: f.maxValue, step: 1, value: value ?? '' });
        read = () => (input.value === '' ? null : Number(input.value));
        break;
      case 'select': {
        const options = typeof f.options === 'function' ? f.options(ctx) : f.options;
        input = el('select', { id, required: f.required },
          options.map(([v, text]) => el('option', { value: v, text, selected: String(v) === String(value ?? '') })));
        read = () => input.value || null;
        break;
      }
      case 'checkbox':
        input = el('input', { id, type: 'checkbox', checked: value ?? f.default ?? false });
        read = () => input.checked;
        return { node: el('div', { class: 'field field--check' }, input, label, hint), read };
      case 'tags':
        input = el('input', { id, type: 'text', value: (value || []).join(', '), placeholder: 'Python, OpenCV, PLC' });
        read = () => input.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12);
        break;
      case 'areas': {
        const boxes = ctx.areas.map((a) => el('label', { class: 'chip-check' },
          el('input', { type: 'checkbox', value: a.slug, checked: (value || []).includes(a.slug) }), a.name));
        read = () => boxes.map((b) => b.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
        return { node: el('fieldset', { class: 'field' }, el('legend', { text: f.label }), el('div', { class: 'chip-row' }, boxes), hint), read };
      }
      case 'media':
      case 'image': {
        const single = f.type === 'image';
        const field = window.AdminMedia.createMediaField({ initial: single ? (value ? [value] : []) : (value || []), folder: entity.table, single, imagesOnly: single });
        ctx.mediaFields.push(field);
        read = () => (single ? field.value()[0] || null : field.value());
        return { node: el('div', { class: 'field' }, el('p', { class: 'field__label', text: f.label }), hint, field.node), read };
      }
      default:
        input = el('input', { id, type: f.type || 'text', maxlength: f.max, required: f.required, pattern: f.pattern, placeholder: f.placeholder, value: value ?? '' });
        read = () => (input.value.trim() === '' ? null : input.value.trim());
    }
    return { node: el('div', { class: 'field' }, label, input, hint), read };
  }

  /** Mount an editor for `entity` inside `root`. */
  function mount(root, entity, ctxLoader) {
    let rows = [];
    let ctx = { areas: [], projects: [] };

    async function refresh() {
      root.replaceChildren(el('p', { class: 'muted', text: 'Cargando…' }));
      try {
        [rows, ctx] = await Promise.all([API.table.list(entity.table, entity.order), ctxLoader()]);
        showList();
      } catch (err) {
        root.replaceChildren(el('p', { class: 'empty', text: errorMessage(err) }));
      }
    }

    function showList() {
      const head = el('div', { class: 'admin-head' },
        el('div', {}, el('h2', { text: entity.title }), el('p', { class: 'muted', text: entity.description })),
        el('button', { type: 'button', class: 'btn btn--primary', text: entity.newLabel, onclick: () => showForm(null) }));
      const list = rows.length
        ? el('ul', { class: 'admin-list' }, rows.map((row) => el('li', {},
          el('div', { class: 'admin-list__main' },
            el('strong', { text: entity.rowTitle(row, ctx) }),
            el('span', { class: 'mono muted', text: entity.rowMeta(row, ctx) })),
          row.published === false ? el('span', { class: 'badge', text: 'Borrador' }) : null,
          el('button', { type: 'button', class: 'btn btn--sm', text: 'Editar', onclick: () => showForm(row) }),
          el('button', { type: 'button', class: 'btn btn--sm btn--danger', text: 'Borrar', onclick: () => removeRow(row) }))))
        : el('p', { class: 'empty', text: entity.emptyText });
      root.replaceChildren(head, list);
    }

    function showForm(row) {
      const formCtx = { ...ctx, mediaFields: [] };
      const controls = entity.fields.map((f) => ({ f, c: control(entity, f, row ? entity.fromRow(row)[f.name] : undefined, formCtx) }));
      const saveBtn = el('button', { type: 'submit', class: 'btn btn--primary', text: row ? 'Guardar cambios' : 'Publicar' });
      const form = el('form', { class: 'admin-form', novalidate: true },
        el('div', { class: 'admin-head' },
          el('h2', { text: row ? `Editar: ${entity.rowTitle(row, ctx)}` : entity.newLabel }),
          el('button', { type: 'button', class: 'btn btn--sm', text: 'Volver a la lista', onclick: () => cancel(formCtx) })),
        controls.map(({ c }) => c.node),
        el('div', { class: 'admin-form__actions' }, saveBtn,
          el('button', { type: 'button', class: 'btn', text: 'Cancelar', onclick: () => cancel(formCtx) })));

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (formCtx.mediaFields.some((m) => m.busy())) { toast('Espera a que terminen de subirse los archivos.', 'error'); return; }
        const values = Object.fromEntries(controls.map(({ f, c }) => [f.name, c.read()]));
        const problem = entity.validate(values, row, rows);
        if (problem) { toast(problem, 'error'); return; }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando…';
        try {
          const data = entity.toRow(values, row);
          if (row) await API.table.update(entity.table, entity.key, row[entity.key], data);
          else await API.table.insert(entity.table, data);
          const kept = JSON.stringify(data);
          const before = row ? entity.mediaUrls(row) : [];
          await API.storage.removeUrls(before.filter((u) => !kept.includes(u)));
          toast(row ? 'Cambios guardados.' : 'Publicado.');
          await refresh();
        } catch (err) {
          toast(errorMessage(err), 'error');
          saveBtn.disabled = false;
          saveBtn.textContent = row ? 'Guardar cambios' : 'Publicar';
        }
      });
      root.replaceChildren(form);
      form.querySelector('input, textarea, select')?.focus();
    }

    async function cancel(formCtx) {
      // Files uploaded in this form but never saved are deleted again.
      const orphans = formCtx.mediaFields.flatMap((m) => m.uploaded());
      if (orphans.length) await API.storage.removeUrls(orphans).catch(() => {});
      showList();
    }

    async function removeRow(row) {
      const ok = await confirmBox(`¿Borrar "${entity.rowTitle(row, ctx)}"? No se puede deshacer.`);
      if (!ok) return;
      try {
        await API.table.remove(entity.table, entity.key, row[entity.key]);
        await API.storage.removeUrls(entity.mediaUrls(row)).catch(() => {});
        toast('Borrado.');
        await refresh();
      } catch (err) {
        toast(errorMessage(err), 'error');
      }
    }

    refresh();
    return { refresh };
  }

  window.AdminEditor = Object.freeze({ mount });
})();

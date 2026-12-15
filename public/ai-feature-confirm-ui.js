/**
 * Reusable confirm-before-apply modal for AI-extracted feature settings.
 */
(function () {
  let pendingApply = null;

  function $(id) {
    return document.getElementById(id);
  }

  function closeModal() {
    $('ai-feature-confirm-modal')?.classList.add('hidden');
    pendingApply = null;
  }

  function renderFields(fields) {
    const host = $('ai-feature-confirm-fields');
    if (!host) return;
    host.innerHTML = '';
    let currentGroup = '';
    for (const f of fields || []) {
      if (f.group && f.group !== currentGroup) {
        currentGroup = f.group;
        const h = document.createElement('h4');
        h.className = 'ai-confirm-group-title';
        h.textContent = currentGroup;
        host.appendChild(h);
      }
      const row = document.createElement('label');
      row.className = 'ai-confirm-field-row';
      row.dataset.key = f.key;
      const span = document.createElement('span');
      span.textContent = f.label;
      row.appendChild(span);
      let input;
      if (f.type === 'boolean') {
        input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !!f.value;
      } else {
        input = document.createElement('input');
        input.type = f.type === 'number' ? 'number' : 'text';
        input.className = 'preference-input';
        input.value = f.value != null ? f.value : '';
        if (f.type === 'number') input.min = '0';
      }
      input.dataset.fieldKey = f.key;
      row.appendChild(input);
      host.appendChild(row);
    }
  }

  function collectFields() {
    const host = $('ai-feature-confirm-fields');
    if (!host) return [];
    const out = [];
    host.querySelectorAll('.ai-confirm-field-row').forEach((row) => {
      const key = row.dataset.key;
      const input = row.querySelector('input');
      if (!key || !input) return;
      const isCheck = input.type === 'checkbox';
      out.push({
        key,
        label: row.querySelector('span')?.textContent || key,
        type: isCheck ? 'boolean' : input.type === 'number' ? 'number' : 'text',
        value: isCheck ? input.checked : input.value,
      });
    });
    return out;
  }

  function openConfirmPreview(preview, onApply) {
    if (!preview || !Array.isArray(preview.fields)) return;
    pendingApply = typeof onApply === 'function' ? onApply : null;
    const title = $('ai-feature-confirm-title');
    if (title) title.textContent = preview.title || 'Confirm settings';
    const notes = $('ai-feature-confirm-notes');
    if (notes) {
      const list = (preview.notes || []).filter(Boolean);
      notes.textContent = list.length ? list.join(' • ') : '';
      notes.style.display = list.length ? '' : 'none';
    }
    renderFields(preview.fields);
    $('ai-feature-confirm-modal')?.classList.remove('hidden');
  }

  function bind() {
    $('ai-feature-confirm-close')?.addEventListener('click', closeModal);
    $('ai-feature-confirm-backdrop')?.addEventListener('click', closeModal);
    $('ai-feature-confirm-cancel')?.addEventListener('click', closeModal);
    $('ai-feature-confirm-apply')?.addEventListener('click', async () => {
      const fields = collectFields();
      if (pendingApply) {
        await pendingApply(fields);
      }
      closeModal();
    });
  }

  document.addEventListener('DOMContentLoaded', bind);

  window.vdAiFeatureConfirm = { openConfirmPreview, closeModal, collectFields };
})();
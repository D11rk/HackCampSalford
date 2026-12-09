// Makes the admin puzzle form interactive:
//  - shows only the fields for the chosen puzzle type (hidden ones are disabled so they aren't sent)
//  - "+ Add another answer/item" and the x buttons, keeping field names numbered 0, 1, 2...
//  - an optional switch (data-puzzle-toggle) for the puzzle part of the Add location form:
//    a checkbox, or the question picker (the fields show when "Write a new question" is chosen)
(function () {
  function setup(box) {
    const toggle = box.closest('form') && box.closest('form').querySelector('[data-puzzle-toggle]');

    function enabled() {
      if (!toggle) return true;
      return toggle.type === 'checkbox' ? toggle.checked : toggle.value === 'new';
    }

    function refresh() {
      const kind = (box.querySelector('input[name=kind]:checked') || {}).value || 'choice';
      box.hidden = !enabled();
      box.querySelectorAll('input, textarea, select').forEach((el) => {
        const section = el.closest('.kind-section');
        const off = !enabled() || (section && section.dataset.kind !== kind);
        el.disabled = off;
      });
      box.querySelectorAll('.kind-section').forEach((s) => (s.hidden = s.dataset.kind !== kind));
      ['option', 'order'].forEach(renumber);
    }

    function renumber(prefix) {
      const list = box.querySelector(`[data-rows="${prefix}"]`);
      if (!list) return;
      const rows = [...list.querySelectorAll('[data-row]')];
      const min = prefix === 'option' ? 2 : Number(box.dataset.orderMin);
      const max = prefix === 'option' ? Number(box.dataset.choiceMax) : Number(box.dataset.orderMax);
      rows.forEach((row, i) => {
        const text = row.querySelector(`input[name^="${prefix}_"]`);
        text.name = `${prefix}_${i}`;
        text.placeholder = (prefix === 'option' ? 'Answer ' : 'Item ') + (i + 1);
        const radio = row.querySelector('input[type=radio]');
        if (radio) radio.value = i;
        const num = row.querySelector('.row-num');
        if (num) num.textContent = i + 1;
        row.querySelector('[data-remove]').disabled = rows.length <= min;
      });
      const add = box.querySelector(`[data-add="${prefix}"]`);
      if (add) add.disabled = rows.length >= max || add.closest('.kind-section').hidden;
    }

    box.addEventListener('change', (e) => {
      if (e.target.name === 'kind') refresh();
    });
    box.addEventListener('click', (e) => {
      const add = e.target.closest('[data-add]');
      if (add) {
        const prefix = add.dataset.add;
        const list = box.querySelector(`[data-rows="${prefix}"]`);
        const row = list.querySelector('[data-row]').cloneNode(true);
        row.querySelectorAll('input').forEach((el) => {
          if (el.type === 'radio') el.checked = false;
          else el.value = '';
        });
        list.appendChild(row);
        renumber(prefix);
        row.querySelector(`input[name^="${prefix}_"]`).focus();
      }
      const remove = e.target.closest('[data-remove]');
      if (remove) {
        const list = remove.closest('[data-rows]');
        remove.closest('[data-row]').remove();
        renumber(list.dataset.rows);
      }
    });
    if (toggle) toggle.addEventListener('change', refresh);
    box.refresh = refresh;
    refresh();
  }

  document.querySelectorAll('[data-puzzle]').forEach(setup);

  // Pop-up "Add puzzle" form: buttons with data-add-puzzle="<location id>" open it
  const modal = document.getElementById('puzzle-modal');
  if (modal) {
    const select = modal.querySelector('select[name=dip_location_id]');
    document.querySelectorAll('[data-add-puzzle]').forEach((b) =>
      b.addEventListener('click', () => {
        if (select && b.dataset.addPuzzle) select.value = b.dataset.addPuzzle;
        modal.showModal();
        const text = modal.querySelector('textarea[name=question_text]');
        if (text) text.focus();
      })
    );
    modal.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => modal.close()));
  }
})();

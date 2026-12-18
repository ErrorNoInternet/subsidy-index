(() => {
  const { tpm } = window;
  const { h } = tpm;
  const menus = [];

  const build = (select) => {
    const root = h('div', 'tpm-menu');
    const button = h('button', 'tpm-select');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const name = select.getAttribute('aria-label');
    const label = h('span');
    button.append(label);
    button.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg>');
    const list = h('div', 'tpm-menu-list');
    list.id = `${select.id}-menu`;
    list.hidden = true;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', name);
    button.setAttribute('aria-controls', list.id);
    const items = [...select.options].map((option, i) => {
      const item = h('div', 'tpm-menu-item', option.text);
      item.tabIndex = -1;
      item.dataset.value = option.value;
      item.setAttribute('role', 'option');
      item.style.setProperty('--delay', `${i * 25}ms`);
      return item;
    });
    list.append(...items);
    select.hidden = true;
    select.before(root);
    root.append(button, list, select);

    const setOpen = (isOpen) => {
      if (list.hidden !== isOpen) return;
      list.hidden = !isOpen;
      button.setAttribute('aria-expanded', String(isOpen));
      if (!isOpen) return;
      list.classList.remove('is-right', 'is-above');
      const box = list.getBoundingClientRect();
      list.classList.toggle('is-right', box.right > document.documentElement.clientWidth - 8);
      list.classList.toggle('is-above', box.bottom > window.innerHeight - 8);
      items[select.selectedIndex].focus({ preventScroll: true });
    };
    const shut = () => {
      setOpen(false);
      button.focus({ preventScroll: true });
    };
    const sync = () => {
      label.textContent = select.selectedOptions[0].text;
      button.setAttribute('aria-label', `${name}: ${label.textContent}`);
      for (const [i, item] of items.entries()) {
        item.textContent = select.options[i].text;
        item.hidden = select.options[i].hidden;
        item.setAttribute('aria-selected', String(item.dataset.value === select.value));
      }
    };
    const choose = (item) => {
      shut();
      if (select.value === item.dataset.value) return;
      select.value = item.dataset.value;
      sync();
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };

    button.addEventListener('click', () => setOpen(list.hidden));
    button.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setOpen(true);
    });
    list.addEventListener('click', (event) => {
      const item = event.target.closest('.tpm-menu-item');
      if (item) choose(item);
    });
    list.addEventListener('pointermove', (event) => {
      const item = event.target.closest('.tpm-menu-item');
      if (item && item !== document.activeElement) item.focus({ preventScroll: true });
    });
    list.addEventListener('keydown', (event) => {
      const shown = items.filter((item) => !item.hidden);
      const at = shown.indexOf(document.activeElement);
      const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: shown.length - 1 }[event.key];
      if (next != null) shown[(next + shown.length) % shown.length].focus({ preventScroll: true });
      else if (event.key === 'Enter' || event.key === ' ') choose(shown[at]);
      else if (event.key === 'Escape') shut();
      else if (event.key === 'Tab') setOpen(false);
      else return;
      if (event.key !== 'Tab') event.preventDefault();
      event.stopPropagation();
    });
    root.addEventListener('focusout', (event) => {
      if (!root.contains(event.relatedTarget)) setOpen(false);
    });
    document.addEventListener('pointerdown', (event) => {
      if (!root.contains(event.target)) setOpen(false);
    }, true);
    return { sync };
  };

  for (const select of document.querySelectorAll('select')) menus.push(build(select));
  dash.draw('menus', () => {
    for (const menu of menus) menu.sync();
  });
})();

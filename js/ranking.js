(() => {
  const { tpm } = window;
  const { h } = tpm;
  const shortLength = 15;
  const more = document.querySelector('#ranking-more');

  const rowAt = (event) => d3.select(event.target.closest('.tpm-bar-row')).datum();

  const buildList = (el) => {
    const list = h('div', 'tpm-bars-list');
    list.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || !event.target.closest('.tpm-bar-row')) return;
      const box = el.getBoundingClientRect();
      tpm.showTip(el, rowAt(event), { x: event.clientX - box.left, y: event.clientY - box.top });
    });
    list.addEventListener('pointerleave', () => tpm.hideTip(el));
    list.addEventListener('contextmenu', (event) => {
      const row = event.target.closest('.tpm-bar-row') && rowAt(event);
      if (!row) return;
      event.preventDefault();
      if (!tpm.isTouchContext(event)) tpm.togglePin(row.model);
    });
    tpm.longPress(d3.select(list), (event) => rowAt(event)?.model);
    list.addEventListener('click', (event) => {
      const opener = event.target.closest('.tpm-bar-row');
      if (!opener) return;
      tpm.hideTip(el);
      tpm.openPanel(rowAt(event), opener);
    });
    el.replaceChildren(list);
    return list;
  };

  const buildRow = () => {
    const node = h('button', 'tpm-bar-row');
    node.type = 'button';
    const track = h('span', 'tpm-bar-track');
    track.append(h('i'));
    node.append(h('span', 'tpm-bar-name'), track, h('span', 'tpm-bar-value'), h('span', 'tpm-bar-plan'));
    return node;
  };

  dash.draw('bars', (el) => {
    const all = tpm.rows();
    if (!all) {
      tpm.failed(el);
      return;
    }
    const { name, value, format } = tpm.quantity();
    const { measure } = tpm.view;
    const floor = tpm.floor();
    const ranked = all
      .filter((row) => value(row) > 0 && floor != null && row[measure] != null && row[measure] >= floor)
      .sort((a, b) => value(b) - value(a));
    document.querySelector('#ranking-title').textContent = floor == null ? 'Every setup' : `Every setup at ${{ index: 'index', agent_arena: 'Arena index', vals_index: 'Vals' }[measure]} ${tpm.fmt.int(floor)} or more`;
    document.querySelector('#ranking-unit').textContent = name;
    more.hidden = ranked.length <= shortLength;
    more.textContent = tpm.view.isRankingOpen ? `Show the top ${shortLength}` : `Show all ${ranked.length}`;
    if (!ranked.length) {
      tpm.empty(el, floor);
      return;
    }
    const shown = tpm.view.isRankingOpen ? ranked : ranked.slice(0, shortLength);
    const list = el.querySelector('.tpm-bars-list') ?? buildList(el);
    list.style.setProperty('--count', shown.length);

    const rows = tpm.joinRows(list, '.tpm-bar-row', shown, (row) => row.key, buildRow)
      .attr('data-model', (row) => row.model)
      .style('--fill', (row) => value(row) / value(ranked[0]))
      .style('--accent', (row) => tpm.color(row.plan))
      .style('--level', (row) => tpm.pinLevel(row));
    rows.select('.tpm-bar-name').text((row) => tpm.label(row));
    rows.select('.tpm-bar-value').text((row) => format(value(row)));
    rows.select('.tpm-bar-plan').text((row) => row.plan);
    tpm.slide(rows.nodes());
  });

  more.addEventListener('click', () => {
    tpm.view.isRankingOpen = !tpm.view.isRankingOpen;
    dash.draw('bars');
    if (!tpm.view.isRankingOpen) document.querySelector('#ranking').scrollIntoView({ behavior: tpm.isMotionOk() ? 'smooth' : 'auto' });
  });
})();

(() => {
  const { tpm } = window;
  const { h } = tpm;

  tpm.tip = (el) => {
    let tip = el.querySelector(':scope > .tpm-tip');
    if (!tip) {
      tip = h('div', 'tpm-tip');
      el.append(tip);
    }
    return tip;
  };

  tpm.overlap = (a, b) => Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

  tpm.crowding = (points, { left, top, width, height }, [x, y]) => d3.sum(points, ([px, py]) => (
    px > left - 8 && px < left + width + 8 && py > top - 8 && py < top + height + 8 ? 1 / (1 + Math.hypot(px - x, py - y) / 120) : 0
  ));

  tpm.hideTip = (el) => {
    tpm.tip(el).classList.remove('is-shown');
  };

  const describe = (row) => {
    const f = tpm.fmt;
    const head = h('div', 'tpm-tip-head');
    const dot = h('i');
    dot.style.background = tpm.color(row.plan);
    head.append(dot, h('b', null, tpm.label(row)), h('span', null, `${row.plan}, ${d3.format('$.2~f')(row.fee_usd)} a month`));
    const figures = h('div', 'tpm-tip-figures');
    for (const [value, name] of [
      [f.tasks(tpm.tasks(row)), `tasks a ${tpm.period}`],
      [row.index == null ? '–' : f.dec(row.index), 'index'],
      [d3.format('$,.3r')(row.cost_per_task), 'per task'],
    ]) {
      const figure = h('div');
      figure.append(h('b', null, value), h('span', null, name));
      figures.append(figure);
    }
    const facts = h('dl');
    for (const [name, value] of [
      ['Agent Arena', row.agent_arena == null ? null : f.int(row.agent_arena)],
      ['Vals Index', row.vals_index == null ? null : f.pct(row.vals_index)],
      ['Capped week', tpm.period === 'month' ? null : row.tasks_per_week_max == null ? 'unknown' : f.tasks(row.tasks_per_week_max)],
      ['Source range', row.cost_basis === 'blend' ? `${f.usd(row.cost_low)} to ${f.usd(row.cost_high)}` : 'one source'],
      ['Allowance', `$${f.int(row.allowance_usd)} a month${row.is_usage_estimated ? ' (estimate)' : ''}`],
    ]) {
      if (value != null) facts.append(h('dt', null, name), h('dd', null, value));
    }
    return [head, figures, facts];
  };

  tpm.showTip = (el, row, at, points = []) => {
    tpm.closeHints();
    const tip = tpm.tip(el);
    const content = `${row.key} ${tpm.source} ${tpm.period}`;
    if (tip.dataset.content !== content) {
      tip.dataset.content = content;
      tip.replaceChildren(...describe(row));
    }
    const box = el.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = tip;
    const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
    const origin = box.top - el.scrollTop;
    const [ceiling, ground] = getComputedStyle(el).overflowY === 'visible' ? [72, window.innerHeight - 8] : [box.top + 4, box.bottom - 4];
    const highest = ceiling - origin;
    const lowest = ground - origin - height;
    const isShown = tip.classList.contains('is-shown');
    let left;
    let top;
    if (box.width < 560) {
      left = clamp(at.x - width / 2, 0, box.width - width);
      const above = at.y - height - 32;
      top = above > highest ? above : clamp(at.y + 32, highest, lowest);
    } else {
      const middle = at.y - height / 2;
      const sides = [at.x + 20, at.x - 20 - width].flatMap((x) => [middle, at.y - height + 12, at.y - 12, at.y - height - 20, at.y + 20].map((y) => [x, y]));
      const spots = [...sides, [at.x - width / 2, at.y - height - 24], [at.x - width / 2, at.y + 24]]
        .map(([x, y], i) => ({ i, left: clamp(x, 0, box.width - width), top: clamp(y, highest, lowest) }))
        .filter((spot) => at.x < spot.left - 8 || at.x > spot.left + width + 8 || at.y < spot.top - 8 || at.y > spot.top + height + 8);
      const last = isShown ? Number(tip.dataset.spot) : null;
      const cards = [...document.querySelectorAll('.tpm-window')].map((node) => node.getBoundingClientRect())
        .map((card) => ({ left: card.left - box.left, top: card.top - origin, width: card.width, height: card.height }));
      const cost = (spot) => tpm.crowding(points, { ...spot, width, height }, [at.x, at.y]) + d3.sum(cards, (card) => tpm.overlap(card, { ...spot, width, height })) / 1000 + Math.abs(spot.top - middle) / 400 - (spot.i === last ? 0.6 : 0);
      const spot = d3.least(spots, cost) ?? { i: 0, left: sides[0][0], top: middle };
      ({ left, top } = spot);
      tip.dataset.spot = spot.i;
    }
    tip.classList.toggle('is-moving', isShown);
    tip.style.transform = `translate(${left}px, ${top}px)`;
    tip.classList.add('is-shown');
  };
})();

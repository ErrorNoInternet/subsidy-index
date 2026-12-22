(() => {
  const { tpm } = window;
  const { h } = tpm;
  const layer = document.querySelector('#windows');
  const sheet = window.matchMedia('(max-width: 640px)');
  const mostOpen = 4;
  const money = d3.format('$,.3r');
  let open = [];
  let home = null;
  const ties = d3.select(layer).append('svg').attr('class', 'tpm-ties').attr('aria-hidden', 'true');
  const tieRadius = 8.5;
  let tieFrame = null;

  const clamp = (value, low, high) => Math.max(low, Math.min(value, Math.max(low, high)));
  const setupsOf = (model) => (tpm.tierRows() ?? []).filter((row) => row.model === model);

  const moveTo = (item, left, top) => {
    const { offsetWidth: width, offsetHeight: height } = item.node;
    item.left = clamp(left, 8, document.documentElement.clientWidth - width - 8);
    item.top = clamp(top, 8, window.innerHeight - height - 8);
    item.node.style.left = `${item.left}px`;
    item.node.style.top = `${item.top}px`;
  };

  const tieOf = ({ left, top, width, height }, [x, y]) => {
    if (x > left - tieRadius && x < left + width + tieRadius && y > top - tieRadius && y < top + height + tieRadius) return null;
    const middle = [left + width / 2, top + height / 2];
    const away = [x - middle[0], y - middle[1]];
    const reach = Math.min(width / 2 / Math.abs(away[0]), height / 2 / Math.abs(away[1]));
    const isSide = width / 2 / Math.abs(away[0]) < height / 2 / Math.abs(away[1]);
    const plug = isSide
      ? [middle[0] + away[0] * reach, clamp(middle[1] + away[1] * reach, top + 18, top + height - 18)]
      : [clamp(middle[0] + away[0] * reach, left + 18, left + width - 18), middle[1] + away[1] * reach];
    const slope = [(away[0] / width) ** 3, (away[1] / height) ** 3];
    const bend = Math.hypot(x - plug[0], y - plug[1]) * 0.5 / Math.hypot(...slope);
    const turn = plug.map((value, axis) => value + slope[axis] * bend);
    const length = Math.hypot(x - turn[0], y - turn[1]);
    return [plug, turn, [x, y].map((value, axis) => value + (turn[axis] - value) * Math.min(1, tieRadius / length))];
  };

  const boxOf = ({ left, top, node }) => ({ left, top, width: node.offsetWidth, height: node.offsetHeight });
  const isHidden = (tie, { left, top, width, height }) => tie != null && d3.range(0.05, 1, 0.1).some((t) => {
    const [x, y] = [0, 1].map((axis) => (1 - t) ** 2 * tie[0][axis] + 2 * t * (1 - t) * tie[1][axis] + t ** 2 * tie[2][axis]);
    return x > left && x < left + width && y > top && y < top + height;
  });

  const drawTies = () => {
    const tied = open.map((item) => ({ item, at: tpm.dotAt(item.key) })).filter(({ at }) => at && at[1] > 64 && at[1] < window.innerHeight);
    ties.selectAll('g').data(tied, ({ item }) => item.key).join((enter) => {
      const group = enter.append('g').attr('class', 'tpm-fade');
      for (const name of ['tpm-tie-edge', 'tpm-tie']) {
        group.append('path').attr('class', name);
        group.append('circle').attr('class', `${name} tpm-tie-ring`).attr('r', tieRadius);
      }
      group.append('circle').attr('class', 'tpm-tie-plug').attr('r', 5);
      return group;
    }).style('--accent', ({ item }) => tpm.color(item.plan))
      .classed('is-active', ({ item }) => item.node.matches(':hover'))
      .each(function place({ item, at }) {
        const group = d3.select(this);
        group.selectAll('.tpm-tie-ring').attr('cx', at[0]).attr('cy', at[1]);
        const tie = sheet.matches ? null : tieOf(boxOf(item), at);
        group.selectAll('path').attr('d', tie && `M${tie[0]}Q${tie[1]} ${tie[2]}`);
        group.select('.tpm-tie-plug').style('display', tie ? null : 'none').attr('transform', tie && `translate(${tie[0]})`);
      });
    tieFrame = open.length ? window.requestAnimationFrame(drawTies) : null;
  };

  const raise = (item) => {
    if (open.at(-1) === item) return;
    open = [...open.filter((other) => other !== item), item];
    open.forEach((other, i) => { other.node.style.zIndex = i; });
  };

  const close = (item) => {
    if (!open.includes(item)) return;
    open = open.filter((other) => other !== item);
    const { node, opener } = item;
    if (node.contains(document.activeElement)) (opener?.isConnected ? opener : document.querySelector('.tpm-chart')).focus({ preventScroll: true });
    tpm.hoverModel(null);
    if (!tpm.isMotionOk()) {
      node.remove();
      return;
    }
    node.inert = true;
    node.classList.add('is-closing');
    window.setTimeout(() => node.remove(), 180);
  };

  const place = (item, point) => {
    const { offsetWidth: width, offsetHeight: height } = item.node;
    const others = open.filter((other) => other !== item);
    if (home && !others.length) {
      moveTo(item, home.left, home.top);
    } else {
      const cards = others.map((other) => {
        const box = boxOf(other);
        const at = tpm.dotAt(other.key);
        return { box, tie: at && tieOf(box, at) };
      });
      const taken = [{ box: document.querySelector('.tpm-rail').getBoundingClientRect(), weight: 1 / 4000 }, ...cards.map(({ box }) => ({ box, weight: 1 / 500 }))];
      const dots = tpm.dotPoints();
      const right = document.documentElement.clientWidth - width - 8;
      const bottom = Math.max(64, window.innerHeight - height - 8);
      const spots = d3.cross([...d3.range(8, right, 24), right], [...d3.range(64, bottom, 24), bottom]);
      const covered = ([left, top]) => {
        const box = { left, top, width, height };
        const tie = tieOf(box, [point.x, point.y]);
        const tangles = cards.filter((card) => isHidden(tie, card.box) || isHidden(card.tie, box)).length;
        const overlap = d3.sum(taken, ({ box: other, weight }) => weight * tpm.overlap(box, other));
        const isOnPoint = point.x > left - 8 && point.x < left + width + 8 && point.y > top - 8 && point.y < top + height + 8;
        const distance = Math.hypot(left + width / 2 - point.x, top + height / 2 - point.y);
        return overlap + tangles * 60 + (isOnPoint ? 40 : 0) + distance / 60 + tpm.crowding(dots, box, [point.x, point.y]);
      };
      moveTo(item, ...d3.least(spots, covered));
    }
    item.node.style.transformOrigin = `${point.x - item.left}px ${point.y - item.top}px`;
  };

  const attachDrag = (item, bar) => {
    let start = null;
    let pull = 0;
    bar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button')) return;
      start = { x: event.clientX, y: event.clientY, left: item.left, top: item.top };
      pull = 0;
      bar.setPointerCapture(event.pointerId);
      item.node.classList.add('is-dragging');
    });
    bar.addEventListener('pointermove', (event) => {
      if (!start) return;
      if (!sheet.matches) {
        moveTo(item, start.left + event.clientX - start.x, start.top + event.clientY - start.y);
        home = { left: item.left, top: item.top };
        return;
      }
      const wasPast = pull > 80;
      pull = Math.max(0, event.clientY - start.y);
      if (pull > 80 !== wasPast) haptics.play('edge', 0.6);
      item.node.style.translate = `0 ${pull}px`;
    });
    const release = () => {
      if (!start) return;
      start = null;
      item.node.classList.remove('is-dragging');
      if (pull > 80) close(item);
      else item.node.style.translate = '';
      pull = 0;
    };
    bar.addEventListener('pointerup', release);
    bar.addEventListener('pointercancel', release);
  };

  const figure = (value, name) => {
    const node = h('div');
    node.append(h('b', null, value), h('span', null, name));
    return node;
  };

  const fill = (item) => {
    const f = tpm.fmt;
    const rows = setupsOf(item.model);
    const plans = tpm.planOrder.filter((plan) => rows.some((row) => row.plan === plan));
    if (!plans.includes(item.plan)) item.plan = d3.greatest(rows, (row) => row.tasks_per_month).plan;
    const efforts = rows.filter((row) => row.plan === item.plan).sort((a, b) => tpm.rank(a.effort) - tpm.rank(b.effort));
    const picked = efforts.find((row) => row.effort === item.effort) ?? d3.greatest(efforts, (row) => row.tasks_per_month);
    item.effort = picked.effort;
    item.key = picked.key;
    item.node.style.setProperty('--accent', tpm.color(item.plan));
    item.subtitle.textContent = `${picked.effort} on ${item.plan}, ${d3.format('$.2~f')(picked.fee_usd)}/mo`;

    const parts = [];
    if (plans.length > 1) {
      const tabs = h('div', 'tpm-window-plans');
      tabs.append(...plans.map((plan) => {
        const button = h('button', 'tpm-chip', plan);
        button.type = 'button';
        button.dataset.plan = plan;
        button.style.setProperty('--accent', tpm.color(plan));
        button.setAttribute('aria-pressed', String(plan === item.plan));
        button.addEventListener('click', () => {
          item.plan = plan;
          fill(item);
          item.body.querySelector(`.tpm-chip[data-plan="${CSS.escape(plan)}"]`).focus({ preventScroll: true });
        });
        return button;
      }));
      parts.push(tabs);
    }

    const figures = h('div', 'tpm-tip-figures');
    figures.append(
      figure(f.tasks(tpm.tasks(picked)) + (picked.is_usage_estimated ? '†' : ''), `tasks a ${tpm.period}`),
      figure(money(picked.cost_per_task), 'per task'),
      figure(picked.index == null ? '–' : f.dec(picked.index), 'index'),
    );
    parts.push(figures);

    const columns = [
      ['Index', 'index', f.dec], ['Arena', 'agent_arena', f.int], ['Vals', 'vals_index', f.pct],
    ].filter(([, field]) => efforts.some((row) => row[field] != null));
    const most = d3.max(efforts, tpm.tasks);
    const table = h('div', 'tpm-window-efforts');
    table.style.setProperty('--columns', columns.length);
    const head = h('div', 'tpm-window-row');
    head.append(...['Effort', 'Tasks', '$ / task', ...columns.map(([name]) => name)].map((name) => h('span', null, name)));
    table.append(head, ...efforts.map((row) => {
      const line = h('button', 'tpm-window-row');
      line.type = 'button';
      line.dataset.effort = row.effort;
      line.setAttribute('aria-pressed', String(row === picked));
      line.style.setProperty('--fill', tpm.tasks(row) / most);
      line.append(
        h('span', null, `${row.effort}${row.is_estimated ? '*' : ''}`),
        h('span', null, f.tasks(tpm.tasks(row))),
        h('span', null, money(row.cost_per_task)),
        ...columns.map(([, field, format]) => h('span', null, row[field] == null ? '–' : format(row[field]))),
      );
      line.addEventListener('click', () => {
        item.effort = row.effort;
        fill(item);
        item.body.querySelector(`[data-effort="${CSS.escape(row.effort)}"]`).focus({ preventScroll: true });
      });
      return line;
    }));
    parts.push(table);

    const facts = h('dl');
    for (const [name, value] of [
      ['Allowance', `$${f.int(picked.allowance_usd)} a month`],
      ['Capped week', picked.tasks_per_week_max == null ? 'unknown' : `${f.tasks(picked.tasks_per_week_max)} tasks`],
      ['Cost range', picked.cost_basis === 'blend' ? `${money(picked.cost_low)} to ${money(picked.cost_high)}` : 'one source'],
    ]) facts.append(h('dt', null, name), h('dd', null, value));
    parts.push(facts, h('p', 'tpm-window-note', `${picked.allowance_note}.`));
    item.body.replaceChildren(...parts);
  };

  const build = (model) => {
    const lab = tpm.lab(model);
    const node = h('section', 'tpm-window');
    node.tabIndex = -1;
    node.dataset.model = model;
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', model);
    const bar = h('header', 'tpm-window-bar');
    const badge = h('span', 'tpm-lab', lab.letter);
    badge.style.background = lab.color;
    badge.title = lab.name;
    const titles = h('div');
    const subtitle = h('p');
    titles.append(h('h2', null, model), subtitle);
    const shut = h('button', 'tpm-window-close', '×');
    shut.type = 'button';
    shut.setAttribute('aria-label', `Close ${model}`);
    bar.append(badge, titles, shut);
    const body = h('div', 'tpm-window-body');
    node.append(bar, body);
    const item = { model, node, body, subtitle, left: 0, top: 0 };
    shut.addEventListener('click', () => close(item));
    node.addEventListener('pointerdown', () => raise(item), true);
    attachDrag(item, bar);
    return item;
  };

  tpm.openPanel = (row, opener, point) => {
    if (sheet.matches) for (const other of open) if (other.model !== row.model) close(other);
    const known = open.find((item) => item.model === row.model);
    const item = known ?? build(row.model);
    Object.assign(item, { plan: row.plan, effort: row.effort, opener });
    fill(item);
    if (known) {
      raise(item);
      item.node.classList.remove('is-nudged');
      void item.node.offsetWidth;
      item.node.classList.add('is-nudged');
    } else {
      if (open.length === mostOpen) close(open[0]);
      layer.append(item.node);
      open.push(item);
      item.node.style.zIndex = open.length;
      const box = opener?.getBoundingClientRect();
      place(item, point ?? (box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 }));
    }
    item.node.focus({ preventScroll: true });
    tieFrame ??= window.requestAnimationFrame(drawTies);
  };

  dash.draw('windows', () => {
    for (const item of [...open]) {
      if (setupsOf(item.model).length) fill(item);
      else close(item);
    }
  });

  tpm.closeWindow = () => {
    if (!open.length) return false;
    close(open.find((item) => item.node.contains(document.activeElement)) ?? open.at(-1));
    return true;
  };

  let isClickSpent = false;
  document.addEventListener('pointerdown', (event) => {
    isClickSpent = sheet.matches && open.length > 0 && !layer.contains(event.target);
    if (isClickSpent) for (const item of [...open]) close(item);
  }, true);
  document.addEventListener('click', (event) => {
    if (!isClickSpent) return;
    isClickSpent = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);

  window.addEventListener('resize', () => {
    if (sheet.matches) for (const item of open.slice(0, -1)) close(item);
    for (const item of open) moveTo(item, item.left, item.top);
  });
})();

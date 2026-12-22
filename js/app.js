window.tpm = {
  planOrder: ['Claude Pro', 'Google AI Pro', 'ChatGPT Plus', 'GLM Coding Lite', 'MiniMax Token Plus', 'OpenCode Go', 'OpenKodo Lite', 'OpenKodo Go', 'OpenKodo Pro', 'OpenDesign Go', 'OpenDesign Go Plus', 'Qwen Token Standard', 'Kimi Plus', 'Claude Max 5x', 'ChatGPT Pro 100', 'OpenDesign Go Pro', 'Google AI Ultra 5x', 'GLM Coding Pro', 'Kimi Code Max', 'Command Code GOAT', 'Command Code Max 10x', 'Claude Ultra', 'ChatGPT Pro 200', 'OpenDesign Go Max', 'Google AI Ultra 20x', 'GLM Coding Max', 'Kimi Ultra'],
  brandColors: {
    'Claude Pro': '#d97757',
    'Claude Max 5x': '#d97757',
    'Claude Ultra': '#d97757',
    'ChatGPT Plus': 'var(--color-fg)',
    'ChatGPT Pro 100': 'var(--color-fg)',
    'ChatGPT Pro 200': 'var(--color-fg)',
    'Google AI Pro': '#4285f4',
    'Google AI Ultra 5x': '#4285f4',
    'Google AI Ultra 20x': '#4285f4',
    'GLM Coding Lite': '#10b981',
    'GLM Coding Pro': '#10b981',
    'GLM Coding Max': '#10b981',
    'Kimi Plus': '#1fb6e8',
    'Kimi Code Max': '#1fb6e8',
    'Kimi Ultra': '#1fb6e8',
    'MiniMax Token Plus': '#f23f5d',
    'Qwen Token Standard': '#7c6cf0',
    'Command Code Max 10x': '#7f8796',
    'OpenKodo Lite': '#d9f99d',
    'OpenKodo Go': '#bef264',
    'OpenKodo Pro': '#a3e635',
    'OpenDesign Go': '#d8c7ff',
    'OpenDesign Go Plus': '#c29dff',
    'OpenDesign Go Pro': '#a578ff',
    'OpenDesign Go Max': '#8b5cf6',
  },
  color(plan) {
    const brand = window.tpm.brandColors[plan];
    if (brand) return brand;
    const r = dash.data('tasks');
    const { tier } = window.tpm;
    let cache = window.tpm.colorCache;
    if (!cache || cache.tier !== tier || cache.data !== r.data) {
      cache = { tier, data: r.data, plans: window.tpm.planOrder.filter((p) => r.status === 'ok' && r.data.some((row) => row.plan === p && window.tpm.tierOf(row.fee_usd) === tier)) };
      window.tpm.colorCache = cache;
    }
    const { plans } = cache;
    const palette = d3.schemeTableau10;
    const i = plans.indexOf(plan);
    return palette[(i < 0 ? plans.length : i) % palette.length];
  },
  tier: '20',
  tierOf: (fee) => (fee < 15 ? '10' : fee < 50 ? '20' : fee < 125 ? '100' : '200'),
  period: 'week',
  source: 'all',
  sourceCache: null,
  sourceLabels: { all: 'All (merged)', wokey: 'Wokey', mypriors: 'mypriors subsidies', modeldial: 'ModelDial' },
  tasks: (row) => (window.tpm.period === 'week' ? row.tasks_per_week : row.tasks_per_month),
  rows() {
    const r = dash.data('tasks');
    return r.status === 'ok' ? r.data.filter((row) => window.tpm.tierOf(row.fee_usd) === window.tpm.tier) : null;
  },
  sourceRows() {
    const r = dash.data('tasks');
    if (r.status !== 'ok') return null;
    const source = window.tpm.source;
    if (source === 'all') return r.data;
    const cache = window.tpm.sourceCache;
    if (cache && cache.source === source && cache.data === r.data) return cache.rows;
    const rows = [];
    for (const row of r.data) {
      const allowance = row[`allowance_${source}`];
      if (allowance == null) continue;
      const tasks = allowance / row.cost_per_task;
      const share = row.max_week_share;
      rows.push({
        ...row,
        allowance_usd: allowance,
        allowance_note: row[`note_${source}`],
        is_usage_estimated: row[`estimated_${source}`],
        tasks_per_month: Math.round(tasks * 100) / 100,
        tasks_per_week: Math.round((tasks * 12) / 52 * 10) / 10,
        tasks_per_week_max: share == null ? null : Math.round(tasks * share * 10) / 10,
        tasks_per_fee_usd: Math.round((tasks / row.fee_usd) * 10) / 10,
      });
    }
    window.tpm.sourceCache = { source, data: r.data, rows };
    return rows;
  },
  label: (row) => `${row.model} ${row.effort}${row.is_estimated ? '*' : ''}${row.is_usage_estimated ? '†' : ''}`,
  fmt: { int: d3.format(','), usd: d3.format('$,.4~f'), dec: d3.format(',.1f'), rate: (value) => d3.format(value < 1 ? '.1~g' : ',.1f')(value), pct: (value) => `${d3.format('.1~f')(value)}%`, tasks: (value) => (value < 10 ? d3.format(',.1~f')(value) : d3.format(',.0f')(value)) },
  failed(el) {
    const r = dash.data('tasks');
    if (r.status === 'error') {
      const msg = document.createElement('p');
      msg.className = 'tpm-msg';
      msg.textContent = 'The export failed to load.';
      el.replaceChildren(msg);
    } else {
      el.replaceChildren();
    }
  },
};

dash.draw('last-updated', (el) => {
  const r = dash.data('tasks');
  if (r.status !== 'ok' || !r.updated) {
    el.textContent = '';
    return;
  }
  const date = new Date(`${r.updated}T00:00:00Z`);
  el.textContent = `Updated ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date)}`;
});

window.tpm.setTier = (tier) => {
  window.tpm.tier = tier;
  for (const button of document.querySelectorAll('.tpm-tabs button')) button.setAttribute('aria-selected', String(button.dataset.tier === tier));
  window.tpm.movePills();
};

for (const button of document.querySelectorAll('.tpm-tabs button')) button.addEventListener('click', () => window.tpm.setTier(button.dataset.tier));

const sourceSelect = document.querySelector('#source');
if (sourceSelect) {
  sourceSelect.value = window.tpm.source;
  sourceSelect.addEventListener('change', () => {
    window.tpm.source = sourceSelect.value;
    window.tpm.refresh();
  });
}

dash.draw('plans-body', (el) => {
  const r = dash.data('tasks');
  if (r.status !== 'ok') {
    el.replaceChildren();
    return;
  }
  const plans = window.tpm.plans();
  const highest = d3.max(plans, (p) => p.high);
  el.replaceChildren(...plans.map((p) => {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(p.plan);
    for (const [i, [v, cls]] of [[p.plan, ''], [d3.format('$.2~f')(p.fee_usd), 'num'], [p.allowance_week, 'num'], [p.allowance, 'num'], [p.basis, 'note']].entries()) {
      const td = document.createElement('td');
      if (cls) td.className = cls;
      if (i === 0) td.dataset.plan = p.plan;
      td.textContent = v;
      if (i === 3) {
        const meter = document.createElement('i');
        meter.className = 'tpm-meter';
        meter.style.setProperty('--fill', p.high / highest);
        meter.style.setProperty('--accent', window.tpm.color(p.plan));
        td.append(meter);
      }
      tr.append(td);
    }
    return tr;
  }));
});

dash.draw('table-body', (el) => {
  const rows = window.tpm.rows(undefined, 'keys');
  if (!rows) {
    el.replaceChildren();
    return;
  }
  const f = window.tpm.fmt;
  const sorted = [...rows].sort((a, b) => b.tasks_per_week - a.tasks_per_week);
  el.replaceChildren(...sorted.map((row) => {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(row.key);
    tr.tabIndex = 0;
    const isOff = window.tpm.filter.keys.has(row.key);
    tr.classList.toggle('is-off', isOff);
    const pick = document.createElement('td');
    pick.className = 'pick';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = row.key;
    box.checked = !isOff;
    box.setAttribute('aria-label', `Show ${window.tpm.label(row)} on ${row.plan}`);
    pick.append(box);
    tr.append(pick);
    const cells = [
      [row.plan, ''],
      [`${row.model}${row.is_usage_estimated ? ' †' : ''}`, ''],
      [`${row.effort}${row.is_estimated ? '*' : ''}`, row.is_estimated ? 'tpm-est' : ''],
      [row.index == null ? '–' : f.dec(row.index), 'num'],
      [row.agent_arena == null ? '' : f.int(row.agent_arena), 'num'],
      [row.vals_index == null ? '' : f.pct(row.vals_index), 'num'],
      [row.arena_cost == null ? '' : f.usd(row.arena_cost), 'num'],
      [f.usd(row.cost_per_task), 'num'],
      [f.tasks(row.tasks_per_week), 'num'],
      [row.tasks_per_week_max == null ? '' : f.tasks(row.tasks_per_week_max), 'num'],
      [f.tasks(row.tasks_per_month), 'num'],
      [f.rate(row.tasks_per_month / row.fee_usd), 'num'],
      [`$${f.int(row.allowance_usd)}`, 'num'],
    ];
    cells.forEach(([v, cls], i) => {
      const td = document.createElement('td');
      if (cls) td.className = cls;
      if (i === 0) td.dataset.plan = row.plan;
      if (i === 1) td.dataset.model = row.model;
      td.textContent = v;
      tr.append(td);
    });
    return tr;
  }));
});

window.tpm.filter = { efforts: new Set(), models: new Set(), plans: new Set(), variants: new Set(), keys: new Set(), flags: new Set() };
window.tpm.tierRows = (tier = window.tpm.tier) => {
  const rows = window.tpm.sourceRows();
  return rows ? rows.filter((row) => window.tpm.tierOf(row.fee_usd) === tier) : null;
};
window.tpm.rows = (tier = window.tpm.tier, skip = null) => {
  const rows = tier === 'every' ? window.tpm.sourceRows() : window.tpm.tierRows(tier);
  if (!rows) return null;
  const { efforts, models, plans, variants, keys, flags } = window.tpm.filter;
  return rows.filter((row) => (efforts.size === 0 || efforts.has(row.effort))
    && !models.has(row.model)
    && (skip === 'plans' || !plans.has(row.plan))
    && !variants.has(`${row.model}|${row.effort}`)
    && (skip === 'keys' || !keys.has(row.key))
    && !(flags.has('usage') && row.is_usage_estimated)
    && !(flags.has('effort') && row.is_estimated)
    && !(flags.has('open') && !row.open_weights));
};
window.tpm.cutoff = (field, tier) => {
  const start = (rows, share) => d3.quantile(rows ?? [], 1 - share, (row) => row[field]);
  const own = start(window.tpm.rows(tier), 1 / 4);
  if (own == null) return null;
  const step = field === 'agent_arena' ? 10 : 1;
  return Math.floor(Math.min(own, start(window.tpm.rows('every'), 1 / 3)) / step) * step;
};
window.tpm.best = (field = window.tpm.view.measure, tier = window.tpm.tier, floor = window.tpm.floor()) => {
  if (floor == null) return null;
  return d3.greatest((window.tpm.rows(tier) ?? []).filter((row) => row[field] != null && row[field] >= floor), (row) => row.tasks_per_month);
};
window.tpm.plans = () => {
  const byPlan = new Map();
  for (const row of window.tpm.rows() ?? []) {
    const plan = byPlan.get(row.plan) ?? { plan: row.plan, fee_usd: row.fee_usd, low: Infinity, high: -Infinity, notes: new Set() };
    plan.low = Math.min(plan.low, row.allowance_usd);
    plan.high = Math.max(plan.high, row.allowance_usd);
    plan.notes.add(row.allowance_note);
    byPlan.set(row.plan, plan);
  }
  return [...byPlan.values()]
    .sort((a, b) => b.high - a.high)
    .map((p) => {
      const week = (value) => `$${d3.format(',.0f')((value * 12) / 52)}`;
      const month = (value) => `$${d3.format(',.0f')(value)}`;
      return { plan: p.plan, high: p.high, fee_usd: p.fee_usd, allowance_week: p.low === p.high ? week(p.low) : `${week(p.low)}–${week(p.high)}`, allowance: p.low === p.high ? month(p.low) : `${month(p.low)}–${month(p.high)}`, basis: [...p.notes].join('; ') };
    });
};
window.tpm.emptyText = (floor) => {
  const rows = window.tpm.rows();
  const { measure } = window.tpm.view;
  const scored = rows.filter((row) => row[measure] != null);
  if (!rows.length) return 'No setups match the filters.';
  if (!scored.length) return 'None of these setups has a score on this measure.';
  if (floor != null && !scored.some((row) => row[measure] >= floor)) return `None of these setups scores ${window.tpm.fmt.int(floor)} or more.`;
  return 'None of these setups has a known weekly cap.';
};
window.tpm.empty = (el, floor) => {
  const msg = document.createElement('p');
  msg.className = 'tpm-sub';
  msg.textContent = window.tpm.emptyText(floor);
  el.replaceChildren(msg);
};
window.tpm.names = [
  'answer', 'scatter', 'rail', 'bars', 'plans-body', 'table-body', 'filter-status', 'effort-chips', 'model-list', 'model-summary', 'plan-list', 'plan-summary', 'flag-chips',
  'menus', 'skyline', 'windows',
];
window.tpm.refresh = () => {
  for (const name of window.tpm.names) dash.draw(name);
};
window.tpm.refreshTier = () => {
  const late = ['bars', 'plans-body', 'table-body'];
  for (const name of window.tpm.names) if (!late.includes(name)) dash.draw(name);
  window.requestAnimationFrame(() => {
    for (const name of late) dash.draw(name);
  });
};
document.querySelector('#model-list').addEventListener('change', (event) => {
  const { models } = window.tpm.filter;
  if (event.target.checked) models.delete(event.target.value);
  else models.add(event.target.value);
  window.tpm.refresh();
});
window.tpm.lab = (model) => {
  const labs = [
    [/^(claude|fable|haiku|sonnet|opus)/i, 'Anthropic', 'A', '#d97757'],
    [/^gpt/i, 'OpenAI', 'O', 'var(--color-fg)'],
    [/^gemini/i, 'Google', 'G', '#4285f4'],
    [/^deepseek/i, 'DeepSeek', 'D', '#4d6bfe'],
    [/^glm/i, 'Z.ai', 'Z', '#10b981'],
    [/^kimi/i, 'Moonshot', 'K', '#1fb6e8'],
    [/^minimax/i, 'MiniMax', 'M', '#f23f5d'],
    [/^qwen/i, 'Alibaba', 'Q', '#7c6cf0'],
    [/^hy/i, 'Tencent', 'T', '#0052d9'],
  ];
  const [, name, letter, color] = labs.find(([pattern]) => pattern.test(model)) ?? [null, 'Other', '?', '#6b7280'];
  return { name, letter, color };
};
document.addEventListener('toggle', (event) => {
  const picker = event.target;
  if (!picker.classList?.contains('tpm-models')) return;
  if (!picker.open) {
    const search = picker.querySelector('#model-search');
    if (search?.value) {
      search.value = '';
      dash.draw('model-list');
    }
    return;
  }
  const panel = picker.querySelector('.tpm-model-panel');
  panel.style.left = '0px';
  const overflow = panel.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
  if (overflow > 0) panel.style.left = `-${overflow}px`;
}, true);
const setShownModels = (isOn, lab) => {
  const { models } = window.tpm.filter;
  for (const label of document.querySelectorAll('#model-list label:not([hidden])')) {
    if (lab && label.dataset.lab !== lab) continue;
    const model = label.querySelector('input').value;
    if (isOn) models.delete(model);
    else models.add(model);
  }
  window.tpm.refresh();
};
document.querySelector('#model-all').addEventListener('click', () => setShownModels(true));
document.querySelector('#model-list').addEventListener('click', (event) => {
  const button = event.target.closest('.tpm-lab-all');
  if (button) setShownModels(button.textContent === 'all', button.parentElement.dataset.lab);
});
document.querySelector('#model-clear').addEventListener('click', () => setShownModels(false));
document.addEventListener('click', (event) => {
  for (const picker of document.querySelectorAll('.tpm-models[open]')) if (!picker.contains(event.target)) picker.open = false;
});
window.tpm.closePickers = () => {
  const picker = document.querySelector('.tpm-models[open]');
  if (!picker) return false;
  picker.open = false;
  picker.querySelector('summary').focus({ preventScroll: true });
  return true;
};
document.querySelector('#filter-reset').addEventListener('click', () => {
  for (const set of Object.values(window.tpm.filter)) set.clear();
  window.tpm.refresh();
});
document.querySelector('#plan-list').addEventListener('change', (event) => {
  const { plans } = window.tpm.filter;
  if (event.target.checked) plans.delete(event.target.value);
  else plans.add(event.target.value);
  window.tpm.refresh();
});
document.querySelector('#plan-all').addEventListener('click', () => {
  window.tpm.filter.plans.clear();
  window.tpm.refresh();
});
document.querySelector('#plan-none').addEventListener('click', () => {
  for (const row of window.tpm.tierRows() ?? []) window.tpm.filter.plans.add(row.plan);
  window.tpm.refresh();
});
document.querySelector('#table tbody').addEventListener('change', (event) => {
  const box = event.target;
  if (box.type !== 'checkbox') return;
  const { keys } = window.tpm.filter;
  if (box.checked) keys.delete(box.value);
  else keys.add(box.value);
  window.tpm.refresh();
  document.querySelector(`#table input[value="${CSS.escape(box.value)}"]`)?.focus({ preventScroll: true });
});
window.tpm.quantity = () => ({
  average: { name: `tasks per ${window.tpm.period}`, value: window.tpm.tasks, format: window.tpm.fmt.tasks },
  capped: { name: 'tasks in a capped week', value: (row) => row.tasks_per_week_max, format: window.tpm.fmt.tasks },
  fee: { name: 'tasks per dollar of fee', value: (row) => row.tasks_per_month / row.fee_usd, format: window.tpm.fmt.rate },
}[document.querySelector('#xaxis').value]);
window.tpm.setPeriod = (period) => {
  window.tpm.period = period;
  for (const button of document.querySelectorAll('#period button')) button.setAttribute('aria-pressed', String(button.dataset.period === period));
  for (const node of document.querySelectorAll('[data-unit]')) node.hidden = node.dataset.unit !== period;
  const select = document.querySelector('#xaxis');
  const [average, capped] = select.options;
  average.text = `Tasks per ${period}`;
  capped.hidden = period === 'month';
  if (select.selectedOptions[0].hidden) select.value = average.value;
  window.tpm.movePills();
};
for (const button of document.querySelectorAll('#period button')) {
  button.addEventListener('click', () => {
    window.tpm.setPeriod(button.dataset.period);
    for (const name of ['answer', 'skyline', 'scatter', 'rail', 'bars', 'menus', 'windows']) dash.draw(name);
  });
}
for (const button of document.querySelectorAll('.tpm-tabs button')) {
  button.addEventListener('click', () => window.requestAnimationFrame(() => window.requestAnimationFrame(window.tpm.refreshTier)));
}
dash.draw('filter-status', (el) => {
  const isActive = Object.values(window.tpm.filter).some((set) => set.size > 0);
  document.querySelector('#filter-reset').hidden = !isActive;
  document.querySelector('#filters-toggle').classList.toggle('is-active', isActive);
  const source = window.tpm.source;
  const result = dash.data('tasks');
  const rows = window.tpm.tierRows();
  if (!rows) {
    el.textContent = '';
    return;
  }
  const total = result.status === 'ok' ? result.data.filter((row) => window.tpm.tierOf(row.fee_usd) === window.tpm.tier).length : rows.length;
  const sourceText = source === 'all' ? '' : `Allowances from ${window.tpm.sourceLabels[source]}: ${rows.length} of ${total} setups on this tab have a figure. `;
  if (!isActive) {
    el.textContent = sourceText.trim();
    return;
  }
  const count = window.tpm.rows().length;
  el.textContent = count === 0 ? `${sourceText}No setup matches these filters.` : `${sourceText}Showing ${count} of ${rows.length} setups.`;
});

(() => {
  const tpm = window.tpm;
  const efforts = ['none', 'minimal', 'default', 'low', 'medium', 'high', 'xhigh', 'max', 'persistent'];
  const rank = (effort) => (efforts.includes(effort) ? efforts.indexOf(effort) : efforts.length);
  const dimmed = 0.12;
  tpm.rank = rank;
  const h = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  tpm.h = h;

  tpm.view = { hover: null, modelHover: null, hoverPlan: null, frontier: true, lines: true, labels: true, lanes: false, measure: 'index', floor: null, isRankingOpen: false, pinned: new Set() };

  tpm.pinLevel = (row) => {
    const { pinned } = tpm.view;
    if (pinned.has(row.model)) return 1;
    return (tpm.rows() ?? []).some((other) => pinned.has(other.model)) ? dimmed : 1;
  };

  tpm.touchAt = -Infinity;

  tpm.isTouchContext = (event) => event.pointerType === 'touch' || performance.now() - tpm.touchAt < 1000;

  tpm.syncPins = () => {
    document.querySelector('#pin-clear').hidden = tpm.view.pinned.size === 0;
    dash.draw('scatter');
    dash.draw('bars');
  };

  tpm.togglePin = (model) => {
    const { pinned } = tpm.view;
    if (!pinned.delete(model)) pinned.add(model);
    tpm.syncPins();
  };

  document.querySelector('#pin-clear').addEventListener('click', () => {
    tpm.view.pinned.clear();
    tpm.syncPins();
  });

  tpm.longPress = (selection, modelAt) => {
    let timer = null;
    let origin = null;
    let isFired = false;
    const cancel = () => {
      window.clearTimeout(timer);
      timer = null;
    };
    selection
      .on('pointerdown.longpress', (event) => {
        if (event.pointerType !== 'touch') return;
        tpm.touchAt = performance.now();
        isFired = false;
        cancel();
        if (!event.isPrimary) return;
        origin = [event.clientX, event.clientY];
        timer = window.setTimeout(() => {
          const model = modelAt(event);
          if (!model) return;
          isFired = true;
          haptics.play('align');
          tpm.togglePin(model);
        }, 500);
      })
      .on('pointermove.longpress', (event) => {
        if (timer && Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) > 8) cancel();
      })
      .on('pointerup.longpress pointercancel.longpress pointerleave.longpress', cancel)
      .on('click.longpress', (event) => {
        if (!isFired) return;
        isFired = false;
        event.stopImmediatePropagation();
        event.preventDefault();
      }, true);
  };

  tpm.level = (row, modelHover, hoverPlan) => {
    const { hover } = tpm.view;
    if (hover) return row.model === hover.model || tpm.view.pinned.has(row.model) ? 1 : dimmed;
    if (modelHover) return row.model === modelHover || tpm.view.pinned.has(row.model) ? 1 : dimmed;
    if (hoverPlan) return row.plan === hoverPlan || tpm.view.pinned.has(row.model) ? 1 : dimmed;
    return tpm.pinLevel(row);
  };

  tpm.hoverPlan = (plan) => {
    if (tpm.view.hoverPlan === plan) return;
    tpm.view.hoverPlan = plan;
    if (plan) tpm.view.modelHover = null;
    tpm.applyFocus();
  };

  tpm.hoverModel = (model) => {
    if (tpm.view.modelHover === model) return;
    tpm.view.modelHover = model;
    if (model) tpm.view.hoverPlan = null;
    tpm.applyFocus();
  };

  document.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const plan = event.target.closest?.('[data-plan]');
    if (plan?.dataset.plan) {
      tpm.hoverPlan(plan.dataset.plan);
      return;
    }
    const el = event.target.closest?.('[data-model]');
    if (el?.dataset.model) tpm.hoverModel(el.dataset.model);
  });
  document.addEventListener('pointerout', (event) => {
    if (event.pointerType === 'touch') return;
    const plan = event.target.closest?.('[data-plan]');
    if (plan) {
      if (!plan.contains(event.relatedTarget)) tpm.hoverPlan(null);
      return;
    }
    const el = event.target.closest?.('[data-model]');
    if (!el || el.contains(event.relatedTarget)) return;
    tpm.hoverModel(null);
  });

  document.querySelector('#model-search').addEventListener('input', () => dash.draw('model-list'));

  const rowOf = (tr) => (tr?.dataset.key ? (tpm.tierRows() ?? []).find((other) => other.key === decodeURIComponent(tr.dataset.key)) : null);
  const openFromRow = (event) => {
    if (event.target.closest('td.pick')) return;
    const tr = event.target.closest('tr');
    const row = rowOf(tr);
    if (row) tpm.openPanel(row, tr);
  };
  const tableBody = document.querySelector('#table tbody');
  tableBody?.addEventListener('click', openFromRow);
  tableBody?.addEventListener('contextmenu', (event) => {
    const row = rowOf(event.target.closest('tr'));
    if (!row) return;
    event.preventDefault();
    if (!tpm.isTouchContext(event)) tpm.togglePin(row.model);
  });
  if (tableBody) tpm.longPress(d3.select(tableBody), (event) => rowOf(event.target.closest('tr'))?.model);
  tableBody?.addEventListener('keydown', (event) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.target.closest('td.pick')) return;
    event.preventDefault();
    openFromRow(event);
  });

  document.querySelector('#model-list')?.addEventListener('click', (event) => {
    const variant = event.target.closest('.tpm-variants button');
    if (variant) {
      const { variants } = tpm.filter;
      if (!variants.delete(variant.dataset.variant)) variants.add(variant.dataset.variant);
      tpm.refresh();
      return;
    }
    const info = event.target.closest('.tpm-info');
    if (!info) return;
    event.preventDefault();
    event.stopPropagation();
    const rows = (tpm.tierRows() ?? []).filter((row) => row.model === info.dataset.model);
    if (!rows.length) return;
    document.querySelector('#model-filter').open = false;
    tpm.openPanel(rows.reduce((a, b) => (b.tasks_per_month > a.tasks_per_month ? b : a)), null);
  });

  const pillGroups = [...document.querySelectorAll('.tpm-tabs, .tpm-period')];
  tpm.movePills = () => {
    for (const group of pillGroups) {
      const active = group.querySelector('button[aria-selected="true"], button[aria-pressed="true"]');
      const pill = group.querySelector('.tpm-tab-pill');
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.transform = `translateX(${active.offsetLeft}px)`;
    }
  };
  for (const group of pillGroups) group.classList.add('has-pill');
  tpm.movePills();
  window.requestAnimationFrame(() => {
    for (const group of pillGroups) group.querySelector('.tpm-tab-pill').classList.add('is-ready');
  });
  document.fonts?.ready.then(tpm.movePills);
  window.addEventListener('resize', tpm.movePills);

  dash.draw('effort-chips', (el) => {
    const result = dash.data('tasks');
    if (result.status !== 'ok') {
      el.replaceChildren();
      return;
    }
    const present = new Set(result.data.map((row) => row.effort));
    const wanted = ['all', ...efforts.filter((effort) => present.has(effort))];
    if (el.children.length !== wanted.length) {
      el.replaceChildren(...wanted.map((effort) => {
        const button = h('button', 'tpm-chip', effort === 'all' ? 'All' : effort);
        button.type = 'button';
        button.dataset.effort = effort;
        button.addEventListener('click', () => {
          const { efforts: chosen } = tpm.filter;
          if (effort === 'all') chosen.clear();
          else if (!chosen.delete(effort)) chosen.add(effort);
          tpm.refresh();
        });
        return button;
      }));
    }
    for (const chip of el.children) chip.setAttribute('aria-pressed', String(chip.dataset.effort === 'all' ? tpm.filter.efforts.size === 0 : tpm.filter.efforts.has(chip.dataset.effort)));
  });

  dash.draw('model-list', (el) => {
    const result = dash.data('tasks');
    const tierRows = tpm.tierRows();
    if (result.status !== 'ok' || !tierRows) {
      el.replaceChildren();
      return;
    }
    const { models: chosen } = tpm.filter;
    const models = [...new Set(tierRows.map((row) => row.model))]
      .sort((a, b) => tpm.lab(a).name.localeCompare(tpm.lab(b).name) || a.localeCompare(b, undefined, { numeric: true }));
    const effortsOf = new Map(models.map((model) => [model, [...new Set(tierRows.filter((row) => row.model === model).map((row) => row.effort))].sort((a, b) => rank(a) - rank(b))]));
    const key = models.map((model) => `${model}:${effortsOf.get(model).join(',')}`).join('|');
    const scrollTop = el.scrollTop;
    if (el.children.length === 0 || el.dataset.key !== key) {
      el.dataset.key = key;
      el.replaceChildren(...models.flatMap((model, index) => {
        const lab = tpm.lab(model);
        const label = h('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = model;
        const badge = h('span', 'tpm-lab', lab.letter);
        badge.title = lab.name;
        badge.style.background = lab.color;
        const info = h('button', 'tpm-info', 'i');
        info.type = 'button';
        info.dataset.model = model;
        info.setAttribute('aria-label', `Details for ${model}`);
        label.dataset.search = `${model} ${lab.name}`.toLowerCase();
        label.dataset.lab = lab.name;
        label.dataset.model = model;
        label.append(box, badge, h('span', 'tpm-model-name', model), info);
        const variants = h('div', 'tpm-variants');
        variants.dataset.model = model;
        variants.setAttribute('role', 'group');
        variants.setAttribute('aria-label', `${model} effort levels`);
        variants.append(...effortsOf.get(model).map((effort) => {
          const chip = h('button', 'tpm-chip', effort);
          chip.type = 'button';
          chip.dataset.variant = `${model}|${effort}`;
          return chip;
        }));
        if (index > 0 && tpm.lab(models[index - 1]).name === lab.name) return [label, variants];
        const heading = h('div', 'tpm-lab-head');
        heading.dataset.lab = lab.name;
        const headBadge = h('span', 'tpm-lab', lab.letter);
        headBadge.style.background = lab.color;
        headBadge.title = lab.name;
        const all = h('button', 'tpm-chip tpm-lab-all');
        all.type = 'button';
        heading.append(headBadge, document.createTextNode(lab.name), all);
        return [heading, label, variants];
      }));
    }
    el.scrollTop = scrollTop;
    const query = document.querySelector('#model-search')?.value.trim().toLowerCase() ?? '';
    const labels = [...el.querySelectorAll('label')];
    for (const label of labels) {
      label.querySelector('input').checked = !chosen.has(label.querySelector('input').value);
      label.hidden = !label.dataset.search.includes(query);
    }
    for (const group of el.querySelectorAll('.tpm-variants')) {
      group.hidden = el.querySelector(`label input[value="${CSS.escape(group.dataset.model)}"]`).closest('label').hidden;
      for (const chip of group.children) chip.setAttribute('aria-pressed', String(!tpm.filter.variants.has(chip.dataset.variant)));
    }
    for (const heading of el.querySelectorAll('.tpm-lab-head')) {
      const shown = labels.filter((label) => !label.hidden && label.dataset.lab === heading.dataset.lab);
      heading.hidden = shown.length === 0;
      const isAll = shown.length > 0 && shown.every((label) => !chosen.has(label.querySelector('input').value));
      const button = heading.querySelector('button');
      button.textContent = isAll ? 'none' : 'all';
    }
  });

  const chart = document.querySelector('.tpm-chart');
  let drawnWidth = chart.clientWidth;
  let resizeTimer = null;
  new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (chart.clientWidth === drawnWidth) return;
      drawnWidth = chart.clientWidth;
      dash.draw('scatter');
    }, 150);
  }).observe(document.querySelector('.tpm-shell'));

  const hintShell = document.querySelector('.tpm-shell');
  const hints = [...document.querySelectorAll('.tpm-hint')].map((hint) => {
    const button = hint.querySelector('.tpm-info');
    return { hint, button, pop: document.getElementById(button.getAttribute('aria-controls')), timer: null };
  });
  hintShell.append(...hints.map((item) => item.pop));
  const isHintOpen = (item) => !item.pop.hidden;
  const setHint = (item, isOpen) => {
    window.clearTimeout(item.timer);
    item.button.setAttribute('aria-expanded', String(isOpen));
    item.pop.hidden = !isOpen;
    if (!isOpen) {
      item.hint.classList.remove('is-pinned');
      return;
    }
    tpm.clearFocus?.();
    item.pop.style.cssText = 'left: 0; top: 0';
    const shell = hintShell.getBoundingClientRect();
    const box = item.button.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = item.pop;
    const limit = document.documentElement.clientWidth - 16;
    const left = Math.max(12, Math.min(box.left, limit - offsetWidth));
    const room = { above: box.top - 14, below: window.innerHeight - box.bottom - 14 };
    const isAbove = offsetHeight > room.below && room.above > room.below;
    const height = Math.min(offsetHeight, isAbove ? room.above : room.below);
    item.pop.style.maxHeight = `${height}px`;
    item.pop.style.left = `${left - shell.left}px`;
    item.pop.style.top = `${(isAbove ? box.top - height - 6 : box.bottom + 6) - shell.top}px`;
  };
  const scheduleClose = (item) => {
    window.clearTimeout(item.timer);
    item.timer = window.setTimeout(() => {
      if (!item.hint.classList.contains('is-pinned') && !item.hint.contains(document.activeElement)) setHint(item, false);
    }, 120);
  };
  tpm.closeHints = () => {
    const shown = hints.filter(isHintOpen);
    for (const item of shown) setHint(item, false);
    return shown.length > 0;
  };
  for (const item of hints) {
    const { hint, button, pop } = item;
    for (const node of [hint, pop]) {
      node.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'touch') return;
        window.clearTimeout(item.timer);
        if (!isHintOpen(item)) setHint(item, true);
      });
      node.addEventListener('pointerleave', (event) => {
        if (event.pointerType !== 'touch') scheduleClose(item);
      });
    }
    hint.addEventListener('focusin', () => {
      if (!isHintOpen(item)) setHint(item, true);
    });
    hint.addEventListener('focusout', (event) => {
      if (!hint.contains(event.relatedTarget) && !hint.classList.contains('is-pinned')) setHint(item, false);
    });
    button.addEventListener('click', () => {
      if (hint.classList.contains('is-pinned')) {
        setHint(item, false);
        return;
      }
      setHint(item, true);
      hint.classList.add('is-pinned');
    });
  }
  document.addEventListener('pointerdown', (event) => {
    for (const item of hints) if (isHintOpen(item) && !item.hint.contains(event.target) && !item.pop.contains(event.target)) setHint(item, false);
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const close of [tpm.closeHints, tpm.closePickers, tpm.closeWindow, tpm.collapseChart]) if (close()) return;
  });

  dash.draw('plan-list', (el) => {
    const tierRows = tpm.tierRows();
    if (!tierRows) {
      el.replaceChildren();
      return;
    }
    const plans = tpm.planOrder.filter((plan) => tierRows.some((row) => row.plan === plan));
    if (el.dataset.key !== plans.join('|')) {
      el.dataset.key = plans.join('|');
      el.replaceChildren(...plans.map((plan) => {
        const label = h('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = plan;
        label.dataset.plan = plan;
        const swatch = h('span', 'tpm-swatch');
        swatch.style.background = tpm.color(plan);
        const fee = tierRows.find((row) => row.plan === plan).fee_usd;
        label.append(box, swatch, h('span', 'tpm-model-name', plan), h('span', 'tpm-plan-fee', d3.format('$.2~f')(fee)));
        return label;
      }));
    }
    for (const box of el.querySelectorAll('input')) box.checked = !tpm.filter.plans.has(box.value);
  });

  dash.draw('plan-summary', (el) => {
    const plans = new Set((tpm.tierRows() ?? []).map((row) => row.plan));
    const shown = [...plans].filter((plan) => !tpm.filter.plans.has(plan));
    el.textContent = `${shown.length === plans.size ? 'All plans' : shown.length <= 2 && shown.length > 0 ? shown.join(', ') : `${shown.length} of ${plans.size} plans`} ▾`;
  });

  dash.draw('flag-chips', (el) => {
    const flags = [['usage', 'Estimated allowances †'], ['effort', 'Estimated efforts *'], ['open', 'Open weights only']];
    if (!el.children.length) {
      el.replaceChildren(...flags.map(([flag, text]) => {
        const chip = h('label', 'tpm-chip tpm-switch', text);
        const box = h('input');
        box.type = 'checkbox';
        box.setAttribute('switch', '');
        chip.prepend(box);
        chip.dataset.flag = flag;
        box.addEventListener('change', () => {
          const { flags: chosen } = tpm.filter;
          if (!chosen.delete(flag)) chosen.add(flag);
          tpm.refresh();
        });
        return chip;
      }));
    }
    for (const chip of el.children) {
      const isSet = tpm.filter.flags.has(chip.dataset.flag);
      chip.querySelector('input').checked = chip.dataset.flag === 'open' ? isSet : !isSet;
    }
  });

  dash.draw('model-summary', (el) => {
    const models = new Set((tpm.tierRows() ?? []).map((row) => row.model));
    const shown = [...models].filter((model) => !tpm.filter.models.has(model));
    el.textContent = `${shown.length === models.size ? 'All models' : shown.length <= 2 && shown.length > 0 ? shown.join(', ') : `${shown.length} of ${models.size} models`} ▾`;
  });
})();

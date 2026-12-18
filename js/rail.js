(() => {
  const { tpm } = window;
  const { h } = tpm;

  const entries = () => {
    const { measure } = tpm.view;
    const floor = tpm.floor();
    const { value } = tpm.quantity();
    const byPlan = d3.group(tpm.rows(undefined, 'plans'), (row) => row.plan);
    return [...byPlan].map(([plan, rows]) => {
      const isHidden = tpm.filter.plans.has(plan);
      const best = d3.greatest(rows.filter((row) => floor != null && row[measure] != null && row[measure] >= floor), (row) => row.tasks_per_month) ?? null;
      return { plan, best, isHidden, ceiling: d3.max(rows, (row) => row[measure]), tasks: best ? value(best) : 0 };
    }).sort((a, b) => a.isHidden - b.isHidden || b.tasks - a.tasks || tpm.planOrder.indexOf(a.plan) - tpm.planOrder.indexOf(b.plan));
  };

  const build = ({ plan }) => {
    const node = h('div', 'tpm-plan');
    node.dataset.plan = plan;
    const toggle = h('button', 'tpm-plan-toggle');
    toggle.type = 'button';
    toggle.append(h('i'));
    toggle.addEventListener('click', () => {
      const hidden = tpm.filter.plans;
      if (!hidden.delete(plan)) hidden.add(plan);
      tpm.hoverPlan(null);
      tpm.refresh();
    });
    const pick = h('button', 'tpm-plan-pick');
    pick.type = 'button';
    pick.append(h('span', 'tpm-plan-title', plan), h('b', 'tpm-plan-tasks'), h('span', 'tpm-plan-setup'), h('span', 'tpm-plan-track'));
    pick.lastChild.append(h('i'));
    pick.addEventListener('click', () => {
      const { best } = d3.select(node).datum();
      if (best) tpm.openPanel(best, pick);
    });
    node.append(toggle, pick);
    return node;
  };

  dash.draw('rail', (el) => {
    if (!tpm.rows()) {
      el.replaceChildren();
      return;
    }
    const plans = entries();
    const { format } = tpm.quantity();
    const most = d3.max(plans, (entry) => (entry.isHidden ? 0 : entry.tasks)) || 1;
    el.style.setProperty('--count', plans.length);
    const nodes = tpm.joinRows(el, '.tpm-plan', plans, (entry) => entry.plan, build)
      .classed('is-hidden', (entry) => entry.isHidden)
      .classed('is-short', (entry) => !entry.best)
      .style('--accent', (entry) => tpm.color(entry.plan))
      .style('--fill', (entry) => (entry.isHidden ? 0 : entry.tasks / most));
    nodes.select('.tpm-plan-toggle')
      .attr('aria-pressed', (entry) => String(!entry.isHidden))
      .attr('aria-label', (entry) => `Show ${entry.plan}`)
      .attr('title', (entry) => `${entry.isHidden ? 'Show' : 'Hide'} ${entry.plan}`);
    nodes.select('.tpm-plan-pick').property('disabled', (entry) => !entry.best);
    nodes.select('.tpm-plan-tasks').each(function count({ best, tasks }) {
      if (tasks) tpm.countTo(this, tasks, (value) => format(value) + (best.is_usage_estimated ? '†' : ''));
      else tpm.countStop(this, '');
    });
    nodes.select('.tpm-plan-setup').text(({ best, tasks, ceiling }) => {
      if (best && !tasks) return 'weekly cap unknown';
      if (best) return `${best.model} ${best.effort}${best.is_estimated ? '*' : ''}`;
      return ceiling == null ? 'not scored' : `tops out at ${tpm.score(ceiling)}`;
    });
    tpm.slide(nodes.nodes());
  });
})();

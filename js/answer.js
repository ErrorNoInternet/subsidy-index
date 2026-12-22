(() => {
  const { tpm } = window;
  const steps = { index: 1, agent_arena: 10, vals_index: 1 };
  const names = { index: 'intelligence index', agent_arena: 'Agent Arena index', vals_index: 'Vals Index' };
  const slider = document.querySelector('#floor');
  const reset = document.querySelector('#floor-reset');
  const fix = document.querySelector('#answer-fix');
  const measureSelect = document.querySelector('#yaxis');
  const measureButtons = document.querySelectorAll('#measure button');

  let renameTimer = null;

  const limits = () => {
    const step = steps[tpm.view.measure];
    const [low, high] = d3.extent(tpm.tierRows() ?? [], (row) => row[tpm.view.measure]);
    return low == null ? null : [Math.floor(low / step) * step, Math.floor(high / step) * step];
  };

  tpm.floorStep = () => steps[tpm.view.measure];
  tpm.floorLimits = limits;
  const fit = (value, [low, high]) => {
    const step = steps[tpm.view.measure];
    return Math.max(low, Math.min(high, Math.round(value / step) * step));
  };

  tpm.floor = () => {
    const range = tpm.view.floor == null ? null : limits();
    return range ? fit(tpm.view.floor, range) : tpm.cutoff(tpm.view.measure, tpm.tier);
  };

  tpm.score = (value) => ({ index: tpm.fmt.dec, agent_arena: tpm.fmt.int, vals_index: tpm.fmt.pct }[tpm.view.measure](value));

  tpm.setFloor = (value) => {
    const range = limits();
    if (!range) return;
    const next = value == null ? null : fit(value, range);
    if (next === tpm.view.floor) return;
    const before = tpm.best()?.key;
    tpm.view.floor = next;
    const isNewBest = tpm.best()?.key !== before;
    haptics.play(isNewBest ? 'align' : 'hint', isNewBest ? 0.9 : 0.6);
    for (const name of ['answer', 'rail', 'bars']) dash.draw(name);
    tpm.moveFloor();
    window.clearTimeout(renameTimer);
    renameTimer = window.setTimeout(() => dash.draw('scatter'), 220);
    tpm.saveView();
  };

  tpm.setMeasure = (measure) => {
    if (tpm.view.measure !== measure) tpm.view.floor = null;
    tpm.view.measure = measure;
    measureSelect.value = measure;
    for (const button of measureButtons) button.setAttribute('aria-pressed', String(button.dataset.measure === measure));
    tpm.movePills();
  };

  const peerOf = (floor) => {
    const field = tpm.view.measure;
    const scored = (tpm.sourceRows() ?? []).filter((row) => row[field] != null && !row.is_estimated);
    return d3.least(scored, (row) => Math.abs(row[field] - floor));
  };

  dash.draw('answer', (el) => {
    const f = tpm.fmt;
    const part = (name) => el.querySelector(`[data-part="${name}"]`);
    const rows = tpm.rows();
    const range = limits();
    const floor = tpm.floor();
    const row = tpm.best();
    const { measure } = tpm.view;
    const isEmpty = rows != null && !row;
    el.classList.toggle('is-empty', isEmpty);
    el.querySelector('.tpm-answer-none').hidden = !isEmpty;

    if (range) {
      const peer = floor == null ? null : peerOf(floor);
      [slider.min, slider.max] = range;
      slider.step = tpm.floorStep();
      slider.value = floor ?? range[0];
      slider.disabled = floor == null;
      slider.style.setProperty('--fill', (slider.value - range[0]) / (range[1] - range[0] || 1));
      slider.setAttribute('aria-label', `Lowest acceptable ${names[measure]}`);
      part('floor').textContent = floor == null ? '–' : f.int(floor);
      part('peer').textContent = peer ? `about the level of ${peer.model} ${peer.effort}` : 'no scores on this measure';
    }
    reset.hidden = tpm.view.floor == null;

    if (!row) {
      const isScored = rows?.some((other) => other[measure] != null);
      tpm.countStop(part('tasks'), '—');
      part('mark').textContent = '';
      part('fee').textContent = ' ';
      part('reason').textContent = !rows.length ? `Your filters leave no $${tpm.tier} setups.` : isScored ? `None of the $${tpm.tier} setups left by your filters scores ${f.int(floor)} or more.` : `Your filters leave no $${tpm.tier} setups with ${{ index: 'an intelligence index', agent_arena: 'an Arena score', vals_index: 'a Vals score' }[measure]}.`;
      fix.hidden = !isScored;
      tpm.moveMarker();
      return;
    }
    const tasks = tpm.tasks(row);
    el.style.setProperty('--accent', tpm.color(row.plan));
    part('fee').textContent = `${d3.format('$.2~f')(row.fee_usd)} a month gets you up to`;
    tpm.countTo(part('tasks'), tasks, f.tasks);
    part('mark').textContent = row.is_usage_estimated ? '†' : '';
    part('model').textContent = `${row.model} ${row.effort}${row.is_estimated ? '*' : ''}`;
    part('model').dataset.model = row.model;
    part('plan').textContent = row.plan;
    part('plan').dataset.plan = row.plan;
    part('score').textContent = `${names[measure]} ${tpm.score(row[measure])}`;
    tpm.moveMarker();
  });

  slider.addEventListener('input', () => tpm.setFloor(Number(slider.value)));
  reset.addEventListener('click', () => tpm.setFloor(null));
  fix.addEventListener('click', () => tpm.setFloor(null));
  const chooseMeasure = (measure) => {
    tpm.clearFocus();
    tpm.setMeasure(measure);
    tpm.refresh();
  };
  measureSelect.addEventListener('change', () => chooseMeasure(measureSelect.value));
  for (const button of measureButtons) button.addEventListener('click', () => chooseMeasure(button.dataset.measure));
  document.querySelector('#answer-pick').addEventListener('click', (event) => {
    const row = tpm.best();
    if (row) tpm.openPanel(row, event.currentTarget);
  });
})();

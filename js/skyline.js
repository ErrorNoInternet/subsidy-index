(() => {
  const { tpm } = window;
  const { h } = tpm;
  const box = document.querySelector('#skyline');
  const ticks = document.querySelector('#skyline-ticks');
  const inset = 13;
  const height = 150;
  const top = 10;
  let state = null;

  tpm.frontierOf = (rows, value, field) => {
    const sorted = [...rows].sort((a, b) => value(b) - value(a) || b[field] - a[field]);
    const keep = [];
    let best = -Infinity;
    for (const row of sorted) {
      if (row[field] <= best) continue;
      keep.push(row);
      best = row[field];
    }
    return keep;
  };

  const svg = d3.select(box).append('svg').attr('role', 'img').attr('height', height);
  const layers = {
    steps: svg.append('g'),
    veil: svg.append('rect').attr('class', 'tpm-veil tpm-skyline-veil').attr('height', height),
    marker: svg.append('g').attr('class', 'tpm-skyline-marker'),
  };
  layers.marker.append('line');
  layers.marker.append('circle').attr('r', 4.5);

  tpm.moveMarker = () => {
    if (!state) return;
    const { x, y } = state;
    const floor = tpm.floor();
    const best = tpm.best();
    layers.marker.style('display', best ? null : 'none');
    layers.veil.style('display', floor == null ? 'none' : null);
    if (floor == null) return;
    layers.veil.attr('width', Math.max(0, x(floor)));
    layers.steps.selectAll('.tpm-step').classed('is-best', (step) => step.from < floor && step.to >= floor);
    if (!best) return;
    layers.marker.select('line').attr('x1', x(floor)).attr('x2', x(floor)).attr('y1', y(tpm.tasks(best))).attr('y2', height);
    layers.marker.select('circle').attr('cx', x(floor)).attr('cy', y(tpm.tasks(best)));
  };

  const draw = (isInstant = false) => {
    const rows = tpm.rows();
    const limits = tpm.floorLimits();
    const { measure } = tpm.view;
    const scored = (rows ?? []).filter((row) => row[measure] != null);
    if (!limits || !scored.length) {
      state = null;
      layers.steps.selectAll('*').remove();
      layers.marker.style('display', 'none');
      ticks.replaceChildren();
      return;
    }
    const width = box.clientWidth;
    const x = d3.scaleLinear().domain(limits).range([inset, width - inset]);
    const frontier = tpm.frontierOf(scored, tpm.tasks, measure);
    const y = d3.scaleLog().domain([tpm.tasks(frontier.at(-1)) * 0.3, tpm.tasks(frontier[0])]).range([height, top]);
    const steps = frontier.map((row, i) => ({ row, from: i ? frontier[i - 1][measure] : limits[0] - 1, to: row[measure] }));
    state = { x, y };
    svg.attr('width', width).attr('aria-label', `Most tasks a ${tpm.period} at each score, from ${tpm.fmt.tasks(tpm.tasks(frontier[0]))} at the lowest to ${tpm.fmt.tasks(tpm.tasks(frontier.at(-1)))} at the highest`);

    const left = (step) => Math.max(inset, x(step.from));
    const right = (step) => Math.max(left(step), Math.min(width - inset, x(step.to)));
    const isMoving = !isInstant && tpm.isMotionOk();
    const move = (selection) => (isMoving ? selection.transition('move').duration(550).ease(d3.easeCubicOut) : selection.interrupt('move'));
    const shape = (selection) => selection.attr('transform', (step) => `translate(${left(step)},${y(tpm.tasks(step.row))})`);
    const size = (selection) => selection.attr('width', (step) => Math.max(0, right(step) - left(step) - 1.5));

    const join = layers.steps.selectAll('.tpm-step').data(steps, (step) => step.row.key);
    join.exit().remove();
    const enter = join.enter().append('g').attr('class', 'tpm-step').attr('transform', (step) => `translate(${left(step)},${isMoving ? height : y(tpm.tasks(step.row))})`);
    size(enter.append('rect').attr('class', 'tpm-step-fill').attr('height', height));
    size(enter.append('rect').attr('class', 'tpm-step-edge').attr('height', 2.5));
    enter.append('text').attr('class', 'tpm-step-tasks').attr('x', 6).attr('y', 18);
    enter.append('text').attr('class', 'tpm-step-name').attr('x', 6).attr('y', 33);
    enter.append('title');
    const all = enter.merge(join).style('--accent', (step) => tpm.color(step.row.plan));
    shape(move(all));
    size(move(join.select('.tpm-step-fill')));
    size(move(join.select('.tpm-step-edge')));
    all.select('title').text(({ row }) => `${tpm.label(row)} on ${row.plan}: ${tpm.fmt.tasks(tpm.tasks(row))} tasks a ${tpm.period}`);
    const fit = (name, texts) => all.select(name).each(function write(step) {
      const isBelow = y(tpm.tasks(step.row)) + Number(this.getAttribute('y')) > height - 4;
      const room = isBelow ? 0 : right(step) - left(step) - 10;
      for (const text of [...texts(step.row), '']) {
        this.textContent = text;
        if (this.getComputedTextLength() <= room) return;
      }
    });
    fit('.tpm-step-tasks', (row) => [tpm.fmt.tasks(tpm.tasks(row))]);
    fit('.tpm-step-name', (row) => [`${row.model} ${row.effort}`, row.model]);

    ticks.replaceChildren(...x.ticks(width < 480 ? 5 : 8).map((value) => {
      const tick = h('span', null, tpm.fmt.int(value));
      tick.style.left = `${x(value)}px`;
      return tick;
    }));
    tpm.moveMarker();
  };
  dash.draw('skyline', () => draw());

  let isDragging = false;
  const follow = (event) => {
    if (state) tpm.setFloor(state.x.invert(d3.pointer(event, svg.node())[0]));
  };
  svg.on('pointerdown', (event) => {
    if (event.button !== 0) return;
    isDragging = true;
    svg.node().setPointerCapture(event.pointerId);
    if (event.pointerType !== 'touch') follow(event);
  });
  svg.on('pointermove', (event) => {
    if (isDragging) follow(event);
  });
  svg.on('pointerup pointercancel', (event) => {
    if (isDragging && event.type === 'pointerup') follow(event);
    isDragging = false;
  });

  let drawnWidth = box.clientWidth;
  new ResizeObserver(() => {
    if (box.clientWidth === drawnWidth) return;
    drawnWidth = box.clientWidth;
    if (dash.data('tasks').status !== 'loading') draw(true);
  }).observe(box);
})();

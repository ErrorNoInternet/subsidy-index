(() => {
  const { tpm } = window;
  const chart = document.querySelector('.tpm-chart');
  const card = document.querySelector('#tradeoff');
  const radius = 5.6;

  const qualities = {
    index: { name: 'Intelligence index', step: 5, pad: 2, format: tpm.fmt.dec },
    agent_arena: { name: 'Agent Arena index', step: 50, pad: 10, format: tpm.fmt.int },
    vals_index: { name: 'Vals Index', step: 10, pad: 3, format: tpm.fmt.pct },
  };

  const xaxis = document.querySelector('#xaxis');
  const zoomReset = document.querySelector('#zoom-reset');
  const context = document.createElement('canvas').getContext('2d');
  let state = null;

  const labelOffsets = [
    [11, 0, 'start'], [-11, 0, 'end'], [0, -17, 'middle'], [0, 17, 'middle'],
    [11, -13, 'start'], [-11, -13, 'end'], [11, 13, 'start'], [-11, 13, 'end'],
    [26, -26, 'start'], [-26, -26, 'end'], [26, 26, 'start'], [-26, 26, 'end'],
    [44, -44, 'start'], [-44, -44, 'end'], [44, 44, 'start'], [-44, 44, 'end'],
    [70, -30, 'start'], [-70, 30, 'end'], [70, 30, 'start'], [-70, -30, 'end'],
  ];

  const placeLabels = (candidates, dots, frame, limit, line) => {
    const placed = [];
    for (const { row, x, y } of candidates) {
      if (placed.length === limit) break;
      const width = context.measureText(row.model).width;
      for (const [dx, dy, anchor] of labelOffsets) {
        const left = x + dx - { start: 0, middle: width / 2, end: width }[anchor];
        const box = { left, right: left + width, top: y + dy - 8, bottom: y + dy + 8 };
        if (box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom) continue;
        if (placed.some(({ box: other }) => box.left < other.right + 6 && box.right > other.left - 6 && box.top < other.bottom && box.bottom > other.top)) continue;
        if (line != null && box.top < line + 2 && box.bottom > line - 2) continue;
        if (dots.some(([px, py]) => px > box.left - 6 && px < box.right + 6 && py > box.top - 3 && py < box.bottom + 3)) continue;
        placed.push({ row, x, y, dx, dy, anchor, box });
        break;
      }
    }
    return placed;
  };

  const labelCandidates = (rows, frontierKeys, field, at) => {
    const { pinned } = tpm.view;
    const best = tpm.best()?.key;
    const priority = (row) => (row.key === best ? 4 : 0) + (pinned.has(row.model) ? 2 : 0) + (frontierKeys.has(row.key) ? 1 : 0);
    const byModel = d3.rollup(rows, (group) => [...group].sort((a, b) => priority(b) - priority(a) || b[field] - a[field] || tpm.tasks(b) - tpm.tasks(a))[0], (row) => row.model);
    return [...byModel.values()]
      .sort((a, b) => priority(b) - priority(a) || b[field] - a[field])
      .map((row) => {
        const [x, y] = at(row);
        return { row, x, y };
      });
  };

  const inside = (value, [low, high]) => value >= low && value <= high;

  const nearest = (event) => {
    const [px, py] = d3.pointer(event, state.svg.node());
    const index = state.delaunay?.find(px, py);
    if (index == null || Number.isNaN(index)) return null;
    const [x, y] = state.points[index];
    const reach = event.pointerType === 'touch' ? 36 : 20;
    return Math.hypot(x - px, y - py) <= reach ? state.visible[index] : null;
  };

  tpm.dotAt = (key) => {
    if (!state?.visible.some((row) => row.key === key)) return null;
    const { left, top, width, height } = state.marks.get(key).getBoundingClientRect();
    return [left + width / 2, top + height / 2];
  };

  tpm.dotPoints = () => {
    if (!state) return [];
    const { left, top } = state.svg.node().getBoundingClientRect();
    return state.points.map(([x, y]) => [left + x, top + y]).filter(([, y]) => y > 64 && y < window.innerHeight);
  };

  const applyFocus = () => {
    if (!state?.isDrawn) return;
    const { hover, modelHover, hoverPlan } = tpm.view;
    const shownModel = state.rows.some((row) => row.model === modelHover) ? modelHover : null;
    const shownPlan = state.rows.some((row) => row.plan === hoverPlan) ? hoverPlan : null;
    const isFocused = Boolean(hover || shownModel || shownPlan);
    const floor = tpm.floor();
    const isLow = (row) => state.isLanes && !isFocused && (floor == null || row[state.field] < floor);
    const level = (row) => (isLow(row) ? 0.14 : tpm.level(row, shownModel, shownPlan));
    const { layers } = state;
    layers.frontier.style('opacity', isFocused ? 0.25 : 1);
    layers.best.style('opacity', isFocused ? 0 : 1);
    layers.veil.style('opacity', isFocused || tpm.view.pinned.size ? 0 : 1);
    layers.dots.selectAll('.tpm-dot').style('opacity', level).classed('is-hover', (row) => row.key === hover?.key);
    layers.labels.selectAll('.tpm-name').style('opacity', level);
    layers.lines.selectAll('path').style('opacity', ([first]) => (level(first) === 1 ? (isFocused ? 0.9 : 0.28) : 0.05));
  };
  tpm.applyFocus = applyFocus;

  const showSpread = (row) => {
    const isBlend = row.cost_basis === 'blend' && row.cost_low !== row.cost_high;
    const [low, high] = state.x.range();
    const at = (cost) => Math.max(low, Math.min(high, state.x((state.value(row) * row.cost_per_task) / cost)));
    const [cx, cy] = state.at(row);
    const spread = state.layers.spread.interrupt().style('fill', tpm.color(row.plan)).style('opacity', isBlend ? 0.35 : 0);
    if (!isBlend) return;
    spread.attr('y', cy - 5).attr('x', cx).attr('width', 0)
      .transition().duration(tpm.isMotionOk() ? 280 : 0).ease(d3.easeCubicOut)
      .attr('x', at(row.cost_high)).attr('width', at(row.cost_low) - at(row.cost_high));
  };

  const showCross = (row) => {
    const { cross } = state.layers;
    const [x, y] = state.at(row);
    const [left] = state.x.range();
    const bottom = state.height - state.margin.bottom;
    cross.classed('is-shown', true);
    cross.select('.tpm-cross-x').attr('x1', x).attr('x2', x).attr('y1', y + radius + 3).attr('y2', bottom);
    cross.select('.tpm-cross-y').attr('x1', left).attr('x2', x - radius - 3).attr('y1', y).attr('y2', y);
    const badge = (name, text, place) => {
      const group = cross.select(name).style('display', text == null ? 'none' : null);
      if (text == null) return;
      const width = context.measureText(text).width + 12;
      group.select('text').text(text).attr('x', width / 2);
      group.select('rect').attr('width', width);
      group.attr('transform', `translate(${place(width)})`);
    };
    badge('.tpm-badge-x', tpm.fmt.tasks(state.value(row)), (width) => [Math.max(0, Math.min(state.width - width, x - width / 2)), bottom + 4]);
    badge('.tpm-badge-y', state.isLanes ? null : state.quality.format(row[state.field]), (width) => [Math.max(0, left - width - 3), y - 9]);
  };

  const focusRow = (row) => {
    tpm.view.hover = row;
    applyFocus();
    showSpread(row);
    showCross(row);
    const [x, y] = state.at(row);
    tpm.showTip(chart, row, { x, y }, state.points);
  };

  const clearFocus = () => {
    if (!state) return;
    tpm.view.hover = null;
    state.layers.spread.interrupt().style('opacity', 0);
    state.layers.cross.classed('is-shown', false);
    state.svg.style('cursor', null);
    tpm.hideTip(chart);
    applyFocus();
  };
  tpm.clearFocus = clearFocus;

  const moveFloor = (move = (selection) => selection.interrupt('move')) => {
    if (!state?.isDrawn) return;
    const { layers, y, margin, width, height, isLanes } = state;
    const floor = tpm.floor();
    const isOff = isLanes || floor == null;
    const bottom = height - margin.bottom;
    const at = isOff ? bottom : Math.max(margin.top, Math.min(bottom, y(floor)));
    state.floorAt = at;
    layers.veil.style('display', isOff ? 'none' : null).attr('x', margin.left - 8).attr('width', width - margin.left - margin.right + 18);
    move(layers.veil).attr('y', at).attr('height', bottom + 8 - at);
    layers.floor.style('display', isOff ? 'none' : null);
    move(layers.floor).attr('transform', `translate(0,${at})`);
    layers.yLabel.attr('x', !isOff && at < margin.top + 10 ? margin.left : 0);
    for (const line of [layers.floor.select('.tpm-floor-line'), layers.floor.select('.tpm-floor-strip')]) line.attr('x', margin.left).attr('width', width - margin.left - margin.right);
    layers.yAxis.selectAll('.tpm-tick text').style('opacity', (tick) => (!isOff && Math.abs(y(tick) - at) < 26 ? 0 : 1));
    if (!isOff) {
      const grip = layers.floor.select('.tpm-floor-grip').attr('aria-valuemin', tpm.floorLimits()[0]).attr('aria-valuemax', tpm.floorLimits()[1]).attr('aria-valuenow', floor);
      const pillWidth = margin.left - 4;
      grip.selectAll('rect').attr('width', pillWidth);
      grip.select('path').attr('transform', `translate(${pillWidth / 2},0)`);
      grip.select('text').attr('x', pillWidth / 2).text(tpm.fmt.int(floor));
    }
    const best = isOff ? null : tpm.best();
    const rings = best && state.visible.some((row) => row.key === best.key) ? [best] : [];
    const ring = layers.best.selectAll('g').data(rings, (row) => row.key).join((enter) => {
      const group = enter.append('g').attr('transform', (row) => `translate(${state.at(row)})`);
      group.append('circle').attr('class', 'tpm-pulse').attr('r', radius + 5);
      group.append('circle').attr('class', 'tpm-ring').attr('r', radius + 5);
      return group;
    });
    move(ring).attr('transform', (row) => `translate(${state.at(row)})`);
    if (isLanes) applyFocus();
  };
  tpm.moveFloor = () => moveFloor();

  const attachFloor = () => {
    const { floor } = state.layers;
    let offset = null;
    let isMoved = false;
    const pointerY = (event) => d3.pointer(event, state.svg.node())[1];
    floor.on('pointerdown', (event) => {
      const isGrip = Boolean(event.target.closest('.tpm-floor-grip'));
      if (event.button !== 0 || (!isGrip && event.pointerType !== 'mouse')) return;
      event.stopPropagation();
      offset = pointerY(event) - state.floorAt;
      isMoved = false;
      event.target.setPointerCapture(event.pointerId);
    });
    floor.select('.tpm-floor-grip').node().addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
    floor.on('pointermove', (event) => {
      if (offset == null) return;
      event.stopPropagation();
      const at = pointerY(event) - offset;
      if (!isMoved && Math.abs(at - state.floorAt) < 3) return;
      if (!isMoved) clearFocus();
      isMoved = true;
      floor.classed('is-dragging', true);
      tpm.setFloor(state.y.invert(at));
    });
    floor.on('pointerup pointercancel', () => {
      offset = null;
      floor.classed('is-dragging', false);
    });
    floor.on('click', (event) => {
      const row = isMoved || event.target.closest('.tpm-floor-grip') ? null : nearest(event);
      const isOnDot = row && Math.hypot(...state.at(row).map((at, i) => at - d3.pointer(event, state.svg.node())[i])) <= radius + 2;
      if (!isOnDot) event.stopPropagation();
      isMoved = false;
    });
    floor.on('dblclick', (event) => {
      event.stopPropagation();
      tpm.setFloor(null);
    });
    floor.select('.tpm-floor-grip').on('keydown', (event) => {
      const direction = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      tpm.setFloor(tpm.floor() + direction * tpm.floorStep());
    });
  };

  const zoomTo = (domains, options) => {
    const { full } = state;
    const isWhole = !domains || (domains.x[0] <= full.x[0] && domains.x[1] >= full.x[1] && domains.y[0] <= full.y[0] && domains.y[1] >= full.y[1]);
    if (isWhole && !state.zoom) return;
    const fit = ([low, high], [least, most]) => [Math.max(low, least), Math.min(high, most)];
    const next = isWhole ? null : { x: fit(domains.x, full.x), y: fit(domains.y, full.y) };
    if (next && (next.x[1] / next.x[0] < 1.3 || (next.y[1] - next.y[0]) * 20 < full.y[1] - full.y[0])) return;
    state.zoom = next;
    if (isWhole) haptics.play('align');
    clearFocus();
    render(options);
  };

  const scaleAround = (from, start, now, factor) => {
    const back = (value, i) => (value - now[i]) / factor + start[i];
    const [left, right] = from.x.range();
    const [bottom, top] = from.y.range();
    zoomTo({
      x: [from.x.invert(back(left, 0)), from.x.invert(back(right, 0))],
      y: [from.y.invert(back(bottom, 1)), from.y.invert(back(top, 1))],
    }, { isInstant: true });
  };

  const attachDrag = (svg) => {
    const { selection } = state.layers;
    let start = null;
    let isSelecting = false;
    let isClickSpent = false;
    const cancel = () => {
      start = null;
      isSelecting = false;
      selection.style('display', 'none');
    };
    svg.on('pointerdown.zoom', (event) => {
      isClickSpent = false;
      if (event.pointerType === 'mouse' && event.button === 0 && !state.isLanes) start = d3.pointer(event);
    });
    svg.on('pointermove.zoom', (event) => {
      if (!start) return;
      const [x, y] = d3.pointer(event);
      if (!isSelecting) {
        if (Math.hypot(x - start[0], y - start[1]) < 6) return;
        isSelecting = true;
        clearFocus();
        svg.node().setPointerCapture(event.pointerId);
      }
      selection.style('display', null)
        .attr('x', Math.min(x, start[0])).attr('y', Math.min(y, start[1]))
        .attr('width', Math.abs(x - start[0])).attr('height', Math.abs(y - start[1]));
    });
    svg.on('pointerup.zoom', (event) => {
      if (!isSelecting) {
        cancel();
        return;
      }
      const end = d3.pointer(event);
      const [left, right] = d3.extent([start[0], end[0]]);
      const [top, bottom] = d3.extent([start[1], end[1]]);
      cancel();
      if (right - left < 12 || bottom - top < 12) return;
      isClickSpent = true;
      zoomTo({ x: [state.x.invert(left), state.x.invert(right)], y: [state.y.invert(bottom), state.y.invert(top)] });
    });
    svg.on('pointercancel.zoom', cancel);
    svg.on('click.zoom', (event) => {
      if (isClickSpent) event.stopImmediatePropagation();
    });
    state.isSelecting = () => isSelecting;
  };

  const attachPinch = (node) => {
    let pinch = null;
    let pending = null;
    const read = (event) => {
      const [a, b] = [...event.touches].map((touch) => d3.pointer(touch, node));
      return { mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], span: Math.hypot(a[0] - b[0], a[1] - b[1]) };
    };
    node.addEventListener('touchstart', (event) => {
      if (event.touches.length !== 2 || state.isLanes) return;
      event.preventDefault();
      clearFocus();
      pinch = { ...read(event), x: state.x.copy(), y: state.y.copy() };
    }, { passive: false });
    node.addEventListener('touchmove', (event) => {
      if (!pinch || event.touches.length !== 2) return;
      event.preventDefault();
      const now = read(event);
      window.cancelAnimationFrame(pending);
      pending = window.requestAnimationFrame(() => {
        if (pinch) scaleAround(pinch, pinch.mid, now.mid, now.span / pinch.span);
      });
    }, { passive: false });
    for (const type of ['touchend', 'touchcancel']) node.addEventListener(type, () => { pinch = null; });
    node.addEventListener('wheel', (event) => {
      if (!(event.ctrlKey || event.metaKey) || state.isLanes) return;
      event.preventDefault();
      const at = d3.pointer(event, node);
      scaleAround(state, at, at, Math.exp(-event.deltaY * 0.01));
    }, { passive: false });
    state.isPinching = () => pinch != null;
  };

  const attachPointer = (svg) => {
    svg.on('pointermove', (event) => {
      if (state.isSelecting() || state.isPinching()) return;
      const row = nearest(event);
      if (!row) {
        if (tpm.view.hover && event.pointerType !== 'touch') clearFocus();
        return;
      }
      svg.style('cursor', 'pointer');
      if (tpm.view.hover?.key === row.key) return;
      if (event.pointerType === 'touch') haptics.play('hint');
      focusRow(row);
    });
    svg.on('pointercancel', clearFocus);
    svg.on('pointerleave', (event) => {
      if (event.pointerType !== 'touch') clearFocus();
    });
    svg.on('contextmenu', (event) => {
      event.preventDefault();
      const row = nearest(event);
      if (row && !tpm.isTouchContext(event)) tpm.togglePin(row.model);
    });
    svg.on('click', (event) => {
      const row = nearest(event);
      if (!row) {
        clearFocus();
        return;
      }
      if (event.pointerType === 'touch') haptics.play('tick');
      tpm.hideTip(chart);
      const box = svg.node().getBoundingClientRect();
      const [x, y] = state.at(row);
      tpm.openPanel(row, null, { x: box.left + x, y: box.top + y });
    });
    svg.on('dblclick', () => zoomTo(null));
  };

  const build = () => {
    const svg = d3.create('svg').attr('role', 'figure');
    const defs = svg.append('defs');
    const clip = defs.append('clipPath').attr('id', 'plot-clip').append('rect');
    const glow = defs.append('linearGradient').attr('id', 'frontier-glow').attr('x2', 0).attr('y2', 1);
    glow.append('stop').attr('class', 'tpm-glow-top');
    glow.append('stop').attr('class', 'tpm-glow-bottom').attr('offset', 1);
    const clipped = (name) => svg.append('g').attr('class', name).attr('clip-path', 'url(#plot-clip)');
    const layers = {
      lanes: svg.append('g').attr('class', 'tpm-lanes'),
      xAxis: svg.append('g').attr('class', 'tpm-axis tpm-axis-x'),
      yAxis: svg.append('g').attr('class', 'tpm-axis tpm-axis-y'),
      xLabel: svg.append('text').attr('class', 'tpm-label').attr('text-anchor', 'end'),
      yLabel: svg.append('text').attr('class', 'tpm-label').attr('x', 0).attr('y', 10),
      area: clipped('tpm-frontier-area'),
      lines: clipped('tpm-lines'),
      frontier: clipped('tpm-frontier'),
      cross: null,
    };
    layers.spread = clipped('tpm-spread').append('rect').attr('rx', 5).attr('height', 10).style('opacity', 0);
    layers.dots = clipped('tpm-dots');
    layers.labels = svg.append('g').attr('class', 'tpm-names');
    layers.veil = svg.append('rect').attr('class', 'tpm-veil');
    layers.best = clipped('tpm-best');
    layers.floor = svg.append('g').attr('class', 'tpm-floor');
    layers.floor.append('rect').attr('class', 'tpm-floor-strip').attr('y', -6).attr('height', 12);
    layers.floor.append('rect').attr('class', 'tpm-floor-line').attr('y', -0.75).attr('height', 1.5);
    const grip = layers.floor.append('g').attr('class', 'tpm-floor-grip').attr('role', 'slider').attr('tabindex', 0)
      .attr('aria-orientation', 'vertical').attr('aria-label', 'Lowest acceptable score');
    grip.append('rect').attr('class', 'tpm-floor-touch').attr('y', -26).attr('height', 52);
    grip.append('rect').attr('class', 'tpm-floor-pill').attr('y', -19).attr('height', 38).attr('rx', 10);
    grip.append('path').attr('d', 'M-3.5,-10L0,-13.5L3.5,-10M-3.5,10L0,13.5L3.5,10');
    grip.append('text').attr('dy', '0.35em').attr('text-anchor', 'middle');
    layers.cross = svg.append('g').attr('class', 'tpm-cross');
    layers.selection = svg.append('rect').attr('class', 'tpm-selection').attr('rx', 4).style('display', 'none');
    for (const name of ['tpm-cross-x', 'tpm-cross-y']) layers.cross.append('line').attr('class', name);
    for (const name of ['tpm-badge-x', 'tpm-badge-y']) {
      const badge = layers.cross.append('g').attr('class', name);
      badge.append('rect').attr('rx', 4).attr('height', 18);
      badge.append('text').attr('y', 9).attr('dy', '0.35em').attr('text-anchor', 'middle');
    }
    state = { svg, clip, layers, zoom: null, isDrawn: false };
    attachFloor();
    attachDrag(svg);
    attachPinch(svg.node());
    attachPointer(svg);
    tpm.longPress(svg, (event) => nearest(event)?.model);
  };

  const domainsOf = (rows, value, field, quality) => {
    const [low, high] = d3.extent(rows, (row) => row[field]);
    return {
      x: [d3.min(rows, value) * 0.8, d3.max(rows, value) * 1.25],
      y: [Math.floor((low - quality.pad) / quality.step) * quality.step, Math.ceil((high + quality.pad) / quality.step) * quality.step],
    };
  };

  const formatTasks = (scale, count) => {
    const format = scale.tickFormat(count, '~s');
    return (value) => (format(value) && value < 1 ? d3.format('~g')(value) : format(value));
  };

  const drawTicks = (layer, { name, values, place, format, build, move }) => {
    const join = layer.selectAll('.tpm-tick').data(values, (tick) => `${name} ${tick}`);
    join.exit().attr('class', 'tpm-tick-old').interrupt('move').transition().duration(tpm.isMotionOk() ? 200 : 0).style('opacity', 0).remove();
    const enter = join.enter().append('g').attr('class', 'tpm-tick tpm-fade').attr('transform', place);
    build(enter);
    move(join).attr('transform', place);
    enter.merge(join).select('text').text(format);
    return enter.merge(join);
  };

  const render = ({ isInstant = false } = {}) => {
    const all = tpm.rows();
    if (!all) {
      tpm.failed(chart);
      return;
    }
    const { lanes: isLanes, measure: field } = tpm.view;
    const quality = qualities[field];
    const { name: quantityName, value } = tpm.quantity();
    const rows = all.filter((row) => row[field] != null && value(row) > 0);
    document.querySelector('#chart-title').textContent = isLanes ? `Plans by ${quantityName}` : `Quality against ${quantityName}`;
    if (!rows.length) {
      zoomReset.hidden = true;
      tpm.empty(chart);
      return;
    }
    for (const name of ['frontier', 'labels']) document.querySelector(`[data-layer="${name}"]`).disabled = isLanes;
    const { pinned } = tpm.view;
    const tierModels = new Set(tpm.tierRows().map((row) => row.model));
    for (const model of [...pinned]) if (!tierModels.has(model)) pinned.delete(model);
    document.querySelector('#pin-clear').hidden = pinned.size === 0;

    if (!state) build();
    const { svg, layers } = state;
    if (svg.node().parentNode !== chart) chart.replaceChildren(svg.node());

    const plans = tpm.planOrder.filter((plan) => rows.some((row) => row.plan === plan));
    const width = chart.clientWidth;
    const isNarrow = width < 560;
    const isExpanded = card.classList.contains('is-expanded');
    const laneHeight = isNarrow ? 64 : 72;
    const baseHeight = isExpanded ? Math.max(260, chart.clientHeight) : isNarrow ? 420 : 500;
    const margin = { top: 26, right: 12, bottom: 44, left: isLanes ? 2 : field === 'agent_arena' ? 46 : 38 };
    const height = isLanes ? Math.max(isExpanded ? baseHeight : 0, plans.length * laneHeight + margin.top + margin.bottom) : baseHeight;
    const view = [tpm.tier, tpm.source, tpm.period, field, isLanes, xaxis.value].join();
    if (state.view !== view) state.zoom = null;
    const isResized = state.width !== width || state.height !== height;
    const full = domainsOf(rows, value, field, quality);
    const domains = state.zoom ?? full;
    const x = d3.scaleLog().domain(domains.x).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain(domains.y).range([height - margin.bottom, margin.top]);
    const lane = d3.scaleBand().domain(plans).range([margin.top, height - margin.bottom]);
    const withinLane = d3.scaleLinear().domain(full.y).range([lane.bandwidth() - 8, 20]);
    const at = (row) => [x(value(row)), isLanes ? lane(row.plan) + withinLane(row[field]) : y(row[field])];
    const visible = rows.filter((row) => inside(value(row), domains.x) && inside(row[field], domains.y));
    const points = visible.map(at);
    const delaunay = points.length ? d3.Delaunay.from(points) : null;
    const isAnimated = !isInstant && state.isDrawn && tpm.isMotionOk() && (!isResized || state.isLanes !== isLanes);
    Object.assign(state, { width, height, margin, rows, visible, points, delaunay, x, y, at, value, field, quality, full, isLanes, view });
    zoomReset.hidden = !state.zoom;

    const move = (selection) => (isAnimated ? selection.transition('move').duration(650).ease(d3.easeCubicInOut) : selection.interrupt('move'));
    const translate = (row) => `translate(${at(row)})`;

    svg.attr('width', width).attr('height', height)
      .attr('aria-label', `${isLanes ? 'One lane per plan' : `Scatter plot of ${quality.name}`} against ${quantityName} for each plan, model and effort level`);
    state.clip.attr('x', margin.left - 8).attr('y', margin.top - 8).attr('width', width - margin.left - margin.right + 16).attr('height', height - margin.top - margin.bottom + 16);
    const tickCount = isNarrow ? 4 : 8;
    layers.xAxis.attr('transform', `translate(0,${height - margin.bottom})`);
    const formatTick = formatTasks(x, tickCount);
    drawTicks(layers.xAxis, {
      name: xaxis.value,
      values: x.ticks(tickCount).filter(formatTick),
      place: (tick) => `translate(${x(tick)},0)`,
      format: formatTick,
      move,
      build: (tick) => {
        tick.append('line').attr('y2', 5);
        tick.append('text').attr('y', 18).attr('text-anchor', 'middle');
      },
    });
    layers.xLabel.attr('x', width - margin.right).attr('y', height - 6).text(xaxis.value === 'capped' ? 'tasks in a capped week, where the cap is known (log)' : `${quantityName} (log scale)`);
    layers.yLabel.text(isLanes ? `Higher in a lane is a higher ${field === 'index' ? 'index' : quality.name}` : quality.name);
    const formatValue = y.tickFormat(6, ',f');
    const formatScore = field === 'vals_index' ? (tick) => `${formatValue(tick)}%` : formatValue;
    layers.yAxis.attr('transform', `translate(${margin.left},0)`);
    drawTicks(layers.yAxis, {
      name: field,
      values: isLanes ? [] : y.ticks(6),
      place: (tick) => `translate(0,${y(tick)})`,
      format: formatScore,
      move,
      build: (tick) => {
        tick.append('line');
        tick.append('text').attr('x', -8).attr('dy', '0.32em').attr('text-anchor', 'end');
      },
    }).select('line').attr('x2', width - margin.left - margin.right);

    const lanes = layers.lanes.selectAll('g').data(isLanes ? plans : [], (plan) => plan).join((enter) => {
      const group = enter.append('g').attr('class', 'tpm-fade');
      group.append('line');
      group.append('text');
      return group;
    }).attr('data-plan', (plan) => plan).attr('transform', (plan) => `translate(${margin.left},${lane(plan)})`);
    lanes.select('line').attr('x2', width - margin.left - margin.right).attr('y1', lane.bandwidth()).attr('y2', lane.bandwidth());
    lanes.select('text').attr('y', 14).attr('x', 2).style('--accent', (plan) => tpm.color(plan)).text((plan) => plan);

    const pinnedRows = visible.filter((row) => pinned.has(row.model));
    const frontierRows = isLanes || !tpm.view.frontier ? [] : tpm.frontierOf(pinnedRows.length ? pinnedRows : rows, value, field);
    const frontierKeys = new Set(frontierRows.map((row) => row.key));
    const frontierData = frontierRows.length > 1 ? [frontierRows] : [];
    const identify = (group) => group.map((row) => row.key).join();
    const line = d3.line();
    const floor = height - margin.bottom;
    const path = (group) => line(group.map(at));
    const drawn = (enter) => enter.append('path').attr('class', 'tpm-draw').attr('pathLength', 1).attr('d', path);
    move(layers.frontier.selectAll('path').data(frontierData, identify).join(drawn)).attr('d', path);
    const area = (group) => `${path(group)}L${at(group.at(-1))[0]},${floor}L${at(group[0])[0]},${floor}Z`;
    move(layers.area.selectAll('path').data(frontierData, identify)
      .join((enter) => enter.append('path').attr('class', 'tpm-fade').attr('d', area))).attr('d', area);

    const series = tpm.view.lines
      ? [...d3.group(rows.filter((row) => row.effort !== 'none'), (row) => `${row.plan} ${row.model}`).values()].filter((group) => group.length > 1).map((group) => [...group].sort((a, b) => tpm.rank(a.effort) - tpm.rank(b.effort)))
      : [];
    move(layers.lines.selectAll('path').data(series, identify).join(drawn)
      .style('stroke', ([first]) => tpm.color(first.plan))).attr('d', path);

    const join = layers.dots.selectAll('.tpm-dot').data(rows, (row) => row.key);
    join.exit().interrupt('move').transition('exit').duration(tpm.isMotionOk() ? 220 : 0).style('opacity', 0).remove();
    const enter = join.enter().append('g').attr('class', 'tpm-dot').attr('transform', translate)
      .style('--delay', (row) => `${Math.round((Math.max(0, x(value(row)) - margin.left) / width) * 420)}ms`);
    enter.append('circle').attr('class', 'tpm-mark tpm-pop').attr('r', radius);
    move(join.interrupt('exit')).attr('transform', translate);
    const dots = enter.merge(join);
    state.marks = new Map(dots.nodes().map((node) => [node.__data__.key, node.firstChild]));
    dots.classed('is-frontier', (row) => frontierKeys.has(row.key))
      .select('.tpm-mark').style('fill', (row) => tpm.color(row.plan));

    context.font = `500 12px ${getComputedStyle(chart).fontFamily}`;
    const frame = { left: margin.left + 4, right: width - 2, top: margin.top - 6, bottom: height - margin.bottom - 2 };
    const candidates = labelCandidates(visible, frontierKeys, field, at);
    const alongFrontier = d3.pairs(frontierRows.map(at)).flatMap(([a, b]) => {
      const between = d3.interpolateArray(a, b);
      return d3.range(0, 1, 8 / Math.max(8, Math.hypot(b[0] - a[0], b[1] - a[1]))).map((t) => [...between(t)]);
    });
    const cut = tpm.floor();
    const cutLine = cut == null || !inside(cut, domains.y) ? null : y(cut);
    const names = tpm.view.labels && !isLanes ? placeLabels(candidates, [...points, ...alongFrontier], frame, isNarrow && !isExpanded ? 7 : Infinity, cutLine) : [];
    const groups = layers.labels.selectAll('.tpm-name').data(names.map((label) => ({ ...label.row, label })), (row) => row.model)
      .join((entering) => {
        const group = entering.append('g').attr('class', 'tpm-name tpm-fade').attr('transform', (row) => `translate(${row.label.x},${row.label.y})`);
        group.append('line');
        group.append('text').attr('dy', '0.35em');
        return group;
      })
      .attr('data-model', (row) => row.model);
    groups.select('line')
      .attr('x1', ({ label }) => Math.sign(label.dx) * 6).attr('y1', ({ label }) => Math.sign(label.dy) * 6)
      .attr('x2', ({ label }) => label.dx - Math.sign(label.dx) * 3).attr('y2', ({ label }) => label.dy)
      .style('display', ({ label }) => (Math.hypot(label.dx, label.dy) > 20 ? null : 'none'));
    groups.select('text').attr('x', ({ label }) => label.dx).attr('y', ({ label }) => label.dy).attr('text-anchor', ({ label }) => label.anchor)
      .style('--accent', (row) => tpm.color(row.plan)).text((row) => row.model);
    move(groups).attr('transform', ({ label }) => `translate(${label.x},${label.y})`);

    state.isDrawn = true;
    moveFloor(move);
    applyFocus();
  };

  dash.draw('scatter', () => render());

  xaxis.addEventListener('change', () => {
    clearFocus();
    for (const name of ['scatter', 'rail', 'bars']) dash.draw(name);
  });
  zoomReset.addEventListener('click', () => zoomTo(null));
  for (const box of document.querySelectorAll('[data-layer]')) {
    box.addEventListener('change', () => {
      clearFocus();
      tpm.view[box.dataset.layer] = box.checked;
      render();
    });
  }

  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'touch' && tpm.view.hover && !chart.contains(event.target)) clearFocus();
  });

  const expand = document.querySelector('#chart-expand');
  const setExpanded = (isExpanded) => tpm.morph(card, 'chart', () => {
    clearFocus();
    card.classList.toggle('is-expanded', isExpanded);
    document.documentElement.classList.toggle('is-locked', isExpanded);
    expand.setAttribute('aria-pressed', String(isExpanded));
    for (const other of card.parentNode.children) if (other !== card) other.inert = isExpanded;
    render({ isInstant: true });
  });
  expand.addEventListener('click', () => setExpanded(!card.classList.contains('is-expanded')));
  tpm.collapseChart = () => {
    const isExpanded = card.classList.contains('is-expanded');
    if (isExpanded) setExpanded(false);
    return isExpanded;
  };
})();

(() => {
  const { tpm } = window;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const counts = new WeakMap();

  tpm.isMotionOk = () => !reduced.matches;

  tpm.countStop = (el, text) => {
    d3.select(el).interrupt('count');
    counts.delete(el);
    el.textContent = text;
  };

  tpm.countTo = (el, value, format) => {
    const from = counts.get(el) ?? 0;
    if (!tpm.isMotionOk() || document.hidden || from === value) {
      d3.select(el).interrupt('count');
      counts.set(el, value);
      el.textContent = format(value);
      return;
    }
    const at = d3.interpolateNumber(from, value);
    d3.select(el).transition('count').duration(800).ease(d3.easeExpOut)
      .textTween(() => (t) => {
        const now = t === 1 ? value : at(t);
        counts.set(el, now);
        return format(now);
      });
  };

  let current = null;
  tpm.morph = (el, name, change) => {
    if (!document.startViewTransition || !tpm.isMotionOk()) {
      change();
      return;
    }
    el.style.viewTransitionName = name;
    const morph = document.startViewTransition(change);
    current = morph;
    for (const step of [morph.ready, morph.finished]) step.catch(() => {});
    morph.finished.catch(() => {}).then(() => {
      if (current === morph) el.style.viewTransitionName = '';
    });
  };

  document.documentElement.classList.add('has-motion');
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-seen');
      seen.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const card of document.querySelectorAll('.tpm-card')) seen.observe(card);

  const places = new WeakMap();
  const slides = new WeakMap();
  tpm.joinRows = (list, selector, rows, key, build) => {
    const join = d3.select(list).selectAll(selector).data(rows, key);
    join.exit().remove();
    return join.enter().append(build).merge(join);
  };

  tpm.slide = (nodes) => {
    if (!nodes.length) return;
    const list = nodes[0].parentNode;
    slides.get(list)?.stop();
    const isFresh = !nodes.some((node) => places.has(node));
    const moves = nodes.map((node, to) => {
      const last = places.get(node) ?? { at: to, level: 0 };
      const isShown = last.level === 1;
      const from = isFresh || !isShown ? to : last.at;
      const level = isFresh ? 1 : isShown || last.at === to ? last.level : 0;
      node.style.zIndex = !isShown ? 0 : from > to ? 2 : 1;
      node.classList.toggle('is-fresh', isFresh);
      if (isFresh) node.style.setProperty('--delay', `${Math.min(to, 20) * 22}ms`);
      return { node, from, to, level };
    });
    const moveTo = (t, fade = 1) => {
      for (const { node, from, to, level } of moves) {
        const place = { at: from + (to - from) * t, level: Math.min(1, level + fade) };
        places.set(node, place);
        node.style.transform = `translateY(calc(var(--row) * ${place.at}))`;
        node.style.opacity = place.level === 1 ? '' : place.level;
      }
    };
    const settle = () => {
      const focused = list.contains(document.activeElement) ? document.activeElement : null;
      d3.selectAll(nodes).order();
      if (focused && focused !== document.activeElement) focused.focus({ preventScroll: true });
    };
    if (!tpm.isMotionOk() || document.hidden || moves.every(({ from, to, level }) => from === to && level === 1)) {
      moveTo(1);
      settle();
      return;
    }
    moveTo(0, 0);
    const timer = d3.timer((elapsed) => {
      const t = Math.min(1, elapsed / 340);
      moveTo(d3.easeCubicOut(t), elapsed / 200);
      if (t < 1) return;
      timer.stop();
      settle();
    });
    slides.set(list, timer);
  };

  const drawer = document.querySelector('#filters');
  let drawerTimer = null;
  const filtersToggle = document.querySelector('#filters-toggle');
  const setFilters = (isOpen) => {
    drawer.classList.toggle('is-open', isOpen);
    drawer.classList.remove('is-settled');
    drawer.inert = !isOpen;
    filtersToggle.setAttribute('aria-expanded', String(isOpen));
    window.clearTimeout(drawerTimer);
    if (isOpen) drawerTimer = window.setTimeout(() => drawer.classList.add('is-settled'), tpm.isMotionOk() ? 420 : 0);
  };
  if (window.matchMedia('(max-width: 640px)').matches) setFilters(false);
  filtersToggle.addEventListener('click', () => {
    const isOpen = drawer.classList.contains('is-open');
    const isAway = isOpen && drawer.getBoundingClientRect().bottom < 90;
    if (!isAway) setFilters(!isOpen);
    if ((isAway || !isOpen) && drawer.getBoundingClientRect().top < 64) drawer.scrollIntoView({ behavior: tpm.isMotionOk() ? 'smooth' : 'auto' });
  });
})();

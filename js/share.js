(() => {
  const { tpm } = window;
  const toast = document.querySelector('#toast');
  const controls = { y: '#yaxis', x: '#xaxis', source: '#source' };
  const sets = ['efforts', 'models', 'plans', 'flags', 'variants', 'keys'];
  const known = {
    efforts: (row) => row.effort,
    models: (row) => row.model,
    plans: (row) => row.plan,
    variants: (row) => `${row.model}|${row.effort}`,
    keys: (row) => row.key,
  };
  const layers = ['frontier', 'lines', 'labels'];
  const lanesBox = document.querySelector('[data-layer="lanes"]');
  const defaults = new Map(Object.entries(controls).map(([name, selector]) => [name, document.querySelector(selector).value]));
  let toastTimer = null;

  const say = (text) => {
    toast.textContent = text;
    toast.classList.add('is-shown');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-shown'), 1800);
  };

  const write = () => {
    const params = new URLSearchParams();
    if (tpm.tier !== '20') params.set('tier', tpm.tier);
    if (tpm.period !== 'week') params.set('period', tpm.period);
    for (const [name, selector] of Object.entries(controls)) {
      const { value } = document.querySelector(selector);
      if (value !== defaults.get(name)) params.set(name, value);
    }
    if (tpm.view.floor != null) params.set('floor', tpm.view.floor);
    if (tpm.view.lanes) params.set('lanes', '1');
    for (const name of sets) if (tpm.filter[name].size) params.set(name, [...tpm.filter[name]].join('!'));
    const hidden = layers.filter((name) => !tpm.view[name]);
    if (hidden.length) params.set('hide', hidden.join('~'));
    const hash = params.toString();
    window.history.replaceState(null, '', hash ? `#${hash}` : window.location.pathname + window.location.search);
  };

  let writeTimer = null;
  tpm.saveView = () => {
    window.clearTimeout(writeTimer);
    writeTimer = window.setTimeout(write, 250);
  };

  const read = () => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const tier = params.get('tier');
    tpm.setTier(['10', '100', '200'].includes(tier) ? tier : '20');
    tpm.setPeriod(params.get('period') === 'month' ? 'month' : 'week');
    for (const [name, selector] of Object.entries(controls)) {
      const select = document.querySelector(selector);
      const value = params.get(name);
      select.value = [...select.options].some((option) => option.value === value && !option.hidden) ? value : defaults.get(name);
    }
    tpm.source = document.querySelector(controls.source).value;
    tpm.setMeasure(document.querySelector(controls.y).value);
    const floor = Number.parseFloat(params.get('floor'));
    tpm.view.floor = Number.isFinite(floor) ? floor : null;
    tpm.view.lanes = params.get('lanes') === '1';
    lanesBox.checked = tpm.view.lanes;
    for (const name of sets) tpm.filter[name] = new Set(params.get(name)?.split('!'));
    const hidden = params.get('hide')?.split('~') ?? [];
    for (const name of layers) {
      tpm.view[name] = !hidden.includes(name);
      document.querySelector(`[data-layer="${name}"]`).checked = tpm.view[name];
    }
  };

  const dropUnknown = () => {
    const { status, data } = dash.data('tasks');
    if (status !== 'ok') return false;
    const dropped = Object.entries(known).flatMap(([name, of]) => {
      const values = new Set(data.map(of));
      return [...tpm.filter[name]].filter((value) => !values.has(value) && tpm.filter[name].delete(value));
    });
    return dropped.length > 0;
  };

  read();
  dash.ready.then(() => {
    if (dropUnknown()) tpm.refresh();
  });
  window.addEventListener('hashchange', () => {
    read();
    dropUnknown();
    tpm.refresh();
  });
  for (const type of ['click', 'change', 'input']) document.addEventListener(type, tpm.saveView);

  const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
  const share = async (data) => {
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    }
  };

  document.querySelector('#chart-link').addEventListener('click', async () => {
    write();
    const url = window.location.href;
    try {
      if (isTouch() && navigator.share) {
        await share({ title: document.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      haptics.play('align');
      say('link copied');
    } catch (error) {
      console.error(error);
      say('failed to copy the link');
    }
  });

  const styleNames = ['clip-path', 'display', 'dominant-baseline', 'fill', 'fill-opacity', 'font-family', 'font-size', 'font-weight', 'opacity', 'paint-order', 'stop-color', 'stop-opacity', 'stroke', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-width', 'text-anchor'];

  const drawImage = async (svg) => {
    const copy = svg.cloneNode(true);
    const originals = [svg, ...svg.querySelectorAll('*')];
    for (const [i, node] of [copy, ...copy.querySelectorAll('*')].entries()) {
      const computed = getComputedStyle(originals[i]);
      node.removeAttribute('class');
      node.style.cssText = styleNames.map((name) => `${name}:${computed.getPropertyValue(name)}`).join(';');
    }
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const { clientWidth: width, clientHeight: height } = svg;
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
    await image.decode();

    const pad = 24;
    const legend = [...document.querySelectorAll('.tpm-plan:not(.is-hidden)')].map((item) => [item.dataset.plan, getComputedStyle(item.querySelector('i')).backgroundColor]);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const { fontFamily, color, backgroundColor } = getComputedStyle(document.body);
    const muted = getComputedStyle(document.querySelector('.tpm-sub')).color;
    const legendFont = `12px ${fontFamily}`;
    context.font = legendFont;
    let x = 0;
    let line = 0;
    const places = legend.map(([name, fill]) => {
      const size = context.measureText(name).width + 30;
      if (x + size > width) {
        x = 0;
        line += 1;
      }
      const place = { name, fill, x: pad + x, y: pad + 48 + line * 18 };
      x += size;
      return place;
    });
    const top = pad + 72 + line * 18;
    canvas.width = (width + pad * 2) * 2;
    canvas.height = (top + height + pad) * 2;
    context.scale(2, 2);
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.textBaseline = 'middle';
    context.fillStyle = color;
    context.font = `500 18px ${fontFamily}`;
    context.fillText(`${document.querySelector('#chart-title').textContent}, $${tpm.tier} plans`, pad, pad + 10);
    context.font = legendFont;
    for (const place of places) {
      context.fillStyle = place.fill;
      context.beginPath();
      context.arc(place.x + 5, place.y, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = muted;
      context.fillText(place.name, place.x + 15, place.y);
    }
    context.drawImage(image, pad, top, width, height);
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  };

  document.querySelector('#chart-image').addEventListener('click', async () => {
    const svg = document.querySelector('.tpm-chart svg');
    if (!svg) return;
    tpm.clearFocus();
    try {
      const file = new File([await drawImage(svg)], `subsidy-index-${tpm.tier}.png`, { type: 'image/png' });
      if (isTouch() && navigator.canShare?.({ files: [file] })) {
        await share({ files: [file] });
        return;
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      haptics.play('align');
      say('image saved');
    } catch (error) {
      console.error(error);
      say('failed to save the image');
    }
  });
})();

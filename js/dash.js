window.dash = (() => {
  const draws = new Map();
  const sources = { tasks: { status: 'loading', data: [] } };

  const run = (name) => {
    const fn = draws.get(name);
    if (!fn) return;
    for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) fn(el);
  };

  const draw = (name, fn) => {
    if (fn) draws.set(name, fn);
    if (sources.tasks.status !== 'loading') run(name);
  };

  const isPageReady = new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));

  const ready = fetch('data/tasks.json')
    .then((response) => {
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return Promise.all([response.json(), isPageReady]);
    })
    .then(([json]) => {
      sources.tasks = { status: 'ok', data: json.rows, updated: json.updated };
    })
    .catch(async (error) => {
      console.error(error);
      await isPageReady;
      sources.tasks = { status: 'error', data: [] };
    })
    .then(() => {
      for (const name of draws.keys()) run(name);
    });

  return { draw, data: (name) => sources[name], ready };
})();

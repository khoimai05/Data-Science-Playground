(function () {
  'use strict';
  const { COLORS, $, rgb, rgba, Plot, LineChart, editable, runner, status, slider, gauss, place } = Playground;
  const Model = KMeansModel;
  // Eight hues can't all be told apart, so centroids are also numbered and regions outlined.
  const HUES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

  let points = [];
  let run = null; // { centroids, labels, trails, history, phase: 'assign' | 'move' | 'done' }

  const around = (n, x, y, sd) => Array.from({ length: n }, () => place(x + gauss(sd), y + gauss(sd)));
  const samples = {
    blobs: () => [...around(18, 2.8, 3, 0.75), ...around(18, 7.2, 6.8, 0.75), ...around(18, 2.8, 7.4, 0.75)],
    ring: () => [...around(20, 5, 5, 0.5), ...Array.from({ length: 45 }, () => {
      const a = Math.random() * Math.PI * 2, r = 3.6 + gauss(0.2);
      return place(5 + Math.cos(a) * r, 5 + Math.sin(a) * r);
    })],
    uneven: () => [...around(60, 3.6, 5, 1.25), ...around(8, 8, 7.6, 0.3), ...around(8, 8, 2.6, 0.3)],
  };

  const plot = new Plot($('plot'), { draw(p) {
    if (run) {
      const tint = HUES.map(rgb);
      p.raster(160, (x, y) => [...tint[Model.closest(run.centroids, { x, y }).index], 26]);
      p.clip(() => {
        for (const [a, b] of Model.borders(run.centroids)) p.line(a.x, a.y, b.x, b.y, { color: '#777', width: 1 });
      });
    }
    p.grid();
    if (run) points.forEach((q, i) => {
      const c = run.centroids[run.labels[i]];
      if (c) p.line(q.x, q.y, c.x, c.y, { color: rgba(HUES[run.labels[i]], 0.3), width: 1 });
    });
    points.forEach((q, i) => {
      const label = run ? run.labels[i] : undefined;
      p.dot(q.x, q.y, { color: label === undefined ? COLORS.muted : HUES[label] });
    });
    if (run) run.centroids.forEach((c, i) => {
      const trail = run.trails[i];
      for (let j = 1; j < trail.length; j++) p.line(trail[j - 1].x, trail[j - 1].y, trail[j].x, trail[j].y, { color: '#fff', width: 1.5 });
      const g = p.ctx, x = p.x(c.x), y = p.y(c.y);
      g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2);
      g.fillStyle = COLORS.surface; g.fill();
      g.strokeStyle = HUES[i]; g.lineWidth = 2.5; g.stroke();
      g.font = Playground.FONT; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(i + 1, x, y + 0.5);
    });
  } });
  const chart = new LineChart($('chart'), {
    xLabel: 'round', empty: 'press cluster to plot the spread', yFormat: v => String(Math.round(v)),
    describe: p => `round ${p.x}: WCSS ${p.y.toFixed(1)}`,
  });

  function render() {
    plot.render();
    const h = run ? run.history : [];
    chart.set(h, { mark: h.length ? h[h.length - 1].x : null });
  }

  const k = slider('k', () => reset());

  function begin() {
    if (points.length < 2) { status('Add at least 2 points to cluster.'); return false; }
    if (!run || run.phase === 'done') {
      const centroids = Model.init(points, k(), $('init').value);
      run = { centroids, labels: [], trails: centroids.map(c => [c]), history: [], phase: 'start' };
    }
    return true;
  }

  // Each tick is half a round: assign points, then move centroids.
  function tick() {
    if (run.phase === 'start') {
      run.phase = 'assign';
      const short = run.centroids.length < k() ? ` Only ${run.centroids.length} distinct points, so that many clusters.` : '';
      status(`Placed ${run.centroids.length} starting centroids.${short}`, { final: false });
      return true;
    }
    const round = run.history.length;
    if (run.phase === 'assign') {
      const labels = Model.assign(points, run.centroids);
      const changed = labels.filter((l, i) => l !== run.labels[i]).length;
      run.labels = labels;
      const spread = Model.wcss(points, labels, run.centroids);
      if (changed === 0) {
        run.phase = 'done';
        status(`Converged after ${round} round${round === 1 ? '' : 's'}: no point changed cluster. WCSS ${spread.toFixed(2)}`);
        return false;
      }
      status(`Assign: ${changed} point${changed === 1 ? '' : 's'} changed cluster. WCSS ${spread.toFixed(2)}`, { final: false });
      run.phase = 'move';
      return true;
    }
    run.centroids = Model.move(points, run.labels, run.centroids);
    run.centroids.forEach((c, i) => run.trails[i].push(c));
    const spread = Model.wcss(points, run.labels, run.centroids);
    run.history.push({ x: round + 1, y: spread });
    status(`Move: centroids go to the mean of their points. WCSS ${spread.toFixed(2)}`, { final: false });
    run.phase = 'assign';
    return true;
  }

  const cluster = runner({ button: $('runBtn'), begin, tick, render, delay: 450 });
  $('stepBtn').addEventListener('click', () => { cluster.stop(); if (begin()) tick(); render(); });

  function reset(message = points.length ? `${points.length} point${points.length === 1 ? '' : 's'}. Press cluster.` : 'Click the plot to add points.') {
    cluster.stop();
    run = null;
    status(message);
    render();
  }
  function setPoints(next) { points = next; reset(); }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, p]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? p : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
  });
  $('init').addEventListener('change', () => reset());
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(samples[key]()));
  $('clearBtn').addEventListener('click', () => setPoints([]));
  setPoints(samples.blobs());
})();

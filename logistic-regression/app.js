(function () {
  'use strict';
  const { COLORS, $, rgb, Plot, LineChart, editable, runner, status, choice, slider, gauss, place } = Playground;
  const Model = LogisticModel;
  const MAX_STEPS = 1000;

  let points = [], adding = 0;
  let run = null; // { data, weights, history, state: 'running' | 'converged' | 'limit' }

  const pair = (n, sd, a, b) => Array.from({ length: n * 2 }, (_, i) => {
    const [x, y] = i % 2 ? b : a;
    return place(x + gauss(sd), y + gauss(sd), { label: i % 2 });
  });
  const samples = {
    separable: () => pair(14, 0.75, [3, 3.2], [7, 6.8]),
    overlapping: () => pair(22, 1.5, [3.8, 4], [6.2, 6]),
  };

  const raw = () => Model.toRaw(run.data, run.weights);

  const plot = new Plot($('plot'), { draw(p) {
    const w = run && run.history.length > 1 ? raw() : null;
    if (w) {
      const tint = COLORS.classes.map(rgb);
      p.raster(100, (x, y) => {
        const q = Model.probability(w, x, y);
        return [...tint[q >= 0.5 ? 1 : 0], Math.abs(q - 0.5) * 150];
      });
    }
    p.grid();
    if (w) p.clip(() => {
      // Boundary w1*x + w2*y + b = 0: a long segment through its closest point to the centre
      const len = Math.hypot(w.w1, w.w2);
      if (len < 1e-9) return;
      const d = (w.w1 * 5 + w.w2 * 5 + w.b) / len, nx = w.w1 / len, ny = w.w2 / len;
      const cx = 5 - d * nx, cy = 5 - d * ny;
      p.line(cx - ny * 20, cy + nx * 20, cx + ny * 20, cy - nx * 20);
    });
    for (const q of points) {
      const wrong = w && (Model.probability(w, q.x, q.y) >= 0.5 ? 1 : 0) !== q.label;
      p.dot(q.x, q.y, { color: COLORS.classes[q.label], shape: q.label, ring: wrong ? '#fff' : null });
    }
  } });
  const chart = new LineChart($('chart'), {
    xLabel: 'step', empty: 'press fit to plot the loss',
    describe: p => `step ${p.x}: loss ${p.y.toFixed(4)}`,
  });

  function render() {
    plot.render();
    chart.set(run ? run.history : [], { mark: run ? run.history.length - 1 : null });
  }

  const rate = slider('rate', () => {}, v => v.toFixed(2));

  function begin() {
    if (!points.some(p => p.label === 0) || !points.some(p => p.label === 1)) {
      status('Add at least one point from each class.');
      return false;
    }
    if (!run || run.state !== 'running') {
      const data = Model.prepare(points), weights = Model.zero();
      run = { data, weights, history: [{ x: 0, y: Model.loss(data, weights) }], state: 'running' };
    }
    return true;
  }

  function descend() {
    run.weights = Model.step(run.data, run.weights, rate());
    const steps = run.history.length, loss = Model.loss(run.data, run.weights);
    run.history.push({ x: steps, y: loss });
    if (Model.hasConverged(run.data, run.weights)) run.state = 'converged';
    else if (steps >= MAX_STEPS) run.state = 'limit';
    const accuracy = Model.accuracy(raw(), points);
    const score = `Loss ${loss.toFixed(4)}, accuracy ${(accuracy * 100).toFixed(0)}%`;
    if (run.state === 'converged') status(`Converged in ${steps} steps. ${score}`);
    else if (run.state === 'limit') {
      status(`Stopped at ${steps} steps. ${score}.` + (accuracy === 1
        ? ' A line separates these classes perfectly, so the weights would keep growing forever.' : ''));
    } else status(`Step ${steps}. ${score}`, { final: false });
    return run.state === 'running';
  }

  // One step per frame at first, when the line moves most, then faster.
  function tick() {
    const n = run.history.length < 60 ? 1 : 6;
    for (let i = 0; i < n; i++) if (!descend()) return false;
    return true;
  }

  const fit = runner({ button: $('fitBtn'), begin, tick, render });
  $('stepBtn').addEventListener('click', () => { fit.stop(); if (begin()) descend(); render(); });

  function setPoints(next, message = `${next.length} point${next.length === 1 ? '' : 's'}. Press fit.`) {
    fit.stop();
    points = next; run = null;
    status(message);
    render();
  }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, { ...p, label: adding }]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? { ...q, ...p } : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
  });
  choice($('classChoice'), v => { adding = +v; });
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(samples[key]()));
  $('clearBtn').addEventListener('click', () => setPoints([], 'Pick a class, then click the plot to add points.'));
  setPoints(samples.overlapping());
})();

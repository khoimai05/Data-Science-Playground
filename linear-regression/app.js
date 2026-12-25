(function () {
  'use strict';
  const { COLORS, $, rgb, Plot, editable, runner, status, slider, gauss, place, clamp } = Playground;
  const Model = LinearModel;
  const MAX_STEPS = 3000;
  const FLAT = { slope: 0, height: 0 };

  let points = [];
  let stats = null;      // summary of the points, null with fewer than 2
  let start = FLAT;      // where descent begins; set by clicking the loss map
  let run = null;        // { params, path, steps, state: 'running' | 'converged' | 'diverged' | 'limit' }

  const samples = {
    linear: () => Array.from({ length: 8 }, (_, i) => place(1 + i * 1.15, 2 + 0.6 * (1 + i * 1.15))),
    noisy: () => Array.from({ length: 16 }, (_, i) => place(0.8 + i * 0.56, 2 + 0.55 * (0.8 + i * 0.56) + gauss(0.8))),
    outlier: () => [
      ...Array.from({ length: 10 }, (_, i) => place(1 + i * 0.8, 2 + 0.4 * (1 + i * 0.8) + gauss(0.25))),
      place(9.4, 0.6),
    ],
  };

  // ---- drawing ----
  const plot = new Plot($('plot'), { draw(p) {
    p.grid();
    if (run) p.clip(() => {
      const { slope } = run.params, b = Model.intercept(stats, run.params), at = x => slope * x + b;
      for (const q of points) p.line(q.x, q.y, q.x, at(q.x), { color: COLORS.red, width: 1.5, dash: [3, 3] });
      p.line(0, at(0), 10, at(10));
    });
    for (const q of points) p.dot(q.x, q.y, { color: COLORS.blue });
  } });

  const DARK = rgb('#0f1a28'), LIGHT = rgb('#9dc8f7'), BANDS = 14;
  const map = new Plot($('landscape'), {
    pad: { l: 44, r: 12, t: 12, b: 36 }, xLabel: 'slope', yLabel: 'height at mean x', tickCount: 4,
    draw(p) {
      const best = stats && Model.optimum(stats);
      if (best) {
        // Banded on a log scale, so the bands read as contour lines
        const lowest = Model.mse(stats, best), b = p.bounds;
        const level = (slope, height) => Math.log1p(Model.mse(stats, { slope, height }) - lowest);
        const top = Math.max(level(b.x0, b.y0), level(b.x1, b.y0), level(b.x0, b.y1), level(b.x1, b.y1));
        p.raster(160, (x, y) => {
          const t = Math.min(BANDS - 1, Math.floor(level(x, y) / top * BANDS)) / (BANDS - 1);
          return [0, 1, 2].map(i => DARK[i] + (LIGHT[i] - DARK[i]) * t * 0.75).concat(255);
        });
      }
      p.grid();
      if (best) p.clip(c => {
        p.dot(best.slope, best.height, { color: COLORS.red, shape: 1 });
        const path = run ? run.path : [start];
        c.beginPath();
        path.forEach((w, i) => c[i ? 'lineTo' : 'moveTo'](p.x(w.slope), p.y(w.height)));
        c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
        const now = path[path.length - 1];
        p.dot(now.slope, now.height, { color: '#fff' });
      });
    },
  });

  function render() { plot.render(); map.render(); }

  // ---- descent ----
  const rate = slider('rate', () => {}, v => v.toFixed(3));

  const newRun = () => ({ params: start, path: [start], steps: 0, state: 'running' });

  function begin() {
    if (!stats) { status('Add at least 2 points to fit a line.'); return false; }
    if (!Model.optimum(stats)) { status('Every point has the same x, so no single slope fits. Move one sideways.'); return false; }
    if (!run || run.state !== 'running') run = newRun();
    return true;
  }

  function tick() {
    run.params = Model.step(stats, run.params, rate());
    run.steps++;
    run.path.push(run.params);
    const loss = Model.mse(stats, run.params);
    if (!(loss < 1e5)) run.state = 'diverged';
    else if (Model.hasConverged(stats, run.params)) run.state = 'converged';
    else if (run.steps >= MAX_STEPS) run.state = 'limit';

    const b = Model.intercept(stats, run.params);
    const line = `y = ${run.params.slope.toFixed(2)}x ${b < 0 ? '−' : '+'} ${Math.abs(b).toFixed(2)}`;
    if (run.state === 'diverged') {
      status(`Diverged after ${run.steps} steps: every step overshoots. Try a rate below ${Model.maxStableRate(stats).toFixed(3)}.`);
    } else if (run.state === 'converged') {
      status(`Converged in ${run.steps} steps. ${line}, error ${loss.toFixed(3)}`);
    } else if (run.state === 'limit') {
      status(`Stopped at ${run.steps} steps without converging. ${line}, error ${loss.toFixed(3)}`);
    } else status(`Step ${run.steps}. ${line}, error ${loss.toFixed(3)}`, { final: false });
    return run.state === 'running';
  }

  const fit = runner({ button: $('fitBtn'), begin, tick, render });
  $('stepBtn').addEventListener('click', () => { fit.stop(); if (begin()) tick(); render(); });

  function reset(message) {
    fit.stop();
    run = null;
    status(message);
    render();
  }

  function setPoints(next, message = `${next.length} point${next.length === 1 ? '' : 's'}. Press fit.`) {
    points = next;
    stats = Model.summarize(points);
    const best = stats && Model.optimum(stats);
    const reach = Math.max(2, best ? Math.abs(best.slope) * 1.4 : 0);
    map.bounds = { x0: -reach, x1: reach, y0: -1, y1: 11 };
    start = { slope: clamp(start.slope, -reach, reach), height: start.height };
    reset(message);
  }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, p]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? p : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
  });
  editable(map, {
    points: () => [],
    add: p => {
      start = { slope: p.x, height: p.y };
      reset('New starting line set. Press fit.');
      if (stats) run = newRun(); // show the starting line straight away
    },
  });

  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(samples[key]()));
  $('clearBtn').addEventListener('click', () => { start = FLAT; setPoints([], 'Click the plot to add points.'); });
  setPoints(samples.noisy());
})();

(function () {
  'use strict';
  const { COLORS, $, rgb, Plot, LineChart, editable, runner, status, choice, slider, gauss, place, moons, split } = Playground;
  const Model = NetworkModel;
  const MAX_STEPS = 3000;

  let points = [], adding = 0;
  let run = null; // { state, scale, train, test, history, best, done }

  const samples = {
    moons: () => moons(100, 0.9),
    circle: () => Array.from({ length: 100 }, (_, i) => {
      const a = Math.random() * Math.PI * 2, r = i % 2 ? 3.6 : 1.3;
      return place(5 + Math.cos(a) * r + gauss(0.55), 5 + Math.sin(a) * r + gauss(0.55), { label: i % 2 });
    }),
    checkers: () => Array.from({ length: 100 }, () => {
      const p = place(0.4 + Math.random() * 9.2, 0.4 + Math.random() * 9.2);
      return { ...p, label: (p.x + gauss(0.4) > 5) !== (p.y + gauss(0.4) > 5) ? 1 : 0 };
    }),
  };

  const plot = new Plot($('plot'), { draw(p) {
    if (run) {
      const tint = COLORS.classes.map(rgb), { state, scale } = run;
      p.raster(90, (x, y) => {
        const q = Model.probability(state.w, scale, x, y);
        return [...tint[q >= 0.5 ? 1 : 0], Math.abs(q - 0.5) * 150];
      });
    }
    p.grid();
    if (run) p.clip(() => {
      for (const { a, b, c } of Model.neuronLines(run.state.w, run.scale)) {
        const len = Math.hypot(a, b);
        if (len < 1e-9) continue;
        const nx = a / len, ny = b / len, d = (a * 5 + b * 5 + c) / len, cx = 5 - d * nx, cy = 5 - d * ny;
        p.line(cx - ny * 20, cy + nx * 20, cx + ny * 20, cy - nx * 20, { color: 'rgba(255,255,255,0.55)', width: 1, dash: [6, 5] });
      }
    });
    for (const q of points) p.dot(q.x, q.y, { color: COLORS.classes[q.label], shape: q.label, hollow: q.test });
  } });
  const chart = new LineChart($('chart'), {
    xLabel: 'step', empty: 'press train to plot the loss',
    describe: p => `step ${p.x}: ` + (p.y === null ? '' : `test ${p.y.toFixed(3)}, `) + `training ${p.train.toFixed(3)}`,
  });

  function render() {
    plot.render();
    const h = run ? run.history : [];
    chart.set(h, { mark: h.length ? h.length - 1 : null });
  }

  const hidden = slider('hidden', () => reset());
  const rate = slider('rate', () => {}, v => v.toFixed(2));

  function record() {
    const { state, scale, train, test, history } = run;
    const y = test.length ? Model.loss(state.w, scale, test) : null;
    history.push({ x: history.length, y, train: Model.loss(state.w, scale, train) });
    if (y !== null && y < run.best.y) run.best = { x: history.length - 1, y };
  }

  function begin() {
    const train = points.filter(p => !p.test), test = points.filter(p => p.test);
    if (!train.some(p => p.label === 0) || !train.some(p => p.label === 1)) {
      status('Add at least one training point from each class.');
      return false;
    }
    if (!run || run.done) {
      run = { state: Model.start(hidden()), scale: Model.scaler(train), train, test, history: [], best: { x: 0, y: Infinity }, done: false };
      record();
    }
    return true;
  }

  function learn() {
    run.state = Model.step(run.state, run.scale, run.train, rate());
    record();
    run.done = run.history.length > MAX_STEPS;
    return !run.done;
  }

  function report() {
    const { state, scale, train, test, history, best, done } = run;
    const steps = history.length - 1, percent = v => `${Math.round(v * 100)}%`;
    let text = `Step ${steps}. Training error ${percent(Model.error(state.w, scale, train))}`;
    if (test.length) text += `, test error ${percent(Model.error(state.w, scale, test))}`;
    if (done && test.length && history[steps].y > best.y * 1.1) {
      text += `. Test loss was lowest at step ${best.x}; training past that point overfit.`;
    }
    status(text, { final: done });
  }

  // Slow at first, when the shape forms, then several steps per frame.
  function tick() {
    const n = run.history.length < 120 ? 2 : 12;
    let more = true;
    for (let i = 0; i < n && more; i++) more = learn();
    report();
    return more;
  }

  const training = runner({ button: $('trainBtn'), begin, tick, render });
  $('stepBtn').addEventListener('click', () => { training.stop(); if (begin()) { learn(); report(); } render(); });

  function reset() {
    training.stop();
    run = null;
    status(points.length ? `${points.length} point${points.length === 1 ? '' : 's'}, ${points.filter(p => p.test).length} held out for testing. Press train.`
      : 'Pick a class, then click the plot to add points.');
    render();
  }
  function setPoints(next) { points = next; reset(); }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, { ...p, label: adding, test: false }]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? { ...q, ...p } : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
  });
  choice($('classChoice'), v => { adding = +v; });
  $('splitBtn').addEventListener('click', () => setPoints(split(points)));
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(split(samples[key]())));
  $('clearBtn').addEventListener('click', () => setPoints([]));
  setPoints(split(samples.moons()));
})();

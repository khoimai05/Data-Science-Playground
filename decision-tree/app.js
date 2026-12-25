(function () {
  'use strict';
  const { COLORS, $, rgba, Plot, LineChart, editable, runner, status, choice, slider, gauss, place, moons, split } = Playground;
  const Model = TreeModel;
  const DEPTH_MAX = 10;
  const BOX = { x0: 0, x1: 10, y0: 0, y1: 10 };

  let points = [], adding = 0, probe = null;
  let tree = null; // grown to DEPTH_MAX from the training points; `depth` decides how much is used

  const scatter = (n, labelOf, noise) => Array.from({ length: n }, () => {
    const p = place(0.4 + Math.random() * 9.2, 0.4 + Math.random() * 9.2);
    return { ...p, label: labelOf(p.x + gauss(noise), p.y + gauss(noise)) ? 1 : 0 };
  });
  const samples = {
    moons: () => moons(120, 0.9),
    checkers: () => scatter(120, (x, y) => (x > 5) !== (y > 5), 0.4),
    diagonal: () => scatter(120, (x, y) => x + y > 10, 0.5),
  };

  const training = () => points.filter(p => !p.test);
  const testing = () => points.filter(p => p.test);
  const percent = v => `${Math.round(v * 100)}%`;

  const plot = new Plot($('plot'), { draw(p) {
    if (tree) p.clip(c => {
      const hovered = probe && Model.path(tree, probe, depth()).pop();
      for (const { node, x0, x1, y0, y1 } of Model.regions(tree, BOX, depth())) {
        const share = Math.max(node.ones, node.n - node.ones) / node.n;
        const rect = [p.x(x0), p.y(y1), p.x(x1) - p.x(x0), p.y(y0) - p.y(y1)];
        c.fillStyle = rgba(COLORS.classes[node.label], 0.1 + (share - 0.5) * 0.4 + (node === hovered ? 0.18 : 0));
        c.fillRect(...rect);
        c.strokeStyle = '#8a8a8a'; c.lineWidth = 1; c.strokeRect(...rect);
      }
    });
    p.grid();
    for (const q of points) p.dot(q.x, q.y, { color: COLORS.classes[q.label], shape: q.label, hollow: q.test });
  } });
  const chart = new LineChart($('chart'), {
    xLabel: 'depth', empty: 'add training points', yFormat: percent, xTicks: [0, 2, 4, 6, 8, 10],
    describe: p => `depth ${p.x}: ` + (p.y === null ? '' : `test ${percent(p.y)}, `) + `training ${percent(p.train)}`,
  });

  function describe() {
    if (!points.length) return 'Pick a class, then click the plot to add points.';
    if (!tree) return 'Add a training point. Hollow test points are never used to grow the tree.';
    if (probe) {
      const nodes = Model.path(tree, probe, depth()), leaf = nodes[nodes.length - 1];
      const rules = nodes.slice(0, -1).map(({ split: s }) => `${s.feature} ${probe[s.feature] < s.threshold ? '<' : '≥'} ${s.threshold.toFixed(1)}`);
      const agree = leaf.label ? leaf.ones : leaf.n - leaf.ones;
      return `${rules.length ? rules.join(', then ') : 'No questions asked'}: class ${leaf.label} (${agree} of ${leaf.n} training points agree)`;
    }
    const leaves = Model.regions(tree, BOX, depth()).length, test = testing();
    return `Depth ${depth()}, ${leaves} region${leaves === 1 ? '' : 's'}. Training error ${percent(Model.error(tree, training(), depth()))}`
      + (test.length ? `, test error ${percent(Model.error(tree, test, depth()))}` : '. Press new split to hold out test points.');
  }

  function render({ final = true } = {}) {
    const train = training(), test = testing();
    const curve = tree ? Array.from({ length: DEPTH_MAX + 1 }, (_, d) => ({
      x: d, y: test.length ? Model.error(tree, test, d) : null, train: Model.error(tree, train, d),
    })) : [];
    chart.set(curve, { mark: depth(), y1: Math.max(0.2, ...curve.map(q => Math.max(q.y, q.train) * 1.08)) });
    status(describe(), { final: final && !probe });
    plot.render();
  }

  const depth = slider('depth', () => { growing.stop(); nextDepth = 0; render(); });
  // Replays the tree one level at a time, starting from a single region.
  let nextDepth = 0;
  const growing = runner({
    button: $('growBtn'), delay: 700, render: () => render({ final: false }),
    begin() {
      if (!tree) { status(describe()); return false; }
      if (nextDepth > Model.height(tree)) nextDepth = 0;
      return true;
    },
    tick() {
      depth.set(nextDepth++);
      return nextDepth <= Model.height(tree);
    },
  });

  function setPoints(next) {
    growing.stop();
    nextDepth = 0;
    points = next;
    tree = Model.grow(training(), DEPTH_MAX);
    render();
  }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, { ...p, label: adding, test: false }]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? { ...q, ...p } : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
    hover: p => { probe = p; status(describe(), { final: false }); plot.render(); },
  });
  choice($('classChoice'), v => { adding = +v; });
  $('splitBtn').addEventListener('click', () => setPoints(split(points)));
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(split(samples[key]())));
  $('clearBtn').addEventListener('click', () => setPoints([]));
  setPoints(split(samples.moons()));
})();

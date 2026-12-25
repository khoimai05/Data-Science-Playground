(function () {
  'use strict';
  const { COLORS, $, rgb, Plot, LineChart, editable, status, choice, slider, gauss, place, moons } = Playground;
  const Model = KnnModel;
  const K_MAX = 15;

  let points = [], adding = 0, probe = null;

  const samples = {
    clusters: () => Array.from({ length: 40 }, (_, i) => {
      const c = i % 2 ? 6.4 : 3.6;
      return place(c + gauss(1.25), c + gauss(1.25), { label: i % 2 });
    }),
    moons: () => moons(60, 0.6),
  };

  const k = slider('k', () => render());
  const metric = () => $('metric').value;

  const plot = new Plot($('plot'), { draw(p) {
    if (points.length) {
      const tint = COLORS.classes.map(rgb), kNow = k(), m = metric();
      p.raster(110, (x, y) => {
        const v = Model.predict(points, x, y, kNow, m);
        return [...tint[v.label], 22 + (v.share - 0.5) * 90];
      });
    }
    p.grid();
    if (probe) for (const i of Model.nearest(points, probe.x, probe.y, k(), metric())) {
      p.line(probe.x, probe.y, points[i].x, points[i].y, { color: COLORS.classes[points[i].label], width: 1.5 });
    }
    for (const q of points) p.dot(q.x, q.y, { color: COLORS.classes[q.label], shape: q.label });
    if (probe && points.length) p.dot(probe.x, probe.y, { color: '#fff', radius: 3.5 });
  } });
  const chart = new LineChart($('chart'), {
    xLabel: 'k', xTicks: [1, 5, 10, 15], empty: 'add at least 3 points', yFormat: v => `${Math.round(v * 100)}%`,
    describe: p => `k = ${p.x}: hidden ${(p.y * 100).toFixed(0)}%, training ${(p.train * 100).toFixed(0)}%`,
  });

  function describe() {
    if (!points.length) return 'Pick a class, then click the plot to add points.';
    if (!probe) return `${points.length} point${points.length === 1 ? '' : 's'}. Hover the plot to see who votes.`;
    const v = Model.predict(points, probe.x, probe.y, k(), metric());
    const tie = v.zeros === v.ones ? ' (tie, nearest point decides)' : '';
    return `Votes: ${v.zeros} for class 0, ${v.ones} for class 1. Predicts class ${v.label}${tie}`;
  }

  let errors = [];
  function render() {
    errors = Model.errorCurve(points, K_MAX, metric()).map(e => ({ x: e.k, y: e.error, train: e.train }));
    chart.set(points.length >= 3 ? errors : [], { mark: k(), x1: Math.max(2, errors.length), y1: Math.max(0.2, ...errors.map(e => Math.max(e.y, e.train) * 1.1)) });
    status(describe(), { final: !probe });
    plot.render();
  }
  function setPoints(next) { points = next; render(); }

  editable(plot, {
    points: () => points,
    add: p => setPoints([...points, { ...p, label: adding }]),
    move: (i, p) => setPoints(points.map((q, j) => (j === i ? { ...q, ...p } : q))),
    remove: i => setPoints(points.filter((_, j) => j !== i)),
    hover: p => { probe = p; status(describe(), { final: false }); plot.render(); },
  });
  choice($('classChoice'), v => { adding = +v; });
  $('metric').addEventListener('change', render);
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => setPoints(samples[key]()));
  $('clearBtn').addEventListener('click', () => setPoints([]));
  setPoints(samples.moons());
})();

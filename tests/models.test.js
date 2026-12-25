// Run with: node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const linear = require('../linear-regression/model.js');
const logistic = require('../logistic-regression/model.js');
const knn = require('../knn/model.js');
const kmeans = require('../kmeans/model.js');
const pca = require('../pca/model.js');

const tree = require('../decision-tree/model.js');
const network = require('../neural-network/model.js');
require('../assets/playground.js');
const { split } = globalThis.Playground;

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

// Small deterministic random source
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
function cloud(n, seed = 1) {
  const r = seeded(seed);
  return Array.from({ length: n }, () => ({ x: r() * 10, y: r() * 10 }));
}

test('linear: mse from summary statistics matches the definition', () => {
  const pts = cloud(20), s = linear.summarize(pts), w = { slope: 0.7, height: 3 };
  const b = linear.intercept(s, w);
  near(linear.mse(s, w), pts.reduce((t, p) => t + (w.slope * p.x + b - p.y) ** 2, 0) / pts.length);
});

test('linear: gradient matches finite differences', () => {
  const s = linear.summarize(cloud(20)), w = { slope: 0.7, height: 3 }, h = 1e-5;
  const g = linear.gradient(s, w);
  for (const key of ['slope', 'height']) {
    const up = linear.mse(s, { ...w, [key]: w[key] + h }), down = linear.mse(s, { ...w, [key]: w[key] - h });
    near(g[key], (up - down) / (2 * h), 1e-5);
  }
});

test('linear: descent reaches the closed-form line, and diverges above the stable rate', () => {
  const s = linear.summarize(cloud(20)), best = linear.optimum(s);
  let w = { slope: 0, height: 0 };
  for (let i = 0; i < 2000 && !linear.hasConverged(s, w); i++) w = linear.step(s, w, 0.03);
  near(w.slope, best.slope, 1e-3);
  near(w.height, best.height, 1e-3);

  let bad = { slope: 0, height: 0 };
  for (let i = 0; i < 200; i++) bad = linear.step(s, bad, linear.maxStableRate(s) * 1.2);
  assert.ok(linear.mse(s, bad) > linear.mse(s, { slope: 0, height: 0 }));
});

test('linear: a vertical stack of points has no fit', () => {
  assert.equal(linear.optimum(linear.summarize([{ x: 2, y: 1 }, { x: 2, y: 5 }])), null);
});

test('logistic: gradient matches finite differences', () => {
  const pts = cloud(20).map((p, i) => ({ ...p, label: i % 2 }));
  const d = logistic.prepare(pts), w = { w1: 0.4, w2: -0.8, b: 0.2 }, h = 1e-5;
  const g = logistic.gradient(d, w);
  for (const key of ['w1', 'w2', 'b']) {
    const up = logistic.loss(d, { ...w, [key]: w[key] + h }), down = logistic.loss(d, { ...w, [key]: w[key] - h });
    near(g[key], (up - down) / (2 * h), 1e-6);
  }
});

test('logistic: loss falls every step and separable data is fully separated', () => {
  const pts = cloud(40).map(p => ({ ...p, label: p.x + p.y > 10 ? 1 : 0 }));
  const d = logistic.prepare(pts);
  let w = logistic.zero(), prev = logistic.loss(d, w);
  near(prev, Math.LN2);
  for (let i = 0; i < 3000; i++) {
    w = logistic.step(d, w, 2);
    const now = logistic.loss(d, w);
    assert.ok(now < prev);
    prev = now;
  }
  assert.ok(logistic.accuracy(logistic.toRaw(d, w), pts) >= 0.95);
});

test('logistic: identical x values do not produce NaN', () => {
  const d = logistic.prepare([{ x: 1, y: 1, label: 0 }, { x: 1, y: 3, label: 1 }]);
  const raw = logistic.toRaw(d, logistic.step(d, logistic.zero(), 1));
  assert.ok(Object.values(raw).every(Number.isFinite));
});

test('knn: nearest agrees with a full sort for both metrics', () => {
  const pts = cloud(50);
  const dist = { euclidean: p => Math.hypot(p.x - 4, p.y - 6), manhattan: p => Math.abs(p.x - 4) + Math.abs(p.y - 6) };
  for (const metric of Object.keys(dist)) {
    const sorted = pts.map((p, i) => i).sort((a, b) => dist[metric](pts[a]) - dist[metric](pts[b]));
    for (const k of [1, 5, 50]) assert.deepEqual(knn.nearest(pts, 4, 6, k, metric), sorted.slice(0, k));
    assert.equal(knn.nearest(pts, 4, 6, 80, metric).length, 50);
  }
});

test('knn: ties go to the nearest neighbor', () => {
  const pts = [{ x: 1, y: 0, label: 0 }, { x: 3, y: 0, label: 1 }];
  assert.equal(knn.predict(pts, 0, 0, 2, 'euclidean').label, 0);
  assert.equal(knn.predict(pts, 4, 0, 2, 'euclidean').label, 1);
  assert.equal(knn.predict([], 0, 0, 3, 'euclidean'), null);
});

test('knn: leave-one-out never lets a point vote for itself', () => {
  const pts = [{ x: 0, y: 0, label: 0 }, { x: 1, y: 0, label: 1 }];
  assert.deepEqual(knn.errorCurve(pts, 15, 'euclidean'), [{ k: 1, error: 1, train: 0 }]);
  assert.deepEqual(knn.errorCurve(pts.slice(0, 1), 15, 'euclidean'), []);
});

test('kmeans: wcss never rises and the result is stable', () => {
  for (const method of ['plusplus', 'random']) {
    for (let seed = 1; seed <= 20; seed++) {
      const pts = cloud(60, seed);
      let c = kmeans.init(pts, 5, method, seeded(seed)), labels, prev = Infinity;
      for (let i = 0; i < 100; i++) {
        labels = kmeans.assign(pts, c);
        const a = kmeans.wcss(pts, labels, c);
        c = kmeans.move(pts, labels, c);
        const m = kmeans.wcss(pts, labels, c);
        assert.ok(a <= prev + 1e-9 && m <= a + 1e-9);
        prev = m;
      }
      assert.deepEqual(kmeans.assign(pts, c), labels);
    }
  }
});

test('kmeans: borders sit exactly between their two closest centroids', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const c = cloud(6, seed), edges = kmeans.borders(c);
    assert.ok(edges.length >= 5);
    for (const [a, b] of edges) for (const t of [0.01, 0.5, 0.99]) {
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const d = c.map(q => Math.hypot(q.x - p.x, q.y - p.y)).sort((m, n) => m - n);
      near(d[0], d[1], 1e-6);
    }
  }
});

test('kmeans: starting centroids are distinct even when k exceeds the data', () => {
  const pts = [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }];
  for (const method of ['plusplus', 'random']) assert.equal(kmeans.init(pts, 8, method).length, 2);
});

test('pca: PC1 is the best axis, and scores are uncorrelated with the right variances', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const pts = cloud(30, seed), r = pca.fit(pts);
    near(pca.shareAlong(r, r.angle), r.l1 / r.total);
    for (let d = 0; d < 180; d++) assert.ok(pca.shareAlong(r, d * Math.PI / 180) <= r.l1 / r.total + 1e-9);
    const scores = pts.map(p => pca.rotate(r, p, r.angle));
    const avg = f => scores.reduce((s, p) => s + f(p), 0) / scores.length;
    near(avg(p => p.x * p.x), r.l1);
    near(avg(p => p.y * p.y), r.l2);
    near(avg(p => p.x * p.y), 0);
  }
});

test('pca: degenerate input', () => {
  assert.equal(pca.fit([{ x: 1, y: 1 }]), null);
  assert.equal(pca.fit([{ x: 1, y: 1 }, { x: 1, y: 1 }]), null);
  near(Math.abs(pca.fit([{ x: 1, y: 1 }, { x: 1, y: 4 }]).angle), Math.PI / 2);
});

const labeled = (n, seed) => { const r = seeded(seed + 999); return cloud(n, seed).map(p => ({ ...p, label: r() < 0.5 ? 1 : 0 })); };
const BOX = { x0: 0, x1: 10, y0: 0, y1: 10 };

test('tree: the chosen split beats every other cut', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const pts = labeled(25, seed), best = tree.bestSplit(pts);
    for (const f of ['x', 'y']) for (const p of pts) {
      const sides = [pts.filter(q => q[f] < p[f]), pts.filter(q => q[f] >= p[f])];
      if (!sides[0].length) continue;
      const g = sides.reduce((s, a) => s + a.length * tree.gini(a.filter(q => q.label).length, a.length), 0) / pts.length;
      assert.ok(best.impurity <= g + 1e-9);
    }
  }
});

test('tree: cutting off a deep tree equals growing a shallow one, and full depth memorizes', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const pts = labeled(30, seed), deep = tree.grow(pts, 30), probes = cloud(50, seed + 100);
    for (const d of [0, 1, 3, 5]) {
      const shallow = tree.grow(pts, d);
      for (const p of probes) assert.equal(tree.predict(deep, p, d), tree.predict(shallow, p));
    }
    assert.equal(tree.error(deep, pts), 0);
  }
});

test('tree: regions tile the plot and agree with predictions', () => {
  const pts = labeled(40, 3), t = tree.grow(pts, 30);
  for (const d of [0, 2, 4, 30]) {
    const boxes = tree.regions(t, BOX, d);
    near(boxes.reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0), 0), 100);
    for (const b of boxes) assert.equal(tree.predict(t, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, d), b.node.label);
  }
});

test('tree: identical points with different labels stop splitting', () => {
  const t = tree.grow([{ x: 1, y: 1, label: 0 }, { x: 1, y: 1, label: 1 }], 10);
  assert.equal(t.split, null);
});

test('network: backpropagation matches finite differences', () => {
  const pts = labeled(20, 4), s = network.scaler(pts), { w } = network.start(4, seeded(7)), h = 1e-5;
  const g = network.gradient(w, s, pts);
  w.forEach((_, i) => {
    const at = d => network.loss(w.map((x, j) => (j === i ? x + d : x)), s, pts);
    near(g[i], (at(h) - at(-h)) / (2 * h), 1e-6);
  });
});

test('network: learns XOR, which no straight line can', () => {
  const pts = cloud(80, 5).map(p => ({ ...p, label: (p.x > 5) !== (p.y > 5) ? 1 : 0 }));
  const s = network.scaler(pts);
  let state = network.start(8, seeded(3));
  for (let i = 0; i < 2000; i++) state = network.step(state, s, pts, 0.1);
  assert.ok(network.error(state.w, s, pts) < 0.05);
});

test('network: a neuron is at its switching point along its line', () => {
  const pts = labeled(20, 4), s = network.scaler(pts), { w } = network.start(3, seeded(7));
  network.neuronLines(w, s).forEach((l, i) => {
    const x = 3, y = -(l.a * x + l.c) / l.b, k = i * 4;
    near(w[k] * (x - s.mx) / s.sx + w[k + 1] * (y - s.my) / s.sy + w[k + 2], 0, 1e-9);
  });
});

test('split: holds out the same share of each class and loses nothing', () => {
  const pts = cloud(50).map((p, i) => ({ ...p, label: i < 20 ? 0 : 1 })), out = split(pts, 0.4, seeded(2));
  assert.deepEqual(out.map(({ test: _, ...p }) => p), pts);
  assert.equal(out.filter(p => p.test && p.label === 0).length, 8);
  assert.equal(out.filter(p => p.test && p.label === 1).length, 12);
});

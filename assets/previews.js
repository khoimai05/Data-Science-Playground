// Thumbnails on the landing page. Each one runs the demo's real model on fresh random data.
(function () {
  'use strict';
  const { COLORS, rgb, rgba, Plot, gauss, place, moons } = Playground;
  const twoClasses = (n, sd) => Array.from({ length: n }, (_, i) => {
    const c = i % 2 ? 6.7 : 3.3;
    return place(c + gauss(sd), c + gauss(sd), { label: i % 2 });
  });
  const tint = COLORS.classes.map(rgb);
  const dots = (p, points, color) => points.forEach((q, i) => p.dot(q.x, q.y, { radius: 3, shape: q.label, color: color(q, i) }));
  const classColor = q => COLORS.classes[q.label];

  const previews = {
    'linear-regression'() {
      const pts = Array.from({ length: 11 }, (_, i) => place(0.8 + i * 0.84, 2 + 0.6 * (0.8 + i * 0.84) + gauss(1)));
      const s = LinearModel.summarize(pts), w = LinearModel.optimum(s), b = LinearModel.intercept(s, w);
      return p => {
        for (const q of pts) p.line(q.x, q.y, q.x, w.slope * q.x + b, { color: COLORS.red, width: 1 });
        p.line(0, b, 10, w.slope * 10 + b);
        dots(p, pts, () => COLORS.blue);
      };
    },
    'logistic-regression'() {
      const pts = twoClasses(24, 1.3), data = LogisticModel.prepare(pts);
      let w = LogisticModel.zero();
      for (let i = 0; i < 150; i++) w = LogisticModel.step(data, w, 0.5);
      const raw = LogisticModel.toRaw(data, w);
      return p => {
        p.raster(60, (x, y) => {
          const q = LogisticModel.probability(raw, x, y);
          return [...tint[q >= 0.5 ? 1 : 0], Math.abs(q - 0.5) * 170];
        });
        dots(p, pts, classColor);
      };
    },
    knn() {
      const pts = twoClasses(26, 1.9);
      return p => {
        p.raster(80, (x, y) => [...tint[KnnModel.predict(pts, x, y, 1, 'euclidean').label], 60]);
        dots(p, pts, classColor);
      };
    },
    'decision-tree'() {
      const pts = moons(40, 0.5), tree = TreeModel.grow(pts, 4);
      return (p, c) => {
        for (const { node, x0, x1, y0, y1 } of TreeModel.regions(tree, { x0: 0, x1: 10, y0: 0, y1: 10 })) {
          const box = [p.x(x0), p.y(y1), p.x(x1) - p.x(x0), p.y(y0) - p.y(y1)];
          c.fillStyle = rgba(COLORS.classes[node.label], 0.24); c.fillRect(...box);
          c.strokeStyle = '#777'; c.lineWidth = 1; c.strokeRect(...box);
        }
        dots(p, pts, classColor);
      };
    },
    'neural-network'() {
      const pts = Array.from({ length: 36 }, (_, i) => {
        const a = Math.random() * Math.PI * 2, r = i % 2 ? 3.7 : 1.1;
        return place(5 + Math.cos(a) * r + gauss(0.4), 5 + Math.sin(a) * r + gauss(0.4), { label: i % 2 });
      });
      const scale = NetworkModel.scaler(pts);
      let state = NetworkModel.start(6);
      for (let i = 0; i < 500; i++) state = NetworkModel.step(state, scale, pts, 0.2);
      return p => {
        p.raster(60, (x, y) => {
          const q = NetworkModel.probability(state.w, scale, x, y);
          return [...tint[q >= 0.5 ? 1 : 0], Math.abs(q - 0.5) * 170];
        });
        dots(p, pts, classColor);
      };
    },
    kmeans() {
      const hues = ['#338ced', '#e76624', '#00a888'];
      const pts = [[2.6, 3], [7.3, 4], [4.4, 7.8]].flatMap(([x, y]) => Array.from({ length: 10 }, () => place(x + gauss(0.9), y + gauss(0.9))));
      let c = KMeansModel.init(pts, 3), labels;
      for (let i = 0; i < 20; i++) { labels = KMeansModel.assign(pts, c); c = KMeansModel.move(pts, labels, c); }
      return p => {
        pts.forEach((q, i) => p.line(q.x, q.y, c[labels[i]].x, c[labels[i]].y, { color: hues[labels[i]], width: 1 }));
        dots(p, pts, (_, i) => hues[labels[i]]);
        c.forEach(q => p.dot(q.x, q.y, { color: '#fff', radius: 4.5 }));
      };
    },
    pca() {
      const pts = Array.from({ length: 30 }, () => { const t = gauss(2), n = gauss(0.7); return place(5 + t * 0.8 - n * 0.6, 5 + t * 0.6 + n * 0.8); });
      const r = PcaModel.fit(pts);
      return p => {
        dots(p, pts, () => COLORS.muted);
        [[r.angle, r.l1, COLORS.blue], [r.angle + Math.PI / 2, r.l2, COLORS.red]].forEach(([a, l, color]) => {
          const d = Math.sqrt(l) * 2;
          p.line(r.mx - Math.cos(a) * d, r.my - Math.sin(a) * d, r.mx + Math.cos(a) * d, r.my + Math.sin(a) * d, { color, width: 3 });
        });
      };
    },
  };

  for (const canvas of document.querySelectorAll('[data-preview]')) {
    const draw = previews[canvas.dataset.preview]();
    new Plot(canvas, { pad: { l: 0, r: 0, t: 0, b: 0 }, draw: p => p.clip(c => draw(p, c)) });
  }
})();

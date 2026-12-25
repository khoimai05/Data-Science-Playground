// Logistic regression by gradient descent on mean cross-entropy.
// Features are standardized internally so one learning rate suits any data.
(function (root) {
  'use strict';

  function sigmoid(z) {
    return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
  }

  // log(1 + e^z) without overflow
  function softplus(z) { return Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z))); }

  function prepare(points) {
    const n = points.length;
    const mean = key => points.reduce((s, p) => s + p[key], 0) / n;
    const mx = mean('x'), my = mean('y');
    const sd = (key, m) => Math.sqrt(points.reduce((s, p) => s + (p[key] - m) ** 2, 0) / n) || 1;
    const sx = sd('x', mx), sy = sd('y', my);
    const rows = points.map(p => ({ u: (p.x - mx) / sx, v: (p.y - my) / sy, label: p.label }));
    return { mx, my, sx, sy, rows };
  }

  const zero = () => ({ w1: 0, w2: 0, b: 0 });

  function loss(data, w) {
    let total = 0;
    for (const r of data.rows) {
      const z = w.w1 * r.u + w.w2 * r.v + w.b;
      total += softplus(z) - r.label * z;
    }
    return total / data.rows.length;
  }

  function gradient(data, w) {
    const g = zero(), n = data.rows.length;
    for (const r of data.rows) {
      const err = sigmoid(w.w1 * r.u + w.w2 * r.v + w.b) - r.label;
      g.w1 += err * r.u / n; g.w2 += err * r.v / n; g.b += err / n;
    }
    return g;
  }

  function step(data, w, rate) {
    const g = gradient(data, w);
    return { w1: w.w1 - rate * g.w1, w2: w.w2 - rate * g.w2, b: w.b - rate * g.b };
  }

  function hasConverged(data, w) {
    const g = gradient(data, w);
    return Math.hypot(g.w1, g.w2, g.b) < 1e-3;
  }

  // Convert weights back to the original x/y units.
  function toRaw(data, w) {
    const w1 = w.w1 / data.sx, w2 = w.w2 / data.sy;
    return { w1, w2, b: w.b - w1 * data.mx - w2 * data.my };
  }

  function probability(raw, x, y) { return sigmoid(raw.w1 * x + raw.w2 * y + raw.b); }

  function accuracy(raw, points) {
    return points.filter(p => (probability(raw, p.x, p.y) >= 0.5 ? 1 : 0) === p.label).length / points.length;
  }

  const api = { sigmoid, prepare, zero, loss, gradient, step, hasConverged, toRaw, probability, accuracy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LogisticModel = api;
})(globalThis);

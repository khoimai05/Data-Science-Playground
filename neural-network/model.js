// A neural network with one hidden layer, for two classes:
//   probability = sigmoid(c + sum over neurons of v * tanh(wx * x + wy * y + b))
// Trained by backpropagation and gradient descent with momentum.
//
// Weights are one flat array: [wx, wy, b, v] for each neuron, then c.
(function (root) {
  'use strict';

  const MOMENTUM = 0.9;

  function sigmoid(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
  function softplus(z) { return Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z))); }

  // Centre and scale, measured on the training points only.
  function scaler(points) {
    const n = points.length;
    const mx = points.reduce((s, p) => s + p.x, 0) / n, my = points.reduce((s, p) => s + p.y, 0) / n;
    const sx = Math.sqrt(points.reduce((s, p) => s + (p.x - mx) ** 2, 0) / n) || 1;
    const sy = Math.sqrt(points.reduce((s, p) => s + (p.y - my) ** 2, 0) / n) || 1;
    return { mx, my, sx, sy };
  }

  function init(hidden, random = Math.random) {
    const w = [];
    for (let i = 0; i < hidden; i++) for (let j = 0; j < 4; j++) w.push(random() * 2 - 1);
    w.push(0);
    return w;
  }

  // Raw score (before the sigmoid) for a point in the original units
  function score(w, s, x, y) {
    const u = (x - s.mx) / s.sx, v = (y - s.my) / s.sy;
    let z = w[w.length - 1];
    for (let i = 0; i < w.length - 1; i += 4) z += w[i + 3] * Math.tanh(w[i] * u + w[i + 1] * v + w[i + 2]);
    return z;
  }

  function probability(w, s, x, y) { return sigmoid(score(w, s, x, y)); }

  // Mean cross-entropy
  function loss(w, s, points) {
    return points.reduce((t, p) => { const z = score(w, s, p.x, p.y); return t + softplus(z) - p.label * z; }, 0) / points.length;
  }

  // Backpropagation: push each point's error back through the network.
  function gradient(w, s, points) {
    const g = new Array(w.length).fill(0), last = w.length - 1, n = points.length;
    for (const p of points) {
      const u = (p.x - s.mx) / s.sx, v = (p.y - s.my) / s.sy;
      const err = (sigmoid(score(w, s, p.x, p.y)) - p.label) / n;
      for (let i = 0; i < last; i += 4) {
        const a = Math.tanh(w[i] * u + w[i + 1] * v + w[i + 2]);
        const back = err * w[i + 3] * (1 - a * a);
        g[i] += back * u; g[i + 1] += back * v; g[i + 2] += back; g[i + 3] += err * a;
      }
      g[last] += err;
    }
    return g;
  }

  // state = { w, velocity }
  function step(state, s, points, rate) {
    const g = gradient(state.w, s, points);
    const velocity = state.velocity.map((v, i) => MOMENTUM * v - rate * g[i]);
    return { w: state.w.map((x, i) => x + velocity[i]), velocity };
  }

  function start(hidden, random) {
    const w = init(hidden, random);
    return { w, velocity: w.map(() => 0) };
  }

  function error(w, s, points) {
    return points.filter(p => (score(w, s, p.x, p.y) >= 0 ? 1 : 0) !== p.label).length / points.length;
  }

  // Each hidden neuron switches sides along a line a*x + b*y + c = 0, in original units.
  function neuronLines(w, s) {
    const out = [];
    for (let i = 0; i < w.length - 1; i += 4) {
      const a = w[i] / s.sx, b = w[i + 1] / s.sy;
      out.push({ a, b, c: w[i + 2] - a * s.mx - b * s.my, weight: w[i + 3] });
    }
    return out;
  }

  const api = { scaler, start, score, probability, loss, gradient, step, error, neuronLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NetworkModel = api;
})(globalThis);

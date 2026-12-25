// Linear regression by gradient descent on mean squared error.
//
// The line is stored as { slope, height }, where `height` is its value at the
// mean of x. That is the usual "centre x first" trick: it makes the loss a
// round-ish bowl instead of a long thin valley, so descent converges quickly.
(function (root) {
  'use strict';

  function summarize(points) {
    const n = points.length;
    if (n < 2) return null;
    let xMean = 0, yMean = 0;
    for (const p of points) { xMean += p.x / n; yMean += p.y / n; }
    let varX = 0, varY = 0, cov = 0;
    for (const p of points) {
      const dx = p.x - xMean, dy = p.y - yMean;
      varX += dx * dx / n; varY += dy * dy / n; cov += dx * dy / n;
    }
    return { n, xMean, yMean, varX, varY, cov };
  }

  // Mean squared error, expanded so it only needs the summary statistics.
  function mse(s, { slope, height }) {
    return s.varY - 2 * slope * s.cov + slope * slope * s.varX + (height - s.yMean) ** 2;
  }

  function gradient(s, { slope, height }) {
    return { slope: 2 * (slope * s.varX - s.cov), height: 2 * (height - s.yMean) };
  }

  function step(s, params, rate) {
    const g = gradient(s, params);
    return { slope: params.slope - rate * g.slope, height: params.height - rate * g.height };
  }

  // Closed-form answer. Null when every x is the same (a vertical line).
  function optimum(s) {
    return s.varX < 1e-9 ? null : { slope: s.cov / s.varX, height: s.yMean };
  }

  function hasConverged(s, params) {
    const g = gradient(s, params);
    return Math.hypot(g.slope, g.height) < 1e-3;
  }

  // Above this learning rate each step overshoots by more than it corrects.
  function maxStableRate(s) { return 1 / Math.max(s.varX, 1); }

  function intercept(s, { slope, height }) { return height - slope * s.xMean; }

  const api = { summarize, mse, gradient, step, optimum, hasConverged, maxStableRate, intercept };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LinearModel = api;
})(globalThis);

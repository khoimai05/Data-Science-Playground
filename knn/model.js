// K-nearest neighbors for two classes (labels 0 and 1).
(function (root) {
  'use strict';

  const METRICS = {
    euclidean: (dx, dy) => Math.sqrt(dx * dx + dy * dy),
    manhattan: (dx, dy) => Math.abs(dx) + Math.abs(dy),
  };

  // Indices of the k closest points, nearest first. `skip` leaves one point out.
  // Keeps a short sorted list rather than sorting everything: this runs once
  // per pixel of the decision map.
  function nearest(points, x, y, k, metric, skip = -1) {
    const distance = METRICS[metric];
    const idx = [], dist = [];
    for (let i = 0; i < points.length; i++) {
      if (i === skip) continue;
      const d = distance(points[i].x - x, points[i].y - y);
      if (idx.length === k && d >= dist[k - 1]) continue;
      let j = idx.length < k ? idx.length : k - 1;
      while (j > 0 && dist[j - 1] > d) { idx[j] = idx[j - 1]; dist[j] = dist[j - 1]; j--; }
      idx[j] = i; dist[j] = d;
    }
    return idx;
  }

  // Majority vote; an even split goes to the single nearest neighbor.
  function vote(points, neighbors) {
    if (neighbors.length === 0) return null;
    let ones = 0;
    for (const i of neighbors) ones += points[i].label;
    const zeros = neighbors.length - ones;
    const label = ones === zeros ? points[neighbors[0]].label : ones > zeros ? 1 : 0;
    return { label, share: Math.max(ones, zeros) / neighbors.length, zeros, ones };
  }

  function predict(points, x, y, k, metric) {
    return vote(points, nearest(points, x, y, k, metric));
  }

  // Error for k = 1..kMax, two ways:
  //   error: leave-one-out, hiding each point and predicting it from the rest
  //   train: predicting each point while it can still vote for itself
  function errorCurve(points, kMax, metric) {
    const top = Math.min(kMax, points.length - 1);
    if (top < 1) return [];
    const wrong = new Array(top).fill(0), wrongTrain = new Array(top).fill(0);
    points.forEach((p, i) => {
      const order = nearest(points, p.x, p.y, top, metric, i);
      const withSelf = [i, ...order];
      for (let k = 1; k <= top; k++) {
        if (vote(points, order.slice(0, k)).label !== p.label) wrong[k - 1]++;
        if (vote(points, withSelf.slice(0, k)).label !== p.label) wrongTrain[k - 1]++;
      }
    });
    return wrong.map((w, i) => ({ k: i + 1, error: w / points.length, train: wrongTrain[i] / points.length }));
  }

  const api = { nearest, vote, predict, errorCurve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KnnModel = api;
})(globalThis);

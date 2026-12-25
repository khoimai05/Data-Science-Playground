// K-means (Lloyd's algorithm) with k-means++ or plain random starts.
(function (root) {
  'use strict';

  const sq = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

  function closest(centroids, p) {
    let best = 0, bestD = Infinity;
    for (let i = 0; i < centroids.length; i++) {
      const d = sq(centroids[i], p);
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, distance: bestD };
  }

  // Pick k starting centroids from the data. Never returns duplicates, so the
  // result is shorter than k when there are fewer than k distinct points.
  //   'plusplus': each pick is weighted by squared distance to those already chosen
  //   'random':   each remaining point is equally likely
  function init(points, k, method = 'plusplus', random = Math.random) {
    const chosen = [];
    while (chosen.length < k) {
      const weights = points.map(p => {
        const d = chosen.length ? closest(chosen, p).distance : 1;
        return method === 'plusplus' ? d : (d > 0 ? 1 : 0);
      });
      const total = weights.reduce((a, b) => a + b, 0);
      if (total === 0) break;
      let r = random() * total, pick = -1;
      for (let i = 0; i < points.length; i++) {
        if (weights[i] === 0) continue;
        pick = i;
        r -= weights[i];
        if (r < 0) break;
      }
      chosen.push({ x: points[pick].x, y: points[pick].y });
    }
    return chosen;
  }

  function assign(points, centroids) { return points.map(p => closest(centroids, p).index); }

  // Move each centroid to the mean of its points; one with no points stays put.
  function move(points, labels, centroids) {
    return centroids.map((c, i) => {
      let x = 0, y = 0, n = 0;
      points.forEach((p, j) => { if (labels[j] === i) { x += p.x; y += p.y; n++; } });
      return n ? { x: x / n, y: y / n } : { ...c };
    });
  }

  function wcss(points, labels, centroids) {
    return points.reduce((s, p, i) => s + sq(p, centroids[labels[i]]), 0);
  }

  // Edges between regions: for each pair of centroids, the part of their
  // perpendicular bisector that is not closer to some third centroid.
  function borders(centroids, reach = 50) {
    const out = [];
    centroids.forEach((a, i) => centroids.slice(i + 1).forEach(b => {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, len = Math.sqrt(sq(a, b));
      if (len < 1e-9) return;
      const dx = -(b.y - a.y) / len, dy = (b.x - a.x) / len;
      let lo = -reach, hi = reach;
      for (const c of centroids) {
        if (c === a || c === b) continue;
        // Keep t where |m + t*d - a|^2 <= |m + t*d - c|^2, which is slope * t <= limit
        const slope = 2 * (dx * (c.x - a.x) + dy * (c.y - a.y));
        const limit = sq(c, { x: mx, y: my }) - sq(a, { x: mx, y: my });
        if (Math.abs(slope) < 1e-12) { if (limit < 0) hi = lo; }
        else if (slope > 0) hi = Math.min(hi, limit / slope);
        else lo = Math.max(lo, limit / slope);
      }
      if (hi > lo) out.push([{ x: mx + dx * lo, y: my + dy * lo }, { x: mx + dx * hi, y: my + dy * hi }]);
    }));
    return out;
  }

  const api = { init, assign, move, wcss, closest, borders };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.KMeansModel = api;
})(globalThis);

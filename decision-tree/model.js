// Decision tree for two classes: greedy splits that reduce Gini impurity most.
//
// Greedy splitting never revisits a choice, so a depth-3 tree is just the top
// three levels of a deeper one. We grow once and cut off at `depth` when reading.
(function (root) {
  'use strict';

  // 0 = all one class, 0.5 = an even mix
  function gini(ones, n) { const p = ones / n; return 2 * p * (1 - p); }

  // Best "feature < threshold" cut, or null if no cut separates any two points.
  function bestSplit(points) {
    const n = points.length, total = points.reduce((s, p) => s + p.label, 0);
    let best = null;
    for (const feature of ['x', 'y']) {
      const sorted = [...points].sort((a, b) => a[feature] - b[feature]);
      let ones = 0;
      for (let i = 1; i < n; i++) {
        ones += sorted[i - 1].label;
        const lo = sorted[i - 1][feature], hi = sorted[i][feature];
        const threshold = (lo + hi) / 2;
        if (!(lo < threshold)) continue; // equal values can't be separated
        const impurity = (i * gini(ones, i) + (n - i) * gini(total - ones, n - i)) / n;
        if (!best || impurity < best.impurity - 1e-12) best = { feature, threshold, impurity };
      }
    }
    return best;
  }

  function grow(points, maxDepth, depth = 0, parentLabel = 0) {
    if (!points.length) return null;
    const n = points.length, ones = points.reduce((s, p) => s + p.label, 0);
    const label = ones * 2 === n ? parentLabel : ones * 2 > n ? 1 : 0;
    const node = { depth, n, ones, label, split: null };
    if (depth < maxDepth && ones > 0 && ones < n) {
      const split = bestSplit(points);
      if (split) {
        const { feature, threshold } = split;
        node.split = { feature, threshold };
        node.low = grow(points.filter(p => p[feature] < threshold), maxDepth, depth + 1, label);
        node.high = grow(points.filter(p => p[feature] >= threshold), maxDepth, depth + 1, label);
      }
    }
    return node;
  }

  // Nodes visited on the way down, ending at the one that makes the prediction.
  function path(tree, p, depth = Infinity) {
    const nodes = [tree];
    let node = tree;
    while (node.split && node.depth < depth) {
      node = p[node.split.feature] < node.split.threshold ? node.low : node.high;
      nodes.push(node);
    }
    return nodes;
  }

  function predict(tree, p, depth) { return path(tree, p, depth).pop().label; }

  function error(tree, points, depth) {
    return points.filter(p => predict(tree, p, depth) !== p.label).length / points.length;
  }

  // The boxes the tree cuts `box` into at this depth: [{ node, x0, x1, y0, y1 }]
  function regions(tree, box, depth = Infinity) {
    if (!tree.split || tree.depth >= depth) return [{ node: tree, ...box }];
    const { feature, threshold } = tree.split;
    return [
      ...regions(tree.low, { ...box, [feature + '1']: threshold }, depth),
      ...regions(tree.high, { ...box, [feature + '0']: threshold }, depth),
    ];
  }

  function height(tree) { return tree.split ? 1 + Math.max(height(tree.low), height(tree.high)) : 0; }

  const api = { gini, bestSplit, grow, path, predict, error, regions, height };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TreeModel = api;
})(globalThis);

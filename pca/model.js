// Principal component analysis of 2-D points, via the closed-form
// eigendecomposition of the 2x2 covariance matrix.
(function (root) {
  'use strict';

  function fit(points) {
    const n = points.length;
    if (n < 2) return null;
    let mx = 0, my = 0;
    for (const p of points) { mx += p.x / n; my += p.y / n; }
    let cxx = 0, cyy = 0, cxy = 0;
    for (const p of points) {
      const dx = p.x - mx, dy = p.y - my;
      cxx += dx * dx / n; cyy += dy * dy / n; cxy += dx * dy / n;
    }
    const total = cxx + cyy;
    if (total < 1e-12) return null; // every point in the same place

    const half = Math.hypot((cxx - cyy) / 2, cxy);
    const l1 = total / 2 + half, l2 = Math.max(0, total / 2 - half);
    // Direction of PC1, in (-90, 90] degrees. PC2 is this plus 90 degrees.
    const angle = Math.atan2(2 * cxy, cxx - cyy) / 2;
    return { mx, my, cxx, cyy, cxy, l1, l2, total, angle };
  }

  // Fraction of the total variance kept when projecting onto an axis at `angle`.
  function shareAlong(r, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return (r.cxx * c * c + 2 * r.cxy * c * s + r.cyy * s * s) / r.total;
  }

  // Rotate a point about the mean by -angle; at r.angle this gives (PC1, PC2) scores.
  function rotate(r, p, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const dx = p.x - r.mx, dy = p.y - r.my;
    return { x: dx * c + dy * s, y: -dx * s + dy * c };
  }

  const api = { fit, shareAlong, rotate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PcaModel = api;
})(globalThis);

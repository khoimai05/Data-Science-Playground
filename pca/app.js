(function () {
  'use strict';
  const { COLORS, FONT, $, Plot, LineChart, editable, status, choice, slider, gauss, place, reducedMotion } = Playground;
  const Model = PcaModel;
  const RAD = Math.PI / 180;

  let points = [], pca = null;
  let ownAxis = null;       // angle in degrees chosen with the slider, null = follow PC1
  let view = 'original';
  let turn = 0;             // 0 = original axes, 1 = fully rotated into PC space
  let frame = 0;

  const line = (n, angle, long, short) => Array.from({ length: n }, () => {
    const a = gauss(long), b = gauss(short), c = Math.cos(angle * RAD), s = Math.sin(angle * RAD);
    return place(5 + a * c - b * s, 5 + a * s + b * c);
  });
  const samples = {
    diagonal: () => line(50, 42, 2.1, 0.5),
    wide: () => line(50, -12, 2.2, 0.9),
    ring: () => Array.from({ length: 50 }, (_, i) => {
      const a = i / 50 * Math.PI * 2, r = 3 + gauss(0.2);
      return place(5 + Math.cos(a) * r, 5 + Math.sin(a) * r);
    }),
    blobs: () => [[2.5, 2.8], [7.5, 7.2], [3.4, 5.6]].flatMap(([x, y]) =>
      Array.from({ length: 16 }, () => place(x + gauss(0.6), y + gauss(0.6)))),
  };

  const axisAngle = () => (ownAxis === null ? pca.angle : ownAxis * RAD);
  const degrees = a => ((Math.round(a / RAD) % 180) + 180) % 180;

  const plot = new Plot($('plot'), { draw(p) {
    if (!pca) {
      p.grid();
      for (const q of points) p.dot(q.x, q.y, { color: COLORS.muted });
      return;
    }
    // Turning into PC space: rotate about the mean while the mean slides to the origin
    const angle = pca.angle * turn, ox = pca.mx * (1 - turn), oy = pca.my * (1 - turn);
    const at = q => { const r = Model.rotate(pca, q, angle); return { x: r.x + ox, y: r.y + oy }; };
    p.grid();
    p.clip(c => {
      const axis = axisAngle(), ax = Math.cos(axis), ay = Math.sin(axis);
      const along = t => at({ x: pca.mx + ax * t, y: pca.my + ay * t });
      const a = along(-20), b = along(20);
      p.line(a.x, a.y, b.x, b.y, { color: COLORS.axis, width: 1.5 });
      for (const q of points) {
        const t = (q.x - pca.mx) * ax + (q.y - pca.my) * ay, from = at(q), to = along(t);
        p.line(from.x, from.y, to.x, to.y, { color: 'rgba(255,255,255,0.16)', width: 1 });
        p.dot(to.x, to.y, { color: '#fff', radius: 3 });
      }
      for (const q of points) { const r = at(q); p.dot(r.x, r.y, { color: COLORS.muted }); }
      arrow(p, at, pca.angle, Math.sqrt(pca.l1) * 2, COLORS.blue, 'PC1');
      arrow(p, at, pca.angle + Math.PI / 2, Math.sqrt(pca.l2) * 2, COLORS.red, 'PC2');
    });
  } });

  // Arrow from the mean, two standard deviations long
  function arrow(p, at, angle, length, color, name) {
    const c = p.ctx, o = at({ x: pca.mx, y: pca.my });
    const e = at({ x: pca.mx + Math.cos(angle) * length, y: pca.my + Math.sin(angle) * length });
    const x = p.x(e.x), y = p.y(e.y), dx = x - p.x(o.x), dy = y - p.y(o.y), len = Math.hypot(dx, dy);
    if (len < 8) return;
    const ux = dx / len, uy = dy / len;
    p.line(o.x, o.y, e.x, e.y, { color, width: 3 });
    c.beginPath(); c.moveTo(x + ux * 6, y + uy * 6);
    c.lineTo(x - ux * 7 - uy * 6, y - uy * 7 + ux * 6); c.lineTo(x - ux * 7 + uy * 6, y - uy * 7 - ux * 6);
    c.closePath(); c.fillStyle = color; c.fill();
    c.font = FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 4; c.strokeStyle = COLORS.surface; c.fillStyle = '#fff';
    c.strokeText(name, x + ux * 22, y + uy * 18); c.fillText(name, x + ux * 22, y + uy * 18);
  }

  const chart = new LineChart($('chart'), {
    xLabel: 'axis angle', empty: 'add at least 2 points', yFormat: v => `${Math.round(v * 100)}%`,
    xTicks: [0, 45, 90, 135, 180], xFormat: v => `${v}°`,
    describe: p => `${p.x}°: keeps ${(p.y * 100).toFixed(1)}%`,
  });
  const axisSlider = slider('axis', v => { ownAxis = v; render(); }, v => `${v}°`);

  function setView() {
    const full = pca ? Math.max(1, ...points.map(q => { const r = Model.rotate(pca, q, pca.angle); return Math.max(Math.abs(r.x), Math.abs(r.y)); })) * 1.15 : 5;
    plot.bounds = { x0: -full * turn, x1: 10 + (full - 10) * turn, y0: -full * turn, y1: 10 + (full - 10) * turn };
    plot.xLabel = turn === 1 && pca ? 'PC1 score' : '';
    plot.yLabel = turn === 1 && pca ? 'PC2 score' : '';
  }

  function render() {
    pca = Model.fit(points);
    setView();
    if (pca && ownAxis === null) axisSlider.set(degrees(pca.angle));
    $('axis').disabled = !pca;
    const share = [pca ? pca.l1 / pca.total : null, pca ? pca.l2 / pca.total : null];
    share.forEach((s, i) => {
      $(`ev${i + 1}`).textContent = s === null ? '–' : `${(s * 100).toFixed(1)}%`;
      $(`bar${i + 1}`).style.width = `${(s || 0) * 100}%`;
    });
    chart.set(pca ? Array.from({ length: 181 }, (_, d) => ({ x: d, y: Model.shareAlong(pca, d * RAD) })) : [],
      { mark: axisSlider(), y1: 1.05 });
    if (!points.length) status('Click the plot to add points.');
    else if (!pca) status('Add at least 2 points in different places.');
    else {
      const kept = `${(Model.shareAlong(pca, axisAngle()) * 100).toFixed(1)}%`;
      status(ownAxis === null ? `PC1 is at ${degrees(pca.angle)}° and keeps ${kept} of the variance.`
        : `An axis at ${ownAxis}° keeps ${kept}. PC1, at ${degrees(pca.angle)}°, keeps ${(share[0] * 100).toFixed(1)}%.`);
    }
    plot.render();
  }

  const selectView = choice($('viewChoice'), v => {
    view = v;
    cancelAnimationFrame(frame);
    const from = turn, to = v === 'pca' ? 1 : 0, began = performance.now(), length = reducedMotion() ? 0 : 700;
    (function animate(now) {
      const t = length ? Math.min(1, Math.max(0, now - began) / length) : 1, eased = t * t * (3 - 2 * t);
      turn = from + (to - from) * eased;
      setView();
      plot.render();
      if (t < 1) frame = requestAnimationFrame(animate);
    })(began);
    $('hint').hidden = v === 'pca';
    $('pcaHint').hidden = v !== 'pca';
  });

  // Adding or moving a point re-fits the axes, so editing is only offered in the original view.
  editable(plot, {
    enabled: () => view === 'original' && turn === 0,
    points: () => points,
    add: p => { points = [...points, p]; render(); },
    move: (i, p) => { points = points.map((q, j) => (j === i ? p : q)); render(); },
    remove: i => { points = points.filter((_, j) => j !== i); render(); },
  });
  $('snapBtn').addEventListener('click', () => { ownAxis = null; render(); });
  for (const key of Object.keys(samples)) $(key).addEventListener('click', () => { points = samples[key](); ownAxis = null; render(); });
  $('clearBtn').addEventListener('click', () => {
    points = []; ownAxis = null; cancelAnimationFrame(frame); view = 'original'; turn = 0;
    selectView('original'); $('hint').hidden = false; $('pcaHint').hidden = true;
    render();
  });
  points = samples.diagonal();
  render();
})();

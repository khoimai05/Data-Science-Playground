// Shared plotting and interaction code for every demo.
// Loaded as a classic script (not a module) so pages also work from file://.
(function (root) {
  'use strict';

  const COLORS = {
    text: '#d4d4d4', muted: '#9a9a9a', grid: '#1a1a1a', axis: '#3a3a3a', surface: '#0e0e0e',
    blue: '#3987e5', red: '#e66767',
    classes: ['#3987e5', '#e66767'],
  };
  const FONT = '11px "JetBrains Mono", monospace';
  const HIT_RADIUS = 11;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const $ = id => document.getElementById(id);

  function rgba(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  }

  function ticks(lo, hi, count = 5) {
    const raw = (hi - lo) / count;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const unit = [1, 2, 5, 10].find(u => u * mag >= raw * 0.99) * mag;
    const out = [];
    for (let i = Math.ceil(lo / unit - 1e-9); i * unit <= hi + unit * 1e-6; i++) out.push(+(i * unit).toFixed(10));
    return out;
  }

  // A canvas with data coordinates. Sharp on high-DPI screens, follows its CSS size.
  class Plot {
    constructor(canvas, { bounds, pad, draw, xLabel = '', yLabel = '', tickCount = 5, xTicks = null, xWhole = false, xFormat = String, yFormat = String }) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.bounds = bounds || { x0: 0, x1: 10, y0: 0, y1: 10 };
      // left + right == top + bottom, so a square canvas has equal x and y scales
      this.pad = pad || { l: 34, r: 12, t: 12, b: 34 };
      Object.assign(this, { draw, xLabel, yLabel, tickCount, xTicks, xWhole, xFormat, yFormat });
      this.cursor = null;
      new ResizeObserver(() => this.resize()).observe(canvas);
      if (document.fonts) document.fonts.ready.then(() => this.render());
      this.resize();
    }
    resize() {
      const dpr = window.devicePixelRatio || 1;
      this.w = this.canvas.clientWidth;
      this.h = this.canvas.clientHeight;
      this.canvas.width = Math.round(this.w * dpr);
      this.canvas.height = Math.round(this.h * dpr);
      this.paint();
    }
    get pw() { return this.w - this.pad.l - this.pad.r; }
    get ph() { return this.h - this.pad.t - this.pad.b; }
    x(v) { return this.pad.l + (v - this.bounds.x0) / (this.bounds.x1 - this.bounds.x0) * this.pw; }
    y(v) { return this.pad.t + (this.bounds.y1 - v) / (this.bounds.y1 - this.bounds.y0) * this.ph; }
    toData(px, py) {
      const b = this.bounds;
      return {
        x: b.x0 + (px - this.pad.l) / this.pw * (b.x1 - b.x0),
        y: b.y1 - (py - this.pad.t) / this.ph * (b.y1 - b.y0),
      };
    }
    contains(px, py) {
      return px >= this.pad.l && px <= this.w - this.pad.r && py >= this.pad.t && py <= this.h - this.pad.b;
    }
    // Coalesce any number of render() calls into one paint per frame.
    render() {
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => { this.frame = 0; this.paint(); });
    }
    paint() {
      if (this.pw <= 0 || this.ph <= 0) return;
      const dpr = window.devicePixelRatio || 1;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.clearRect(0, 0, this.w, this.h);
      this.draw(this);
      if (this.cursor) this.drawCursor();
    }
    // Run fn with drawing limited to the plot area.
    clip(fn) {
      const c = this.ctx;
      c.save();
      c.beginPath(); c.rect(this.pad.l, this.pad.t, this.pw, this.ph); c.clip();
      fn(c);
      c.restore();
    }
    grid() {
      const c = this.ctx, b = this.bounds;
      const xs = this.xTicks || ticks(b.x0, b.x1, this.tickCount).filter(v => !this.xWhole || Number.isInteger(v)), ys = ticks(b.y0, b.y1, this.tickCount);
      const bottom = this.h - this.pad.b, right = this.w - this.pad.r;
      c.lineWidth = 1; c.strokeStyle = COLORS.grid;
      for (const v of xs) if (v <= b.x1) this.segment(this.x(v), this.pad.t, this.x(v), bottom);
      for (const v of ys) this.segment(this.pad.l, this.y(v), right, this.y(v));
      c.strokeStyle = COLORS.axis;
      this.segment(this.pad.l, this.pad.t, this.pad.l, bottom);
      this.segment(this.pad.l, bottom, right, bottom);
      c.font = FONT; c.fillStyle = COLORS.muted;
      c.textBaseline = 'top'; c.textAlign = 'center';
      for (const v of xs) if (v <= b.x1) c.fillText(this.xFormat(v), this.x(v), bottom + 6);
      c.textBaseline = 'middle'; c.textAlign = 'right';
      for (const v of ys) c.fillText(this.yFormat(v), this.pad.l - 7, this.y(v));
      if (this.xLabel) {
        c.textAlign = 'center'; c.textBaseline = 'bottom';
        c.fillText(this.xLabel, this.pad.l + this.pw / 2, this.h - 1);
      }
      if (this.yLabel) {
        c.save(); c.translate(1, this.pad.t + this.ph / 2); c.rotate(-Math.PI / 2);
        c.textAlign = 'center'; c.textBaseline = 'top'; c.fillText(this.yLabel, 0, 0);
        c.restore();
      }
    }
    segment(x1, y1, x2, y2) {
      const c = this.ctx;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    }
    // Segment in data coordinates
    line(x1, y1, x2, y2, { color = COLORS.text, width = 2, dash = [] } = {}) {
      const c = this.ctx;
      c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash);
      this.segment(this.x(x1), this.y(y1), this.x(x2), this.y(y2));
      c.setLineDash([]);
    }
    // Class is shown by shape as well as color: 0 = circle, 1 = diamond.
    dot(x, y, { color = COLORS.text, radius = 5, shape = 0, ring = null, hollow = false } = {}) {
      const c = this.ctx, px = this.x(x), py = this.y(y);
      c.beginPath();
      if (shape === 1) {
        const r = radius * 1.3;
        c.moveTo(px, py - r); c.lineTo(px + r, py); c.lineTo(px, py + r); c.lineTo(px - r, py); c.closePath();
      } else c.arc(px, py, radius, 0, Math.PI * 2);
      if (hollow) {
        c.fillStyle = COLORS.surface; c.fill();
        c.lineWidth = 2; c.strokeStyle = color; c.stroke();
      } else {
        c.fillStyle = color; c.fill();
        c.lineWidth = 1.5; c.strokeStyle = COLORS.surface; c.stroke();
      }
      if (ring) {
        c.beginPath(); c.arc(px, py, radius + 4.5, 0, Math.PI * 2);
        c.strokeStyle = ring; c.stroke();
      }
    }
    // Fill the plot area from a function of data coordinates returning [r, g, b, a].
    raster(size, colorAt) {
      if (!this.buffer) this.buffer = document.createElement('canvas');
      const buf = this.buffer, c = buf.getContext('2d'), b = this.bounds;
      buf.width = buf.height = size;
      const img = c.createImageData(size, size);
      for (let j = 0, k = 0; j < size; j++) {
        const y = b.y1 - (j + 0.5) / size * (b.y1 - b.y0);
        for (let i = 0; i < size; i++, k += 4) {
          img.data.set(colorAt(b.x0 + (i + 0.5) / size * (b.x1 - b.x0), y), k);
        }
      }
      c.putImageData(img, 0, 0);
      this.ctx.drawImage(buf, this.pad.l, this.pad.t, this.pw, this.ph);
    }
    drawCursor() {
      const c = this.ctx, px = this.x(this.cursor.x), py = this.y(this.cursor.y);
      c.strokeStyle = '#fff'; c.lineWidth = 1.5;
      this.segment(px - 10, py, px + 10, py); this.segment(px, py - 10, px, py + 10);
    }
  }

  // Click to add, drag to move, right-click or drag off the plot to remove.
  // Keyboard: arrows move a crosshair, Enter adds, Delete removes.
  // `edit` supplies { points(), add(p), move(i, p), remove(i), enabled(), hover(p) };
  // only points() and add() are required.
  function editable(plot, edit) {
    const el = plot.canvas;
    const enabled = () => !edit.enabled || edit.enabled();
    const local = e => { const r = el.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    const inside = p => ({
      x: clamp(p.x, plot.bounds.x0, plot.bounds.x1),
      y: clamp(p.y, plot.bounds.y0, plot.bounds.y1),
    });
    function hit(px, py) {
      let best = -1, bestD = HIT_RADIUS;
      edit.points().forEach((p, i) => {
        const d = Math.hypot(plot.x(p.x) - px, plot.y(p.y) - py);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    }
    let drag = null;

    el.tabIndex = 0;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !enabled()) return;
      const { px, py } = local(e);
      drag = { index: hit(px, py), px, py, moved: false, out: false };
      if (drag.index >= 0) el.setPointerCapture(e.pointerId);
    });
    // Dragging a point must not scroll the page; touching empty space still can.
    el.addEventListener('touchstart', e => {
      const { px, py } = local(e.touches[0]);
      if (enabled() && hit(px, py) >= 0) e.preventDefault();
    }, { passive: false });
    el.addEventListener('pointermove', e => {
      const { px, py } = local(e);
      if (drag) {
        if (Math.hypot(px - drag.px, py - drag.py) > 4) drag.moved = true;
        if (drag.moved && drag.index >= 0) {
          drag.out = px < -8 || py < -8 || px > plot.w + 8 || py > plot.h + 8;
          edit.move(drag.index, inside(plot.toData(px, py)));
        }
      } else if (enabled()) {
        el.style.cursor = hit(px, py) >= 0 ? 'grab' : plot.contains(px, py) ? 'crosshair' : 'default';
      } else el.style.cursor = 'default';
      if (edit.hover) edit.hover(plot.contains(px, py) ? plot.toData(px, py) : null);
    });
    el.addEventListener('pointerup', e => {
      const { px, py } = local(e), d = drag;
      drag = null;
      if (!d || !enabled()) return;
      if (d.index >= 0) { if (d.out && edit.remove) edit.remove(d.index); }
      else if (!d.moved && plot.contains(px, py)) edit.add(plot.toData(px, py));
    });
    el.addEventListener('pointercancel', () => { drag = null; });
    el.addEventListener('pointerleave', () => { if (edit.hover) edit.hover(null); });
    el.addEventListener('contextmenu', e => {
      if (!edit.remove) return;
      e.preventDefault();
      const { px, py } = local(e), i = hit(px, py);
      if (enabled() && i >= 0) { drag = null; edit.remove(i); }
    });

    const setCursor = p => { plot.cursor = p; if (edit.hover) edit.hover(p); plot.render(); };
    el.addEventListener('blur', () => { if (plot.cursor) setCursor(null); });
    el.addEventListener('keydown', e => {
      if (!enabled()) return;
      const b = plot.bounds, move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (move) {
        const from = plot.cursor || { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, n = e.shiftKey ? 10 : 40;
        setCursor(inside({ x: from.x + move[0] * (b.x1 - b.x0) / n, y: from.y + move[1] * (b.y1 - b.y0) / n }));
      } else if (plot.cursor && (e.key === 'Enter' || e.key === ' ')) {
        edit.add({ ...plot.cursor });
      } else if (plot.cursor && (e.key === 'Delete' || e.key === 'Backspace') && edit.remove) {
        const i = hit(plot.x(plot.cursor.x), plot.y(plot.cursor.y));
        if (i >= 0) edit.remove(i);
      } else return;
      e.preventDefault();
    });
  }

  // Line chart with a hover readout. Call set() with new data.
  // Points are { x, y }. If they also have `train`, that is drawn as a second,
  // dashed line, so held-out and training results can be compared.
  class LineChart {
    constructor(canvas, { xLabel, yFormat = v => v.toFixed(2), describe, empty = '', xTicks = null, xFormat = String }) {
      this.points = []; this.mark = null; this.hoverIndex = -1;
      this.describe = describe; this.empty = empty;
      this.plot = new Plot(canvas, {
        bounds: { x0: 0, x1: 1, y0: 0, y1: 1 }, pad: { l: 44, r: 12, t: 12, b: 36 },
        xLabel, yFormat, xTicks, xFormat, xWhole: true, tickCount: 4, draw: p => this.draw(p),
      });
      canvas.addEventListener('pointermove', e => {
        const px = e.clientX - canvas.getBoundingClientRect().left;
        let best = -1, bestD = Infinity;
        this.points.forEach((p, i) => { const d = Math.abs(this.plot.x(p.x) - px); if (d < bestD) { bestD = d; best = i; } });
        this.hoverIndex = best; this.plot.render();
      });
      canvas.addEventListener('pointerleave', () => { this.hoverIndex = -1; this.plot.render(); });
    }
    // mark: x position to highlight
    set(points, { mark = null, y0 = 0, y1 = null, x1 = null } = {}) {
      this.points = points; this.mark = mark;
      if (this.hoverIndex >= points.length) this.hoverIndex = -1;
      if (points.length) {
        const top = y1 !== null ? y1 : Math.max(...points.map(p => Math.max(p.y, p.train || 0))) * 1.08 || 1;
        const start = points[0].x, end = x1 !== null ? x1 : points[points.length - 1].x;
        this.plot.bounds = { x0: start, x1: Math.max(end, start + 1), y0, y1: top };
      }
      this.plot.render();
    }
    draw(p) {
      const c = p.ctx;
      if (!this.points.length) {
        c.font = FONT; c.fillStyle = COLORS.muted; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(this.empty, p.w / 2, p.h / 2);
        return;
      }
      p.grid();
      p.clip(() => {
        const trace = (key, color, dash) => {
          c.beginPath();
          this.points.forEach((q, i) => (i ? c.lineTo(p.x(q.x), p.y(q[key])) : c.moveTo(p.x(q.x), p.y(q[key]))));
          c.strokeStyle = color; c.lineWidth = 2; c.lineJoin = 'round';
          c.setLineDash(dash); c.stroke(); c.setLineDash([]);
        };
        const pair = this.points[0].train !== undefined;
        if (pair) trace('train', COLORS.muted, [5, 4]);
        if (this.points[0].y !== null) trace('y', pair ? '#fff' : COLORS.blue, []);
      });
      const marked = this.points.find(q => q.x === this.mark);
      if (marked && marked.train !== undefined) p.dot(marked.x, marked.train, { color: COLORS.muted });
      if (marked && marked.y !== null) p.dot(marked.x, marked.y, { color: COLORS.text });
      const h = this.points[this.hoverIndex];
      if (h) {
        p.line(h.x, p.bounds.y0, h.x, p.bounds.y1, { color: COLORS.axis, width: 1 });
        const top = h.y === null ? h.train : h.y;
        p.dot(h.x, top, { color: h.train === undefined ? COLORS.blue : '#fff' });
        const text = this.describe(h);
        c.font = FONT;
        const tw = c.measureText(text).width + 12;
        const tx = clamp(p.x(h.x) - tw / 2, p.pad.l + 2, p.w - tw - 2), ty = p.y(top) > p.pad.t + 34 ? p.pad.t : p.h - p.pad.b - 24;
        c.fillStyle = '#242424'; c.fillRect(tx, ty, tw, 20);
        c.fillStyle = COLORS.text; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(text, tx + 6, ty + 10);
      }
    }
  }

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Repeats tick() until it returns false. The button starts and stops it.
  // With reduced motion the run finishes at once instead of animating.
  function runner({ button, begin, tick, delay = 0, render }) {
    const label = button.textContent;
    let timer = null;
    const cancel = () => { if (delay) clearTimeout(timer); else cancelAnimationFrame(timer); };
    function stop() { if (timer !== null) cancel(); timer = null; button.textContent = label; }
    function loop() {
      timer = null;
      const more = tick(); render();
      if (more) timer = delay ? setTimeout(loop, delay) : requestAnimationFrame(loop);
      else stop();
    }
    function start() {
      if (!begin()) { render(); return; }
      if (reducedMotion()) { for (let i = 0; i < 5000 && tick(); i++); render(); return; }
      button.textContent = 'pause';
      loop();
    }
    button.addEventListener('click', () => (timer !== null ? stop() : start()));
    return { stop, start };
  }

  // Visible readout. Screen readers only hear final results, not every frame.
  function status(text, { final = true } = {}) {
    $('message').textContent = text;
    if (final) $('announce').textContent = text;
  }

  // Wire a group of buttons inside `el` as a single choice, using data-value.
  function choice(el, onChange) {
    const buttons = [...el.querySelectorAll('button')];
    const select = value => buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
    buttons.forEach(b => b.addEventListener('click', () => { select(b.dataset.value); onChange(b.dataset.value); }));
    return select;
  }

  // Range input with a visible value. Returns a function giving the number.
  function slider(id, onChange, format = String) {
    const input = $(id), out = $(id + 'Value');
    const show = () => { out.textContent = format(+input.value); };
    input.addEventListener('input', () => { show(); onChange(+input.value); });
    show();
    return Object.assign(() => +input.value, { set(v) { input.value = v; show(); } });
  }

  // Normally distributed noise
  function gauss(sd = 1, random = Math.random) {
    return sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  }
  // Keep generated points on the 0-10 plot
  const place = (x, y, extra) => ({ x: clamp(x, 0.2, 9.8), y: clamp(y, 0.2, 9.8), ...extra });

  // Two interleaved half circles, one per class
  const moons = (n, noise) => Array.from({ length: n }, (_, i) => {
    const a = Math.random() * Math.PI, one = i % 2;
    return place((one ? 6.3 - 2.7 * Math.cos(a) : 3.7 + 2.7 * Math.cos(a)) + gauss(noise),
      (one ? 5.7 - 2.9 * Math.sin(a) : 4.3 + 2.9 * Math.sin(a)) + gauss(noise), { label: one });
  });

  // Mark a random share of each class as test points, held out from training.
  function split(points, share = 0.4, random = Math.random) {
    const test = new Set();
    for (const label of [0, 1]) {
      const pool = points.filter(p => p.label === label);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      pool.slice(0, Math.floor(pool.length * share)).forEach(p => test.add(p));
    }
    return points.map(p => ({ ...p, test: test.has(p) }));
  }

  root.Playground = { COLORS, FONT, $, rgb, rgba, clamp, Plot, LineChart, editable, runner, status, choice, slider, gauss, place, moons, split, reducedMotion };
})(globalThis);

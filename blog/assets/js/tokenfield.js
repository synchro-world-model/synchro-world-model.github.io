/* ==========================================================================
   TokenField — the lead animation of every post on this site.

   Idea: everything is tokens. One persistent set of dots (default 1,024)
   never disappears; it re-forms from scene to scene. Three signatures:
     1. A post opens by denoising its own title out of noise ('denoise').
     2. Scenes change behind a blue scan line that sweeps the frame ('scan').
     3. Leftover dots become a faint dot grid, graph paper made of tokens.
   It renders live on a canvas, so it is crisp at any size, chapters are
   clickable, and every caption and label follows the page language.

   ------------------------------------------------------------------------
   Usage
     <figure class="tf" id="lead"></figure>
     TokenField.mount(document.getElementById('lead'), {
       count: 1024, aspect: 16 / 9, aspectNarrow: 4 / 3,
       staticScene: 6,               // shown when the reader prefers less motion
       scenes: [ scene, scene, ... ]
     });

   A scene
     {
       label:   { en, zh },          // chapter name under the canvas
       caption: { en, zh },          // one sentence above the canvas
       duration: 5000,               // ms on screen
       enter: 'scan' | 'denoise',    // how the dots arrive (default 'scan')
       layout(api) -> [{ x, y, c, r, a }, ...]
                                     // targets in CSS px; c is a palette key
                                     // or [r, g, b]; fewer than count → the
                                     // rest hide (or use api.L.backdrop)
       fx(api, t, ms)                // optional, every frame: write api.hl[i]
                                     // (highlight 0..1) and api.vis[i]
                                     // (visibility 0..1) by target index i
       overlay(ctx, api, t, k)       // optional, every frame: axes and labels;
                                     // t = scene time 0..1, k = fade-in 0..1
     }

   api: W, H, n, narrow, lang, t(en, zh) or t({en, zh}), targets, meta,
        hl, vis, L (layout helpers), ease, color(key), label(), line(),
        font(size, weight)
   ========================================================================== */
(() => {
  'use strict';

  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SCAN_MS = 1100;

  const PALETTE = {
    ink: [32, 33, 36], ink2: [60, 64, 67], ink3: [95, 99, 104],
    mute: [154, 160, 166], faint: [189, 193, 198], ghost: [214, 217, 222],
    acc: [26, 115, 232], accMid: [124, 172, 248], accSoft: [168, 199, 250]
  };
  const rgb = c => (Array.isArray(c) ? c : PALETTE[c] || PALETTE.ink);

  const ease = {
    inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out: t => 1 - Math.pow(1 - t, 3),
    in: t => t * t * t,
    smooth: t => t * t * (3 - 2 * t)
  };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const FONT = '"Hanken Grotesk", "Helvetica Neue", Arial, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif';

  /* ======================================================================
     Layout helpers: each returns an array of { x, y, c, r, a }
     ====================================================================== */
  const L = {
    /* Uniform noise over the frame */
    noise(n, W, H, seed = 7) {
      const r = rng(seed);
      return Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, c: 'faint', r: 1.3, a: 0.9 }));
    },

    /* A cols × rows lattice inside a box */
    grid(cols, rows, x, y, w, h, o = {}) {
      const out = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        out.push({ x: x + (cols > 1 ? (i * w) / (cols - 1) : w / 2), y: y + (rows > 1 ? (j * h) / (rows - 1) : h / 2), c: o.c || 'ink', r: o.r || 1.8, a: o.a ?? 1 });
      }
      return out;
    },

    /* count points along fn(u) → [x, y], u in 0..1 */
    curve(fn, count, o = {}) {
      const out = [];
      for (let k = 0; k < count; k++) {
        const [x, y] = fn(count > 1 ? k / (count - 1) : 0);
        out.push({ x, y, c: o.c || 'ink', r: o.r || 1.6, a: o.a ?? 1 });
      }
      return out;
    },

    /* count points evenly spaced along a polyline [[x, y], ...] */
    polyline(pts, count, o = {}) {
      const seg = [0];
      for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = seg[seg.length - 1] || 1;
      return L.curve(u => {
        const d = u * total; let i = 1;
        while (i < seg.length - 1 && seg[i] < d) i++;
        const f = (d - seg[i - 1]) / ((seg[i] - seg[i - 1]) || 1);
        return [pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])];
      }, count, o);
    },

    /* Tokens in reading order, wrapped into rows (language-model style) */
    sequence(n, x, y, w, o = {}) {
      const step = o.step || 8, per = Math.max(1, Math.floor(w / step) + 1), out = [];
      for (let k = 0; k < n; k++) out.push({ x: x + (k % per) * step, y: y + Math.floor(k / per) * step, c: o.c || 'ink', r: o.r || 1.6, a: o.a ?? 1 });
      return out;
    },

    /* Dots sampled from rendered text, on a staggered lattice */
    text(str, o) {
      const { W, H, weight = 600, maxW = W * 0.7, maxH = H * 0.5, x = W / 2, y = H / 2, step = 5, c = 'ink', r = 1.7 } = o;
      const cv = document.createElement('canvas'); cv.width = Math.ceil(W); cv.height = Math.ceil(H);
      const g = cv.getContext('2d');
      let size = 200;
      g.font = `${weight} ${size}px ${FONT}`;
      const m = g.measureText(str).width;
      size = Math.min(size * maxW / m, maxH);
      g.font = `${weight} ${size}px ${FONT}`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
      g.fillText(str, x, y);
      const data = g.getImageData(0, 0, cv.width, cv.height).data, out = [];
      for (let yy = 0, row = 0; yy < cv.height; yy += step * 0.87, row++) {
        for (let xx = (row % 2) * step / 2; xx < cv.width; xx += step) {
          if (data[(Math.round(yy) * cv.width + Math.round(xx)) * 4 + 3] > 140) out.push({ x: xx, y: yy, c, r, a: 1 });
        }
      }
      return out;
    },

    /* Dots sampled from the dark parts of an image (e.g. a diffusion sample) */
    image(img, o) {
      const { x, y, w, h, step = 5, threshold = 0.55, c = 'ink', r = 1.6 } = o;
      const cv = document.createElement('canvas'); cv.width = Math.ceil(w); cv.height = Math.ceil(h);
      const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      const data = g.getImageData(0, 0, cv.width, cv.height).data, out = [];
      for (let yy = 0, row = 0; yy < h; yy += step * 0.87, row++) {
        for (let xx = (row % 2) * step / 2; xx < w; xx += step) {
          const k = (Math.round(yy) * cv.width + Math.round(xx)) * 4;
          const lum = (0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]) / 255;
          if (lum < threshold) out.push({ x: x + xx, y: y + yy, c, r: r * (1.25 - lum * 0.5), a: 1 });
        }
      }
      return out;
    },

    /* A branching tree, e.g. an agent's search over actions */
    tree(depth, x, y, w, h, o = {}) {
      const per = o.per || 10, branch = o.branch || 2, out = [];
      const node = (d, cx, cy, span) => {
        if (d >= depth) return;
        for (let b = 0; b < branch; b++) {
          const nx = cx + span * (b - (branch - 1) / 2), ny = cy + h / depth;
          for (let k = 1; k <= per; k++) out.push({ x: cx + (nx - cx) * k / per, y: cy + (ny - cy) * k / per, c: o.c || 'ink', r: o.r || 1.5, a: 1, depth: d });
          node(d + 1, nx, ny, span / branch);
        }
      };
      node(0, x + w / 2, y, w / branch);
      return out;
    },

    /* Evenly thin a list to at most n points */
    pick(points, n) {
      if (points.length <= n) return points;
      const out = [];
      for (let k = 0; k < n; k++) out.push(points[Math.floor((k * points.length) / n)]);
      return out;
    },

    /* Spend leftover dots on a faint backdrop grid inside a box */
    backdrop(points, n, box, o = {}) {
      const left = n - points.length;
      if (left <= 0) return points.slice(0, n);
      const ratio = (box.x1 - box.x0) / (box.y1 - box.y0);
      const rows = Math.max(2, Math.round(Math.sqrt(left / ratio))), cols = Math.max(2, Math.floor(left / rows));
      const g = L.grid(cols, rows, box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, { c: o.c || 'ghost', r: o.r || 0.9, a: o.a ?? 1 });
      const out = points.concat(g);
      while (out.length < n) out.push({ x: box.x0, y: box.y1, c: 'ghost', r: 0.6, a: 0 });
      return out.slice(0, n);
    },

    /* Pad to n with hidden dots parked at a point */
    fit(points, n, park) {
      const out = points.slice(0, n);
      while (out.length < n) out.push({ x: park.x, y: park.y, c: 'ghost', r: 0.6, a: 0 });
      return out;
    }
  };

  /* ======================================================================
     The field
     ====================================================================== */
  class Field {
    constructor(root, opts) {
      this.root = root;
      this.opts = opts;
      this.n = opts.count || 1024;
      this.scenes = opts.scenes;
      this.cur = -1;
      this.playing = !REDUCE;
      this.visible = false;
      this.started = false;
      this.raf = 0;
      this.sceneStart = 0;
      this.pausedAt = 0;
      this.enterMs = 0;
      this.scan = null;

      const n = this.n;
      const F = () => new Float32Array(n);
      Object.assign(this, {
        x: F(), y: F(), x0: F(), y0: F(), x1: F(), y1: F(),
        r: F(), r0: F(), r1: F(), a: F(), a0: F(), a1: F(),
        cr: F(), cg: F(), cb: F(), cr0: F(), cg0: F(), cb0: F(), cr1: F(), cg1: F(), cb1: F(),
        st: new Float64Array(n), du: F(), jx: F(), jy: F(), ph: F(), mode: new Uint8Array(n),
        ti: new Int32Array(n)
      });
      const R = rng(11);
      for (let i = 0; i < n; i++) { this.jx[i] = R() * 2 - 1; this.jy[i] = R() * 2 - 1; this.ph[i] = R() * 6.283; this.ti[i] = i; }

      this.buildDom();
      this.api = this.makeApi();
      this.resize();
      // start as faint noise
      const noise = L.noise(n, this.W, this.H, 3);
      for (let i = 0; i < n; i++) this.setNow(i, noise[i], 0);

      new ResizeObserver(() => this.resize(true)).observe(this.canvas);
      document.addEventListener('langchange', () => this.relabel());
      document.addEventListener('visibilitychange', () => (document.hidden ? this.pause(true) : this.resume(true)));
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? this.enterView() : this.leaveView())), { threshold: 0.35 }).observe(this.canvas);
      } else this.enterView();
    }

    /* ---------- DOM: caption, canvas, chapter bar ---------- */
    buildDom() {
      const root = this.root;
      root.classList.add('tf');
      root.innerHTML = '';
      const stage = document.createElement('div'); stage.className = 'tf-stage';
      const cap = document.createElement('div'); cap.className = 'tf-cap';
      cap.innerHTML = '<span class="tf-step"></span><span class="tf-text"></span>';
      const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true');
      const bar = document.createElement('div'); bar.className = 'tf-bar';
      const play = document.createElement('button'); play.type = 'button'; play.className = 'tf-play';
      play.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path class="i-play" d="M4.5 2.5v11l9-5.5z" fill="currentColor"/><g class="i-pause" fill="currentColor"><rect x="3.5" y="2.5" width="3" height="11" rx="1"/><rect x="9.5" y="2.5" width="3" height="11" rx="1"/></g></svg>';
      const chapters = document.createElement('div'); chapters.className = 'tf-chapters';
      chapters.style.gridTemplateColumns = `repeat(${this.scenes.length}, minmax(0, 1fr))`;
      this.chBtns = this.scenes.map((s, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tf-ch';
        b.innerHTML = '<span class="tr"><i></i></span><span class="lb"></span>';
        b.addEventListener('click', () => { this.go(i); if (!REDUCE) this.setPlaying(true); });
        chapters.append(b);
        return b;
      });
      play.addEventListener('click', () => this.setPlaying(!this.playing));
      bar.append(play, chapters);
      stage.append(cap, canvas, bar);
      root.append(stage);
      this.stage = stage; this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.capStep = cap.querySelector('.tf-step'); this.capText = cap.querySelector('.tf-text');
      this.playBtn = play;
      this.relabel();
      this.syncPlay();
    }

    lang() { return document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en'; }

    relabel() {
      const lg = this.lang();
      this.chBtns.forEach((b, i) => { b.querySelector('.lb').textContent = this.scenes[i].label[lg]; b.setAttribute('aria-label', this.scenes[i].label[lg]); });
      if (this.cur >= 0) this.setCaption(this.cur, false);
      this.playBtn.setAttribute('aria-label', this.playing ? (lg === 'zh' ? '暂停' : 'Pause') : (lg === 'zh' ? '播放' : 'Play'));
    }

    setCaption(i, animate = true) {
      const apply = () => {
        const s = this.scenes[this.cur >= 0 ? this.cur : i];       // read scene and language when applied
        this.capStep.textContent = `${String((this.cur >= 0 ? this.cur : i) + 1).padStart(2, '0')} / ${String(this.scenes.length).padStart(2, '0')}`;
        this.capText.textContent = s.caption[this.lang()];
        this.capText.classList.remove('out');
      };
      clearTimeout(this._capT);
      if (!animate) return apply();
      this.capText.classList.add('out');
      this._capT = setTimeout(apply, 220);
    }

    /* ---------- api handed to scenes ---------- */
    makeApi() {
      const self = this;
      const api = {
        L, ease, clamp, palette: PALETTE,
        get W() { return self.W; }, get H() { return self.H; }, get n() { return self.n; },
        get narrow() { return self.W < 520; },
        get lang() { return self.lang(); },
        t(en, zh) { if (en && typeof en === 'object') return en[self.lang()] ?? en.en; return self.lang() === 'zh' ? (zh ?? en) : en; },
        targets: [], meta: {},
        hl: new Float32Array(this.n), vis: new Float32Array(this.n).fill(1),
        color(c, alpha = 1) { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${alpha})`; },
        font(size, weight = 500) { return `${weight} ${size}px ${FONT}`; },
        label(ctx, text, x, y, o = {}) {
          ctx.font = api.font(o.size || (api.narrow ? 10.5 : 12), o.weight || 500);
          ctx.fillStyle = api.color(o.c || 'ink3', o.alpha ?? 1);
          ctx.textAlign = o.align || 'left';
          ctx.textBaseline = o.base || 'alphabetic';
          ctx.fillText(text, x, y);
        },
        line(ctx, pts, o = {}) {
          ctx.beginPath();
          pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.strokeStyle = api.color(o.c || 'faint', o.alpha ?? 1);
          ctx.lineWidth = o.w || 1;
          ctx.setLineDash(o.dash || []);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      };
      return api;
    }

    /* ---------- size ---------- */
    resize(relayout) {
      const w = this.canvas.clientWidth || this.root.clientWidth || 720;
      const aspect = w < 520 ? (this.opts.aspectNarrow || this.opts.aspect || 16 / 9) : (this.opts.aspect || 16 / 9);
      const h = Math.round(w / aspect);
      if (w === this.W && h === this.H) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.style.height = h + 'px';
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = this.W ? w / this.W : 1, sy = this.H ? h / this.H : 1;
      this.W = w; this.H = h;
      if (relayout && this.cur >= 0) {
        this.layoutScene(this.cur, true);
      } else if (relayout) {
        for (let i = 0; i < this.n; i++) { this.x[i] *= sx; this.y[i] *= sy; this.x1[i] *= sx; this.y1[i] *= sy; }
      }
      this.draw(performance.now());
    }

    /* ---------- particle bookkeeping ---------- */
    setNow(i, p, alphaOverride) {
      const c = rgb(p.c);
      this.x[i] = this.x0[i] = this.x1[i] = p.x;
      this.y[i] = this.y0[i] = this.y1[i] = p.y;
      this.r[i] = this.r0[i] = this.r1[i] = p.r ?? 1.6;
      const a = alphaOverride ?? (p.a ?? 1);
      this.a[i] = this.a0[i] = this.a1[i] = a;
      this.cr[i] = this.cr0[i] = this.cr1[i] = c[0];
      this.cg[i] = this.cg0[i] = this.cg1[i] = c[1];
      this.cb[i] = this.cb0[i] = this.cb1[i] = c[2];
      this.du[i] = 0;
    }

    /* Match particles to targets so motion stays short and orderly:
       visible targets and particles are both sorted left to right. */
    assign(targets) {
      const n = this.n;
      const vis = [], hid = [];
      targets.forEach((t, k) => ((t.a ?? 1) > 0 ? vis : hid).push(k));
      const order = [...Array(n).keys()].sort((p, q) => (this.x[p] + this.y[p] * 0.15) - (this.x[q] + this.y[q] * 0.15));
      vis.sort((p, q) => (targets[p].x + targets[p].y * 0.15) - (targets[q].x + targets[q].y * 0.15));
      // spread visible targets evenly across the sorted particles, rest hidden
      const map = new Int32Array(n).fill(-1), used = new Uint8Array(n);
      vis.forEach((k, j) => {
        const p = order[Math.min(n - 1, Math.floor((j + 0.5) * n / Math.max(1, vis.length)))];
        let q = p, step = 1;
        while (used[q]) { q = order[(order.indexOf(p) + step) % n]; step++; }
        used[q] = 1; map[q] = k;
      });
      let h = 0;
      for (let p = 0; p < n; p++) if (map[p] < 0) map[p] = hid[h++] ?? vis[p % Math.max(1, vis.length)];
      return map;
    }

    layoutScene(i, instant) {
      const s = this.scenes[i];
      const api = this.api;
      api.meta = {};
      const targets = L.fit(s.layout(api) || [], this.n, { x: this.W / 2, y: this.H / 2 });
      api.targets = targets;
      const map = this.assign(targets);
      const now = performance.now();
      const mode = s.enter === 'denoise' ? 1 : 0;
      const R = rng(97 + i);
      for (let p = 0; p < this.n; p++) {
        const t = targets[map[p]], c = rgb(t.c);
        this.ti[p] = map[p];
        this.x0[p] = this.x[p]; this.y0[p] = this.y[p]; this.r0[p] = this.r[p]; this.a0[p] = this.a[p];
        this.cr0[p] = this.cr[p]; this.cg0[p] = this.cg[p]; this.cb0[p] = this.cb[p];
        this.x1[p] = t.x; this.y1[p] = t.y; this.r1[p] = t.r ?? 1.6; this.a1[p] = t.a ?? 1;
        this.cr1[p] = c[0]; this.cg1[p] = c[1]; this.cb1[p] = c[2];
        this.mode[p] = mode;
        if (instant) { this.st[p] = now; this.du[p] = 0; continue; }
        if (mode === 1) { this.st[p] = now + R() * 380; this.du[p] = 1700 + R() * 600; }
        else { this.st[p] = now + clamp(this.x0[p] / this.W) * SCAN_MS * 0.82 + R() * 70; this.du[p] = 620 + R() * 260; }
      }
      this.enterMs = instant ? 0 : mode === 1 ? 1500 : SCAN_MS * 0.7;
      this.scan = instant || mode === 1 ? null : { t: now };
    }

    /* ---------- navigation ---------- */
    go(i, instant = REDUCE) {
      const s = this.scenes[i];
      const fromScene = this.cur;
      this.cur = i;
      this.api.hl.fill(0); this.api.vis.fill(1);
      // a denoising entrance from a formed scene first scatters back to noise
      if (s.enter === 'denoise' && fromScene >= 0 && !instant) {
        const noise = L.noise(this.n, this.W, this.H, 5 + i);
        const now = performance.now(), R = rng(31);
        for (let p = 0; p < this.n; p++) {
          const c = rgb('faint');
          this.x0[p] = this.x[p]; this.y0[p] = this.y[p]; this.r0[p] = this.r[p]; this.a0[p] = this.a[p];
          this.cr0[p] = this.cr[p]; this.cg0[p] = this.cg[p]; this.cb0[p] = this.cb[p];
          this.x1[p] = noise[p].x; this.y1[p] = noise[p].y; this.r1[p] = 1.3; this.a1[p] = 0.85;
          this.cr1[p] = c[0]; this.cg1[p] = c[1]; this.cb1[p] = c[2];
          this.mode[p] = 0; this.st[p] = now + R() * 200; this.du[p] = 650;
        }
        this.scan = null; this.enterMs = 9e9;
        clearTimeout(this._scatterT);
        this._scatterT = setTimeout(() => { if (this.cur === i) { this.layoutScene(i, false); this.sceneStart = performance.now(); } }, 820);
      } else {
        this.layoutScene(i, instant);
      }
      this.sceneStart = performance.now();
      this.pausedAt = this.playing ? 0 : this.sceneStart;
      this.setCaption(i, !instant);
      this.chBtns.forEach((b, j) => b.classList.toggle('on', j === i));
      this.kick();
    }

    setPlaying(p) {
      if (p === this.playing) return;
      const now = performance.now();
      if (p) { if (this.pausedAt) this.sceneStart += now - this.pausedAt; this.pausedAt = 0; }
      else this.pausedAt = now;
      this.playing = p;
      this.syncPlay();
      this.kick();
    }
    syncPlay() {
      this.playBtn.classList.toggle('on', this.playing);
      this.relabelPlay();
    }
    relabelPlay() {
      const zh = this.lang() === 'zh';
      this.playBtn.setAttribute('aria-label', this.playing ? (zh ? '暂停' : 'Pause') : (zh ? '播放' : 'Play'));
    }
    pause(sys) { if (sys) { this._sysPaused = this.playing; } this.setPlaying(false); }
    resume(sys) { if (sys && this._sysPaused) this.setPlaying(true); }

    enterView() {
      this.visible = true;
      if (this._viewPaused) { this._viewPaused = false; this.setPlaying(true); }
      if (!this.started) {
        this.started = true;
        const begin = () => { if (this.cur < 0) this.go(REDUCE ? (this.opts.staticScene ?? this.scenes.length - 1) : 0); };
        (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(begin);
      }
      this.kick();
    }
    leaveView() {
      this.visible = false;
      if (this.playing) { this._viewPaused = true; this.setPlaying(false); }
    }

    kick() { if (!this.raf && this.visible) this.raf = requestAnimationFrame(t => this.frame(t)); }

    /* ---------- per frame ---------- */
    frame(now) {
      this.raf = 0;
      if (this.cur >= 0) {
        const s = this.scenes[this.cur];
        const ref = this.pausedAt || now;
        const t = clamp((ref - this.sceneStart) / s.duration);
        this.api.hl.fill(0); this.api.vis.fill(1);
        if (s.fx) s.fx(this.api, t, ref - this.sceneStart);
        this.chBtns.forEach((b, j) => { b.querySelector('i').style.width = (j < this.cur ? 100 : j === this.cur ? t * 100 : 0) + '%'; });
        if (this.playing && t >= 1) this.go((this.cur + 1) % this.scenes.length);
      }
      this.draw(now);
      if (this.visible) this.raf = requestAnimationFrame(tt => this.frame(tt));
    }

    draw(now) {
      const { ctx, W, H, n } = this;
      if (!W) return;
      ctx.clearRect(0, 0, W, H);
      const s = this.cur >= 0 ? this.scenes[this.cur] : null;
      const ref = this.pausedAt || now;
      const st = ref - this.sceneStart;
      const k = ease.smooth(clamp((st - this.enterMs) / 600));
      if (s && s.overlay) { ctx.save(); s.overlay(ctx, this.api, clamp(st / s.duration), k); ctx.restore(); }

      // scan line position
      let xs = -999;
      if (this.scan) {
        const e = (now - this.scan.t) / SCAN_MS;
        if (e > 1.15) this.scan = null; else xs = -30 + (W + 60) * e;
      }
      const hl = this.api.hl, vis = this.api.vis;
      for (let p = 0; p < n; p++) {
        let e = this.du[p] ? clamp((now - this.st[p]) / this.du[p]) : 1;
        let px, py;
        if (this.mode[p] === 1) {
          const q = ease.out(e), amp = Math.pow(1 - e, 2) * W * 0.045;
          px = this.x0[p] + (this.x1[p] - this.x0[p]) * q + Math.sin(now * 0.004 + this.ph[p]) * amp * this.jx[p];
          py = this.y0[p] + (this.y1[p] - this.y0[p]) * q + Math.cos(now * 0.0047 + this.ph[p]) * amp * this.jy[p];
        } else {
          const q = ease.inOut(e);
          px = this.x0[p] + (this.x1[p] - this.x0[p]) * q;
          py = this.y0[p] + (this.y1[p] - this.y0[p]) * q;
        }
        const q2 = ease.inOut(e);
        this.x[p] = px; this.y[p] = py;
        this.r[p] = this.r0[p] + (this.r1[p] - this.r0[p]) * q2;
        this.a[p] = this.a0[p] + (this.a1[p] - this.a0[p]) * q2;
        this.cr[p] = this.cr0[p] + (this.cr1[p] - this.cr0[p]) * q2;
        this.cg[p] = this.cg0[p] + (this.cg1[p] - this.cg0[p]) * q2;
        this.cb[p] = this.cb0[p] + (this.cb1[p] - this.cb0[p]) * q2;

        const ti = this.ti[p];
        let h = e >= 1 ? hl[ti] : hl[ti] * e;
        if (xs > -999) { const d = Math.abs(px - xs); if (d < 16) h = Math.max(h, (1 - d / 16) * 0.9); }
        const alpha = this.a[p] * (e >= 1 ? vis[ti] : 1 - (1 - vis[ti]) * e);
        if (alpha <= 0.01) continue;
        const rad = this.r[p] + h * 1.5;
        const cr = this.cr[p] + (26 - this.cr[p]) * h, cg = this.cg[p] + (115 - this.cg[p]) * h, cb = this.cb[p] + (232 - this.cb[p]) * h;
        ctx.fillStyle = `rgba(${cr | 0},${cg | 0},${cb | 0},${alpha})`;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, 6.2832); ctx.fill();
      }

      if (xs > -999) {
        const g = ctx.createLinearGradient(xs - 46, 0, xs, 0);
        g.addColorStop(0, 'rgba(26,115,232,0)'); g.addColorStop(1, 'rgba(26,115,232,0.10)');
        ctx.fillStyle = g; ctx.fillRect(xs - 46, 0, 46, H);
        ctx.fillStyle = 'rgba(26,115,232,0.85)'; ctx.fillRect(xs, 0, 1.5, H);
      }
    }
  }

  window.TokenField = {
    L, ease, palette: PALETTE,
    mount(root, opts) { return new Field(root, opts); }
  };
})();

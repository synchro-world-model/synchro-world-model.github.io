/* ==========================================================================
   Synchro — lead animation script for TokenField (assets/js/tokenfield.js).
   Eight chapters on one picture, the view-time grid:
     title → the grid → lockstep → view-time → settings as orders →
     sparse memory → marginal DMD → player extrapolation.
   Sizes follow the paper: one root per view, one-second chunks, four views,
   K = 24 selected frames. The last chapter plots the paper's player-
   extrapolation results (models distilled on two views). Which frames the
   selector picks in chapter 06 is schematic.
   ========================================================================== */
(() => {
  'use strict';
  const root = document.getElementById('lead');
  if (!root || !window.TokenField) return;
  const { L } = TokenField;

  const pad = api => ({
    l: api.W * (api.narrow ? 0.06 : 0.07), r: api.W * (api.narrow ? 0.94 : 0.93),
    t: api.H * (api.narrow ? 0.07 : 0.08), b: api.H * (api.narrow ? 0.86 : 0.87)
  });
  /* per-dot flicker that stands for noise being removed */
  const noise = (i, ms) => { const s = Math.sin(i * 12.9898 + Math.floor(ms / 70) * 78.233) * 43758.5453; return s - Math.floor(s); };

  /* ----------------------------------------------------------------------
     The view-time grid: rows are views, column 0 holds each view's root
     (its first latent frame), columns 1.. are one-second chunks. Each cell
     is a k × k cluster of dots, its tokens.
     ---------------------------------------------------------------------- */
  function grid(api, o = {}) {
    const { narrow } = api, P = pad(api);
    const rows = o.rows || 4, cols = o.cols || (narrow ? 9 : 13), k = o.k || (narrow ? 3 : 4);
    const x0 = o.x0 ?? P.l + (narrow ? 40 : 56), x1 = o.x1 ?? P.r;
    const y0 = o.y0 ?? P.t + (narrow ? 16 : 22), y1 = o.y1 ?? P.b - (narrow ? 26 : 34);
    const cw = (x1 - x0) / cols, ch = (y1 - y0) / rows;
    const s = Math.min(cw * 0.62, ch * 0.5) / (k - 1);
    const r = o.r || (narrow ? 1.05 : 1.45);
    const cx = m => x0 + cw * (m + 0.5), cy = v => y0 + ch * (v + 0.5);
    const pts = [], cell = [];
    for (let v = 0; v < rows; v++) for (let m = 0; m < cols; m++) {
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
        pts.push({ x: cx(m) + (a - (k - 1) / 2) * s, y: cy(v) + (b - (k - 1) / 2) * s, c: m === 0 ? 'acc' : (o.c || 'ink2'), r });
        cell.push(v * cols + m);
      }
    }
    return { pts, cell, rows, cols, k, x0, x1, y0, y1, cw, ch, cx, cy, half: ((k - 1) / 2) * s };
  }

  function rowLabels(ctx, api, g, k) {
    for (let v = 0; v < g.rows; v++) {
      api.label(ctx, api.t(`view ${v + 1}`, `视角 ${v + 1}`), g.x0 - 10, g.cy(v) + 4, { align: 'right', alpha: k, c: 'ink3' });
    }
    api.label(ctx, api.t('root', '根帧'), g.cx(0), g.y0 - 9, { align: 'center', alpha: k, c: 'acc', weight: 600 });
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function arc(ctx, api, a, b, bend, o) {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo((a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1], b[0], b[1]);
    ctx.strokeStyle = api.color(o.c || 'acc', o.alpha ?? 1);
    ctx.lineWidth = o.w || 1.2;
    ctx.stroke();
  }

  /* fill state of one cell during a generation order */
  function fillCell(api, i, rank, cur, f, ms) {
    if (rank < cur) { api.hl[i] = 0.06; return; }
    if (rank === cur) { api.vis[i] = 0.3 + 0.7 * f; api.hl[i] = 0.55 + 0.45 * (1 - f) * noise(i, ms); return; }
    api.vis[i] = 0.2;
  }

  /* ======================================================================
     Scenes
     ====================================================================== */
  const scenes = [

    /* 01 — the name, denoised out of noise */
    {
      label: { en: 'Synchro', zh: 'Synchro' },
      caption: { en: 'One video world model for one player, many players, or a source video.', zh: '一个视频世界模型，服务一个玩家、多个玩家，或一段源视频。' },
      duration: 4400,
      enter: 'denoise',
      layout(api) {
        const { W, H, n, narrow } = api;
        let step = (narrow ? 3.4 : 4.8) * (W / (narrow ? 343 : 720));
        const opts = s => ({ W, H, maxW: W * (narrow ? 0.8 : 0.64), maxH: H * 0.42, y: H * 0.5, step: s, r: narrow ? 1.1 : 1.65, c: 'ink' });
        let pts = L.text('Synchro', opts(step));
        if (pts.length > n * 1.04) { step *= Math.sqrt(pts.length / n); pts = L.text('Synchro', opts(step)); }
        return L.pick(pts, n);
      },
      fx(api, t) {
        if (t < 0.42 || t > 0.8) return;
        const xs = -0.05 * api.W + ((t - 0.42) / 0.36) * api.W * 1.1;
        api.targets.forEach((p, i) => { const d = Math.abs(p.x - xs); if (d < 22) api.hl[i] = (1 - d / 22) * 0.95; });
      }
    },

    /* 02 — the grid: views × seconds on one shared clock */
    {
      label: { en: 'Grid', zh: '网格' },
      caption: { en: 'Each cell is one second of one view. A column is one moment, seen by every camera.', zh: '每个格子是一个视角的一秒视频；同一列是同一时刻，被所有相机同时看到。' },
      duration: 5600,
      layout(api) {
        const g = grid(api);
        api.meta = { g };
        return g.pts;
      },
      fx(api, t) {
        const { g } = api.meta;
        const pos = 1 + (((t * 1.15) % 1) * 1.1 - 0.05) * (g.cols - 1);
        api.meta.pos = pos;
        g.cell.forEach((c, i) => {
          const m = c % g.cols;
          if (m === 0) return;
          const w = Math.max(0, 1 - Math.abs(m - pos));
          if (w) api.hl[i] = w * 0.85;
        });
      },
      overlay(ctx, api, t, k) {
        const { g, pos = 1 } = api.meta, narrow = api.narrow;
        rowLabels(ctx, api, g, k);
        const ya = g.y1 + (narrow ? 10 : 14);
        api.line(ctx, [[g.cx(1) - g.cw * 0.45, ya], [g.x1, ya]], { c: 'faint', alpha: k });
        api.line(ctx, [[g.x1 - 5, ya - 4], [g.x1, ya], [g.x1 - 5, ya + 4]], { c: 'faint', alpha: k });
        api.label(ctx, '1 s', g.cx(1), ya + 15, { align: 'center', alpha: k, c: 'mute' });
        api.label(ctx, `${g.cols - 1} s`, g.cx(g.cols - 1), ya + 15, { align: 'center', alpha: k, c: 'mute' });
        api.label(ctx, api.t('time', '时间'), (g.cx(1) + g.cx(g.cols - 1)) / 2, ya + 15, { align: 'center', alpha: k, c: 'mute' });
        const m = Math.round(pos);
        if (m >= 1 && m < g.cols) {
          const w = Math.max(0, 1 - Math.abs(m - pos) * 1.6), x = g.cx(m);
          ctx.strokeStyle = api.color('acc', k * w * 0.55); ctx.lineWidth = 1.2;
          roundRect(ctx, x - g.cw * 0.44, g.y0 + 2, g.cw * 0.88, g.y1 - g.y0 - 4, 8); ctx.stroke();
          if (m >= 2) api.label(ctx, api.t('one moment', '同一时刻'), x, g.y0 - 9, { align: 'center', alpha: k * w, c: 'acc', weight: 600 });
        }
      }
    },

    /* 03 — lockstep: a whole column at once */
    {
      label: { en: 'Lockstep', zh: 'Lockstep' },
      caption: { en: 'Lockstep generation denoises a whole column at once: the views must agree while none of them exists yet.', zh: 'Lockstep 生成整列同时去噪：所有视角都还没生成，就必须彼此一致。' },
      duration: 6400,
      layout(api) {
        const g = grid(api);
        api.meta = { g };
        return g.pts;
      },
      fx(api, t, ms) {
        const { g } = api.meta, steps = g.cols - 1;
        const p = api.clamp((t - 0.06) / 0.82), posF = p * steps, cur = Math.min(steps, Math.floor(posF)) + 1, f = posF - Math.floor(posF);
        api.meta.cur = p < 1 ? cur : -1;
        g.cell.forEach((c, i) => {
          const m = c % g.cols;
          if (m === 0) return;
          fillCell(api, i, m, p < 1 ? cur : g.cols, f, ms);
        });
      },
      overlay(ctx, api, t, k) {
        const { g, cur } = api.meta;
        rowLabels(ctx, api, g, k);
        if (cur > 0) {
          const x = g.cx(cur);
          ctx.strokeStyle = api.color('acc', k * 0.8); ctx.lineWidth = 1.3;
          roundRect(ctx, x - g.cw * 0.44, g.y0 + 2, g.cw * 0.88, g.y1 - g.y0 - 4, 8); ctx.stroke();
          const lx = Math.max(g.x0 + 60, Math.min(g.x1 - 60, x));
          api.label(ctx, api.t('all views, denoised together', '所有视角一起去噪'), lx, g.y1 + (api.narrow ? 16 : 22), { align: 'center', alpha: k, c: 'acc', weight: 600 });
        }
      }
    },

    /* 04 — view-time: one cell at a time, from a shared memory */
    {
      label: { en: 'View-time', zh: '视角-时间' },
      caption: { en: 'Synchro generates one cell at a time. Once one view of a moment exists, the others can look at it.', zh: 'Synchro 一次只生成一个格子。某一时刻有了一个视角，其他视角就能直接参考它。' },
      duration: 8200,
      layout(api) {
        const g = grid(api);
        api.meta = { g };
        return g.pts;
      },
      fx(api, t, ms) {
        const { g } = api.meta, N = (g.cols - 1) * g.rows;
        const p = api.clamp((t - 0.05) / 0.86), idxF = N * Math.pow(p, 1.45);
        const cur = Math.min(N, Math.floor(idxF)), f = idxF - Math.floor(idxF);
        api.meta.cur = cur < N ? cur : -1;
        g.cell.forEach((c, i) => {
          const v = Math.floor(c / g.cols), m = c % g.cols;
          if (m === 0) return;
          fillCell(api, i, (m - 1) * g.rows + v, cur, f, ms);
        });
      },
      overlay(ctx, api, t, k) {
        const { g, cur } = api.meta, narrow = api.narrow;
        rowLabels(ctx, api, g, k);
        if (cur < 0) return;
        const v = cur % g.rows, m = Math.floor(cur / g.rows) + 1;
        const here = [g.cx(m), g.cy(v)];
        for (let u = 0; u < v; u++) {
          arc(ctx, api, [g.cx(m) + g.half + 3, g.cy(v)], [g.cx(m) + g.half + 3, g.cy(u)], [g.cw * 0.6, 0], { alpha: k * 0.75 });
        }
        if (m > 1) arc(ctx, api, [g.cx(m - 1), g.cy(v) - g.half - 3], [g.cx(m), g.cy(v) - g.half - 3], [0, -g.ch * 0.22], { c: 'accSoft', alpha: k });
        const lx = Math.max(g.x0 + 50, Math.min(g.x1 - 50, here[0]));
        api.label(ctx, api.t(`view ${v + 1} · second ${m}`, `视角 ${v + 1} · 第 ${m} 秒`), lx, g.y1 + (narrow ? 16 : 22), { align: 'center', alpha: k, c: 'acc', weight: 600 });
      }
    },

    /* 05 — every setting is an order over the same grid */
    {
      label: { en: 'Orders', zh: '顺序' },
      caption: { en: 'Each setting is just a different order over the same grid, served by the same weights.', zh: '每种设定只是同一网格上的不同生成顺序，用的是同一套权重。' },
      duration: 7000,
      layout(api) {
        const { narrow } = api, P = pad(api);
        const cols = 7, rows = 4, panels = [];
        const per = narrow ? 2 : 4, gx = narrow ? 18 : 22, gy = narrow ? 44 : 0;
        const pw = (P.r - P.l - gx * (per - 1)) / per;
        const ph = narrow ? (P.b - P.t - 40 - gy) / 2 : (P.b - P.t) * 0.52;
        const top = narrow ? P.t + 18 : (P.t + P.b) / 2 - ph / 2;
        const pts = [], who = [];
        for (let q = 0; q < 4; q++) {
          const cx0 = P.l + (q % per) * (pw + gx), cy0 = top + Math.floor(q / per) * (ph + gy);
          const g = grid(api, { cols, rows, k: narrow ? 2 : 3, x0: cx0, x1: cx0 + pw, y0: cy0, y1: cy0 + ph, r: narrow ? 1.15 : 1.3 });
          g.pts.forEach((p, j) => {
            const c = g.cell[j], v = Math.floor(c / cols), m = c % cols;
            if ((q === 2 || q === 3) && v === 0 && m > 0) p.c = 'accMid';
            pts.push(p); who.push({ q, v, m });
          });
          panels.push({ g, x0: cx0, x1: cx0 + pw, y0: cy0, y1: cy0 + ph });
        }
        /* orders: rank of every cell (v, m), or -1 when given, -2 when unused */
        const rank = (q, v, m) => {
          if (q === 0 && v > 0) return -2;                                // single player: one view only
          if (m === 0) return -1;
          if (q === 0) return m - 1;
          if (q === 1) return (m - 1) * 4 + v;                            // players take turns
          if (v === 0) return -1;                                         // source video, given first
          if (q === 2) return (m - 1) * 3 + (v - 1);                      // the other players take turns
          return (v - 1) * 6 + (m - 1);                                   // reshoot one full view after another
        };
        api.meta = { who, panels, rank, steps: [6, 24, 18, 18] };
        return pts;
      },
      fx(api, t, ms) {
        const { who, rank, steps } = api.meta;
        const p = api.clamp((t - 0.06) / 0.8);
        who.forEach((w, i) => {
          const r = rank(w.q, w.v, w.m);
          if (r === -1) return;
          if (r === -2) { api.vis[i] = 0.07; return; }
          const idxF = p * steps[w.q], cur = Math.floor(idxF);
          fillCell(api, i, r, p < 1 ? cur : steps[w.q], idxF - cur, ms);
        });
      },
      overlay(ctx, api, t, k) {
        const { panels } = api.meta, narrow = api.narrow;
        const title = [api.t('single player', '单人'), api.t('multiplayer', '多人'), api.t('source video', '源视频 + 玩家'), api.t('reshooting', '依次重拍')];
        const note = [api.t('one view', '一个视角'), api.t('players take turns', '玩家轮流'), api.t('video cached first', '先缓存源视频'), api.t('one view after another', '一个视角接一个')];
        panels.forEach((P, q) => {
          api.label(ctx, title[q], P.x0, P.y0 - (narrow ? 8 : 12), { alpha: k, c: 'ink', weight: 600, size: narrow ? 11 : 13 });
          api.label(ctx, note[q], P.x0, P.y1 + (narrow ? 13 : 18), { alpha: k, c: 'mute', size: narrow ? 9.5 : 11 });
        });
      }
    },

    /* 06 — what one chunk reads: a fixed set, plus K = 24 selected frames */
    {
      label: { en: 'Memory', zh: '记忆' },
      caption: { en: 'Each new chunk reads a fixed set of frames, plus the 24 memory frames a learned selector ranks highest.', zh: '每个新块固定读取一组帧，再加上一个可学习的选择器从记忆里挑出的 24 帧。' },
      duration: 8400,
      layout(api) {
        const { narrow } = api, P = pad(api);
        const secs = narrow ? 10 : 20, qv = 2, qs = narrow ? 9 : 17;
        const x0 = P.l + (narrow ? 40 : 56), x1 = P.r, y0 = P.t + (narrow ? 14 : 18), y1 = P.b - (narrow ? 44 : 46);
        const cw = (x1 - x0) / (secs + 0.7), ch = (y1 - y0) / 4, bs = (cw * 0.84) / 4, ds = Math.min(bs, ch * 0.14);
        const cx = s => (s === 0 ? x0 + cw * 0.35 : x0 + cw * 0.7 + cw * (s - 0.5)), cy = v => y0 + ch * (v + 0.5);
        const sel = new Set();
        const pick = (v, s, js) => js.forEach(j => sel.add(`${v}:${s}:${j}`));
        if (narrow) { pick(2, 2, [0, 1, 2, 3]); pick(2, 3, [0, 1, 2, 3]); pick(0, 5, [0, 1, 2, 3]); pick(0, 6, [0, 1]); pick(3, 4, [1, 2, 3]); pick(3, 5, [0, 1, 2]); pick(1, 7, [0, 1, 2, 3]); }
        else { pick(2, 3, [0, 1, 2, 3]); pick(2, 4, [0, 1, 2, 3]); pick(0, 9, [0, 1, 2, 3]); pick(0, 10, [0, 1]); pick(3, 6, [1, 2, 3]); pick(3, 7, [0, 1, 2]); pick(1, 12, [0, 1, 2, 3]); }
        const pts = [], role = [];
        const r = narrow ? 0.95 : 1.15;
        for (let v = 0; v < 4; v++) for (let s = 0; s <= secs; s++) {
          const nb = s === 0 ? 1 : 4;
          for (let j = 0; j < nb; j++) {
            const x = s === 0 ? cx(0) : cx(s) + (j - 1.5) * bs;
            let ro = 'mem';
            if (s === 0) ro = 'fixed';
            else if (v === qv && s === qs) ro = 'query';
            else if (s > qs || (s === qs && v > qv)) ro = 'future';
            else if ((s === qs && v < qv) || (v === qv && s === qs - 1)) ro = 'fixed';
            else if (sel.has(`${v}:${s}:${j}`)) ro = 'sel';
            const c = ro === 'query' ? 'acc' : ro === 'future' ? 'ghost' : 'mute';
            for (let d = -1; d <= 1; d++) { pts.push({ x, y: cy(v) + d * ds, c, r: ro === 'query' ? r * 1.35 : r }); role.push(ro); }
          }
        }
        api.meta = { role, x0, x1, y0, y1, cw, ch, cx, cy, secs, qv, qs };
        return pts;
      },
      fx(api, t, ms) {
        const { role } = api.meta, targets = api.targets;
        const fixK = api.ease.smooth(api.clamp((t - 0.12) / 0.12)), selK = api.ease.smooth(api.clamp((t - 0.62) / 0.08));
        const sweep = t > 0.34 && t < 0.64 ? api.meta.x0 + ((t - 0.34) / 0.28) * (api.meta.x1 - api.meta.x0) : -1e4;
        role.forEach((ro, i) => {
          if (ro === 'query') { api.hl[i] = 0.55 + 0.45 * noise(i, ms); return; }
          if (ro === 'future') { api.vis[i] = 0.4; return; }
          if (ro === 'fixed') { api.hl[i] = 0.5 * fixK; return; }
          const d = Math.abs(targets[i].x - sweep);
          if (d < 20) api.hl[i] = (1 - d / 20) * 0.4;
          if (ro === 'sel') api.hl[i] = Math.max(api.hl[i], 0.92 * selK);
          else if (t > 0.62) api.vis[i] = 1 - 0.5 * selK;
        });
      },
      overlay(ctx, api, t, k) {
        const { x0, x1, y1, cx, cy, secs, qv, qs, ch } = api.meta, narrow = api.narrow;
        for (let v = 0; v < 4; v++) api.label(ctx, api.t(`view ${v + 1}`, `视角 ${v + 1}`), x0 - 10, cy(v) + 4, { align: 'right', alpha: k, c: 'ink3' });
        const ya = y1 + (narrow ? 8 : 10);
        api.line(ctx, [[x0, ya], [x1, ya]], { c: 'faint', alpha: k });
        const ticks = narrow ? [5, 10] : [5, 10, 15, 20];
        api.label(ctx, api.t('root', '根帧'), cx(0), ya + 14, { align: 'center', alpha: k, c: 'mute' });
        ticks.forEach(s => api.label(ctx, `${s} s`, cx(s), ya + 14, { align: 'center', alpha: k, c: 'mute' }));
        api.label(ctx, api.t('now', '当前'), cx(qs), cy(qv) - ch * 0.3, { align: 'center', alpha: k, c: 'acc', weight: 700, base: 'middle' });
        const fixA = k * api.clamp((t - 0.14) * 6), sweepA = k * (t > 0.34 && t < 0.66 ? 1 : 0), selA = k * api.clamp((t - 0.64) * 6);
        const ly = ya + (narrow ? 30 : 34), dot = (x, y, c, a) => { ctx.fillStyle = api.color(c, a); ctx.beginPath(); ctx.arc(x, y - 4, 3.4, 0, 6.283); ctx.fill(); };
        dot(x0 + 3, ly, 'accMid', fixA);
        api.label(ctx, api.t('fixed: roots, same second, previous second', '固定：根帧、同一秒、上一秒'), x0 + 12, ly, { alpha: fixA, c: 'ink2' });
        const sx = narrow ? x0 : x0 + (x1 - x0) * 0.56, sy = narrow ? ly + 16 : ly;
        if (sweepA) api.label(ctx, api.t('the selector scores every memory frame', '选择器给每个记忆帧打分'), sx + 9, sy, { alpha: sweepA, c: 'ink3' });
        dot(sx, sy, 'acc', selA);
        if (selA) api.label(ctx, api.t('selected: 24 frames, any view, any time', '选中：24 帧，来自任意视角、任意时间'), sx + 9, sy, { alpha: selA, c: 'acc', weight: 600 });
      }
    },

    /* 07 — marginal DMD: a two-view teacher scores random pairs */
    {
      label: { en: 'Distill', zh: '蒸馏' },
      caption: { en: 'A teacher that only knows two views scores a random pair of the student’s four views at every step.', zh: '只会两个视角的教师模型，每一步随机挑学生四个视角中的两个来打分。' },
      duration: 6600,
      layout(api) {
        const P = pad(api), g = grid(api, { x1: P.r - (api.narrow ? 74 : 150) });
        api.meta = { g, pairs: [[0, 2], [1, 3], [0, 1], [2, 3], [1, 2], [0, 3]] };
        return g.pts;
      },
      fx(api, t) {
        const { g, pairs } = api.meta;
        const idx = Math.min(pairs.length - 1, Math.floor(api.clamp((t - 0.05) / 0.9) * pairs.length));
        const [a, b] = pairs[idx];
        api.meta.pair = [a, b];
        g.cell.forEach((c, i) => {
          const v = Math.floor(c / g.cols);
          if (v === a || v === b) api.hl[i] = 0.7; else api.vis[i] = 0.32;
        });
      },
      overlay(ctx, api, t, k) {
        const { g, pair = [0, 2] } = api.meta, narrow = api.narrow;
        rowLabels(ctx, api, g, k);
        const [a, b] = pair, x = g.x1 + 12, ya = g.cy(a), yb = g.cy(b);
        api.line(ctx, [[x - 6, ya], [x, ya], [x, yb], [x - 6, yb]], { c: 'acc', alpha: k, w: 1.3 });
        const ym = (ya + yb) / 2;
        api.label(ctx, api.t(narrow ? 'teacher' : 'two-view teacher', narrow ? '教师' : '两视角教师'), x + 9, ym - 2, { alpha: k, c: 'acc', weight: 700, size: narrow ? 11 : 13 });
        api.label(ctx, api.t(`scores views ${a + 1} and ${b + 1}`, `给视角 ${a + 1}、${b + 1} 打分`), x + 9, ym + (narrow ? 11 : 14), { alpha: k, c: 'ink3', size: narrow ? 9 : 11 });
        api.label(ctx, api.t('student rollout, four views', '学生模型，生成四个视角'), g.x0, g.y1 + (narrow ? 16 : 22), { alpha: k, c: 'ink3' });
      }
    },

    /* 08 — trained on two views, run with four */
    {
      label: { en: 'Extrapolate', zh: '外推' },
      caption: { en: 'Distilled on two views and run with four, view-time keeps 64% of its cross-view memory; lockstep keeps 27%.', zh: '只用两个视角蒸馏、用四个视角推理：view-time 保留 64% 的跨视角记忆，lockstep 只剩 27%。' },
      duration: 7400,
      layout(api) {
        const { narrow, n } = api, P = pad(api);
        const X0 = P.l + (narrow ? 46 : 70), X1 = P.r - (narrow ? 78 : 150), Y0 = P.t + (narrow ? 20 : 26), Y1 = P.b - (narrow ? 34 : 40);
        const X = N => X0 + ((N - 2) / 2) * (X1 - X0), Y = v => Y1 - (v / 50) * (Y1 - Y0);
        const VT = [47.5, 36.7, 30.2], LS = [44.1, 17.3, 11.8];
        const pts = [];
        const vtStart = pts.length;
        pts.push(...L.polyline(VT.map((v, j) => [X(2 + j), Y(v)]), narrow ? 60 : 96, { c: 'acc', r: narrow ? 1.05 : 1.35 }));
        const lsStart = pts.length;
        pts.push(...L.polyline(LS.map((v, j) => [X(2 + j), Y(v)]), narrow ? 60 : 96, { c: 'ink3', r: narrow ? 1 : 1.25 }));
        const lineEnd = pts.length;
        VT.forEach((v, j) => pts.push({ x: X(2 + j), y: Y(v), c: 'acc', r: narrow ? 3 : 3.8 }));
        LS.forEach((v, j) => pts.push({ x: X(2 + j), y: Y(v), c: 'ink2', r: narrow ? 2.6 : 3.3 }));
        api.meta = { X0, X1, Y0, Y1, X, Y, VT, LS, vtStart, lsStart, lineEnd, endIdx: lineEnd + 2 };
        return L.backdrop(pts, n, { x0: X0, x1: X1, y0: Y0, y1: Y1 }, { r: narrow ? 0.6 : 0.8 });
      },
      fx(api, t) {
        const { X0, X1, vtStart, lineEnd, endIdx } = api.meta, targets = api.targets;
        const reveal = api.clamp((t - 0.1) / 0.5);
        for (let i = vtStart; i < lineEnd + 6; i++) {
          const u = (targets[i].x - X0) / (X1 - X0);
          api.vis[i] = u <= reveal + 0.001 ? 1 : 0;
        }
        if (t > 0.66) api.hl[endIdx] = 0.5 + 0.5 * Math.sin((t - 0.66) * 22);
      },
      overlay(ctx, api, t, k) {
        const { X0, X1, Y0, Y1, X, Y, VT, LS } = api.meta, narrow = api.narrow;
        const ya = Y1 + 10, bw = narrow ? 14 : 22, xa = X0 - bw - 8;
        api.line(ctx, [[xa, ya], [X1 + 10, ya]], { c: 'faint', alpha: k });
        api.line(ctx, [[xa, Y0], [xa, ya]], { c: 'faint', alpha: k });
        ctx.fillStyle = api.color('acc', 0.06 * k);
        ctx.fillRect(X(2) - bw, Y0, bw * 2, Y1 - Y0 + 10);
        [2, 3, 4].forEach(N => {
          api.line(ctx, [[X(N), ya], [X(N), ya + 4]], { c: 'faint', alpha: k });
          api.label(ctx, String(N), X(N), ya + 17, { align: 'center', alpha: k, c: N === 2 ? 'acc' : 'mute', weight: N === 2 ? 600 : 500 });
        });
        api.label(ctx, api.t('views at inference', '推理时的视角数'), (X(3) + X(4)) / 2, ya + 17, { align: 'center', alpha: k, c: 'mute' });
        api.label(ctx, api.t('distilled on 2', '用 2 个视角蒸馏'), X(2), ya + (narrow ? 30 : 33), { align: 'center', alpha: k, c: 'acc', size: narrow ? 9.5 : 11, weight: 600 });
        [0, 25, 50].forEach(v => api.label(ctx, String(v), xa - 6, Y(v) + 4, { align: 'right', alpha: k, c: 'mute', size: narrow ? 9 : 11 }));
        api.label(ctx, api.t('cross-view memory (×10³ matched pixels)', '跨视角记忆（×10³ 匹配像素）'), xa, Y0 - (narrow ? 10 : 14), { alpha: k, c: 'mute', size: narrow ? 9 : 11 });
        const ea = k * api.clamp((t - 0.6) * 6), ex = X(4) + (narrow ? 10 : 14);
        api.label(ctx, api.t('view-time', 'view-time'), ex, Y(VT[2]) - 2, { alpha: ea, c: 'acc', weight: 700, size: narrow ? 11 : 13 });
        api.label(ctx, api.t('keeps 64%', '保留 64%'), ex, Y(VT[2]) + (narrow ? 11 : 14), { alpha: ea, c: 'acc', size: narrow ? 9.5 : 11.5 });
        api.label(ctx, api.t('lockstep', 'lockstep'), ex, Y(LS[2]) - 2, { alpha: ea, c: 'ink2', weight: 700, size: narrow ? 11 : 13 });
        api.label(ctx, api.t('keeps 27%', '保留 27%'), ex, Y(LS[2]) + (narrow ? 11 : 14), { alpha: ea, c: 'ink3', size: narrow ? 9.5 : 11.5 });
      }
    }
  ];

  TokenField.mount(root, { count: 1024, aspect: 16 / 9, aspectNarrow: 4 / 3, staticScene: 1, scenes });
})();

/* ==========================================================================
   Page interactions and figures.
   Every chart is drawn from numbers reported in the paper. Figure 2 shows the
   paper's generation orders; in Figure 3 the fixed set follows the paper and
   the selected frames are schematic. Videos stream from the project's video
   set (VID below); posters and input images are local.
   ========================================================================== */
(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const NS = 'http://www.w3.org/2000/svg';
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = {
    ink: '#202124', ink2: '#3c4043', ink3: '#5f6368', ink4: '#9aa0a6', ink5: '#dadce0',
    rule: '#e8eaed', wash: '#f1f3f4', seen: '#d7dbe0', faint: '#f6f7f8',
    acc: '#1a73e8', accMid: '#a8c7fa', accSoft: '#e8f0fe', deep: '#0b57d0', paper: '#ffffff'
  };
  const VID = 'https://videos.zunwang.org/';
  const PST = 'assets/media/posters/p';
  const MED = 'assets/media/';

  /* ======================================================================
     Language: EN / 中文. Every text block exists twice (data-l="en|zh");
     CSS shows one. JS strings go through T(en, zh). The choice is kept.
     ====================================================================== */
  const lang = () => (document.documentElement.dataset.lang === 'zh' ? 'zh' : 'en');
  const T = (en, zh) => (lang() === 'zh' ? zh : en);
  const both = (en, zh) => `<span data-l="en">${en}</span><span data-l="zh">${zh}</span>`;
  function setLang(l, save = true) {
    l = l === 'zh' ? 'zh' : 'en';
    const html = document.documentElement;
    html.dataset.lang = l;
    html.lang = l === 'zh' ? 'zh-CN' : 'en';
    document.title = document.body.dataset[l === 'zh' ? 'titleZh' : 'titleEn'] || document.title;
    document.querySelectorAll('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.setLang === l)));
    if (save) { try { localStorage.setItem('lang', l); } catch (e) { /* private mode */ } }
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: l } }));
  }
  document.querySelectorAll('[data-set-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.setLang)));

  /* ---------- SVG helpers ---------- */
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function tx(parent, x, y, str, cls, anchor) {
    const t = el('text', { x, y, class: cls || 't-mono' }, parent);
    if (anchor) t.setAttribute('text-anchor', anchor);
    t.textContent = str;
    return t;
  }
  function svgIn(host, w, h) {
    host.innerHTML = '';
    return el('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true' }, host);
  }
  const bar = (s, x, y, w, h, fill) => el('rect', { x, y, width: Math.max(0, w), height: h, rx: Math.min(3, h / 2), fill }, s);
  const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  const ord = n => T(n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th', '第 ' + n);
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  /* ======================================================================
     Data
     ====================================================================== */
  /* WorldMemBench: name, params, imaging, aesthetic, 7 static-memory scores, dynamic, rot RPE, trans RPE */
  const WMB = [
    ['HY-WorldPlay', '8.3B', .627, .513, .828, .830, .879, .761, .947, .905, .619, .294, .417, .609],
    ['Matrix-Game 3', '5B', .657, .508, .483, .502, .612, .518, .782, .611, .423, .046, .554, .424],
    ['Matrix-Game 3.5', '5B', .564, .420, .019, .043, .471, .457, .620, .645, .390, .240, .837, 1.018],
    ['SANA-WM', '2.6B', .502, .426, .134, .251, .328, .314, .537, .668, .367, .415, .464, .771],
    ['YUME', '5B', .683, .532, .298, .551, .531, .449, .682, .676, .347, .775, .529, .853],
    ['LingBot-World', '14B', .624, .525, .393, .661, .448, .418, .728, .680, .364, .808, .637, .575],
    ['LingBot-World v2', '14B', .654, .519, .534, .645, .564, .506, .694, .517, .253, .696, .439, .565],
    ['Evoke', '14B', .668, .520, .550, .762, .710, .651, .762, .730, .400, .706, .573, .838],
    ['DreamX-World', '5B', .657, .533, .286, .556, .569, .491, .610, .419, .105, .563, .928, 1.139],
    ['Synchro', '1.3B', .660, .523, .671, .779, .882, .823, .957, .944, .655, .578, .224, .472]
  ];
  const WMB_ROWS = [
    [4, 'Human identity', '人物身份'], [5, 'Human appearance', '人物外观'], [6, 'Object appearance', '物体外观'],
    [7, 'Object geometry', '物体几何'], [8, 'Env. visibility', '环境可见性'], [9, 'Env. depth', '环境深度'],
    [10, 'Env. reconstruction', '环境重建'], [11, 'Dynamic memory', '动态记忆', 'gap'],
    [12, 'Rotation error', '旋转误差', 'gap', 'low'], [13, 'Translation error', '平移误差', 0, 'low']
  ];

  /* ======================================================================
     CHARTS
     ====================================================================== */
  function nChart(host, series, o) {
    const W = host.clientWidth, H = 168, pl = 30, pr = 46, top = 10, bot = 26;
    const s = svgIn(host, W, H);
    const x = N => pl + ((N - 2) / 2) * (W - pl - pr);
    const y = v => top + ((o.max - v) / (o.max - o.min)) * (H - top - bot);
    o.ticks.forEach(v => {
      el('line', { x1: pl, x2: W - pr + 6, y1: y(v), y2: y(v), stroke: C.rule }, s);
      tx(s, pl - 8, y(v) + 4, o.fmt ? o.fmt(v) : String(v), 't-mono-s', 'end');
    });
    [2, 3, 4].forEach(N => tx(s, x(N), H - 6, N === 2 ? 'N = 2' : String(N), 't-mono-s', 'middle'));
    series.forEach(sr => {
      el('polyline', { points: sr.v.map((v, i) => `${x(2 + i)},${y(v)}`).join(' '), fill: 'none', stroke: sr.ours ? C.acc : C.ink4, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
      sr.v.forEach((v, i) => el('circle', { cx: x(2 + i), cy: y(v), r: sr.ours ? 4.5 : 4, fill: sr.ours ? C.acc : C.ink4, stroke: C.paper, 'stroke-width': 1.5 }, s));
      tx(s, x(4) + 10, y(sr.v[2]) + 4, (o.vfmt || (v => v.toFixed(1)))(sr.v[2]), sr.ours ? 't-sans-b t-acc' : 't-sans-b');
    });
  }

  const charts = {

    /* Figure 4 left — speedup over full attention, four views */
    speed(host) {
      const W = host.clientWidth, rows = [['10 s', 1.17], ['20 s', 1.56], ['30 s', 1.86]];
      const pl = 40, pr = 54, top = 20, rh = 34, H = top + rows.length * rh + 30;
      const s = svgIn(host, W, H);
      const x = v => pl + (v / 2) * (W - pl - pr);
      el('line', { x1: x(1), x2: x(1), y1: top - 4, y2: top + rows.length * rh, stroke: C.ink4, 'stroke-dasharray': '2 3' }, s);
      tx(s, x(1) + 5, top - 8, T('= full attention', '= 全注意力'), 't-mono-s');
      rows.forEach(([lab, v], i) => {
        const y = top + i * rh + 9;
        tx(s, pl - 10, y + 11, lab, 't-mono', 'end');
        bar(s, x(0), y, x(v) - x(0), 14, C.acc);
        tx(s, x(v) + 8, y + 12, v.toFixed(2) + '×', 't-sans-b t-acc');
      });
      const ya = top + rows.length * rh + 6;
      el('line', { x1: x(0), x2: x(2), y1: ya, y2: ya, stroke: C.ink4 }, s);
      [0, 1, 2].forEach(v => { el('line', { x1: x(v), x2: x(v), y1: ya, y2: ya + 4, stroke: C.ink4 }, s); tx(s, x(v), ya + 17, v + '×', 't-mono-s', 'middle'); });
    },

    /* Figure 4 right — top-24 frame recall at 20 s */
    recall(host) {
      const W = host.clientWidth;
      const rows = [[T('Synchro’s selector', 'Synchro 的选择器'), 94, true], [T('DSA-style indexer', 'DSA 式索引器'), 85], [T('Wonder-style retrieval', 'Wonder 式检索'), 82]];
      const rh = 42, pr = 46, H = rows.length * rh + 8;
      const s = svgIn(host, W, H), x = v => (v / 100) * (W - pr);
      rows.forEach(([lab, v, ours], i) => {
        const y = i * rh;
        tx(s, 0, y + 13, lab, ours ? 't-sans-b t-acc' : 't-sans');
        bar(s, 0, y + 21, x(100), 10, C.wash);
        bar(s, 0, y + 21, x(v), 10, ours ? C.acc : C.ink4);
        tx(s, W - pr + 8, y + 30, v + '%', ours ? 't-sans-b t-acc' : 't-sans-b');
      });
    },

    /* Figure 5 — training data */
    data(host) {
      const W = host.clientWidth, narrow = W < 520;
      const groups = [
        [T('Synchronized · groups', '同步数据 · 组'), [
          ['SyncOpenVid', 60, '≈ 60K', T('4.1 views', '4.1 个视角'), true],
          ['SyncInfinigen', 10, '≈ 10K', T('3.7 views', '3.7 个视角'), true],
          ['MultiCamVideo', 13.6, '13.6K', T('10 views', '10 个视角')]
        ]],
        [T('Single view · clips', '单视角数据 · 片段'), [
          ['OpenVid', 44.3, '44.3K'], ['DL3DV', 43.0, '43.0K'], ['SpatialVID', 30.3, '30.3K'],
          [T('Unreal Engine 5 renders', '虚幻引擎 5 渲染'), 29.3, '29.3K']
        ]]
      ];
      const lw = narrow ? 118 : 172, pr = narrow ? 104 : 140, rh = 26, gh = 30;
      let H = 4; groups.forEach(g => (H += gh + g[1].length * rh));
      const s = svgIn(host, W, H), x = v => lw + (v / 60) * (W - lw - pr);
      let y = 0;
      groups.forEach(([gl, rows], gi) => {
        tx(s, 0, y + 19, gl, 't-sans-b');
        y += gh;
        rows.forEach(([name, v, val, views, ours]) => {
          tx(s, 0, y + 14, name, ours ? 't-sans t-acc' : 't-sans');
          bar(s, lw, y + 5, x(v) - lw, 12, ours ? C.acc : gi ? C.ink5 : C.ink4);
          const t = tx(s, x(v) + 8, y + 15, val, ours ? 't-sans-b t-acc' : 't-sans-b');
          if (views) { const ts = el('tspan', { class: 't-mono-s', dx: 6 }, t); ts.textContent = views; }
          y += rh;
        });
      });
    },

    /* Figure 7 — scaling the number of players */
    'np-sync'(host) { nChart(host, [{ v: [30.7, 29.2, 27.6] }, { v: [45.3, 45.8, 44.8], ours: 1 }], { min: 20, max: 50, ticks: [20, 30, 40, 50] }); },
    'np-mem'(host) { nChart(host, [{ v: [17.80, 17.29, 16.74] }, { v: [19.07, 18.54, 18.30], ours: 1 }], { min: 16, max: 20, ticks: [16, 18, 20], vfmt: v => v.toFixed(2) }); },
    'np-cross'(host) { nChart(host, [{ v: [31.2, 28.7, 26.2] }, { v: [50.4, 49.1, 49.2], ours: 1 }], { min: 20, max: 55, ticks: [20, 30, 40, 50] }); },

    /* Figure 13 — lockstep against view-time, within the training range */
    'ir-sync'(host) { nChart(host, [{ v: [45.8, 40.5, 34.0] }, { v: [45.6, 43.8, 39.8], ours: 1 }], { min: 30, max: 50, ticks: [30, 40, 50] }); },
    'ir-cross'(host) { nChart(host, [{ v: [44.4, 34.6, 27.8] }, { v: [47.8, 40.2, 35.1], ours: 1 }], { min: 20, max: 50, ticks: [20, 30, 40, 50] }); },

    /* Figure 10 — WorldMemBench rank strips */
    wmb(host) {
      const W = host.clientWidth, narrow = W < 560;
      const lw = narrow ? 112 : 160, pr = 44, rh = narrow ? 30 : 32, gap = 12;
      const nGap = WMB_ROWS.filter(r => r[3] === 'gap').length;
      const H = WMB_ROWS.length * rh + nGap * gap + 4;
      const s = svgIn(host, W, H);
      const ro = host.closest('figure').querySelector('.readout');
      const roK = ro.querySelector('.ro-k'), roV = ro.querySelector('.ro-v');
      const idle = () => { roK.textContent = 'Synchro'; roV.textContent = T('first or second on all seven static-memory metrics, and the lowest rotation error', '七项静态记忆指标全部第一或第二，旋转误差最低'); };
      idle();
      let y = 0;
      WMB_ROWS.forEach(([k, en, zh, g, low]) => {
        if (g === 'gap') y += gap;
        const cy = y + rh / 2;
        const vals = WMB.map(m => m[k]), lo = Math.min(...vals), hi = Math.max(...vals);
        const x0 = lw + 8, x1 = W - pr - 8;
        const x = v => x0 + (low ? (hi - v) : (v - lo)) / (hi - lo) * (x1 - x0);
        tx(s, 0, cy + 4, T(en, zh), narrow ? 't-mono' : 't-sans');
        el('line', { x1: lw, x2: W - pr, y1: cy, y2: cy, stroke: C.rule, 'stroke-width': 2, 'stroke-linecap': 'round' }, s);
        const ours = WMB.length - 1;
        const rank = 1 + vals.filter(v => (low ? v < vals[ours] : v > vals[ours])).length;
        WMB.forEach((m, i) => {
          if (i === ours) return;
          el('circle', { cx: x(m[k]), cy, r: 4.5, fill: C.ink4, stroke: C.paper, 'stroke-width': 1.5, 'fill-opacity': 0.75 }, s);
        });
        el('circle', { cx: x(vals[ours]), cy, r: 6.5, fill: C.acc, stroke: C.paper, 'stroke-width': 2 }, s);
        tx(s, W - pr + 12, cy + 4, ord(rank), rank <= 2 ? 't-sans-b t-acc' : 't-sans-b');
        WMB.forEach((m, i) => {
          const hit = el('circle', { cx: x(m[k]), cy, r: 9, fill: 'transparent', tabindex: 0, style: 'cursor:pointer;outline:none' }, s);
          const show = () => { roK.textContent = `${m[0]} · ${m[1]}`; roV.textContent = `${T(en, zh)}: ${m[k].toFixed(3)}`; };
          hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show);
          hit.addEventListener('mouseleave', idle); hit.addEventListener('blur', idle);
          if (i === ours) hit.parentNode.appendChild(hit);
        });
        y += rh;
      });
    },

    /* Figure 14 — time positions of distant memory */
    tshift(host) {
      const W = host.clientWidth, narrow = W < 520, H = 236;
      const cats = [T('Shifted back 20 s', '往前挪 20 秒'), T('Shifted back 40 s', '往前挪 40 秒'), T('Permuted', '随机打乱')];
      const ser = [
        { c: C.ink4, v: [-2.1, -2.0, -1.2] },
        { c: C.ink2, v: [-0.9, -0.7, -0.6] },
        { c: C.acc, v: [-0.2, -0.0, 0.4], ours: 1 }
      ];
      const pl = 46, top = 22, bot = 34, lo = -2.4, hi = 0.6;
      const s = svgIn(host, W, H);
      const y = v => top + ((hi - v) / (hi - lo)) * (H - top - bot);
      [[0, '0 dB'], [-1, '−1'], [-2, '−2']].forEach(([v, l]) => {
        el('line', { x1: pl, x2: W, y1: y(v), y2: y(v), stroke: v === 0 ? C.ink4 : C.rule }, s);
        tx(s, pl - 8, y(v) + 4, l, 't-mono-s', 'end');
      });
      const gw = (W - pl) / 3, bw = Math.min(30, gw / (narrow ? 4.2 : 5.5)), sp = bw * 1.25;
      cats.forEach((cat, g) => {
        const cx = pl + gw * (g + 0.5);
        ser.forEach((sr, j) => {
          const v = sr.v[g], bx = cx + (j - 1) * sp - bw / 2;
          const y0 = y(0), y1 = y(v);
          el('rect', { x: bx, y: Math.min(y0, y1), width: bw, height: Math.max(1.5, Math.abs(y1 - y0)), rx: 2, fill: sr.c }, s);
          const ly = v < 0 ? y1 + 14 : y1 - 6;
          tx(s, bx + bw / 2, ly, signed(v), sr.ours ? 't-mono t-acc' : 't-mono', 'middle');
        });
        tx(s, cx, H - 8, cat, 't-sans', 'middle');
      });
    }
  };

  function drawCharts() {
    document.querySelectorAll('[data-chart]').forEach(h => {
      const f = charts[h.dataset.chart];
      if (f && h.clientWidth) { h._w = h.clientWidth; f(h); }
    });
  }

  /* ======================================================================
     Figure 2 — settings as generation orders (four views × six seconds)
     ====================================================================== */
  const orders = (() => {
    const fig = document.getElementById('orders');
    if (!fig) return null;
    const host = document.getElementById('orders-grid'), btn = fig.querySelector('[data-toggle="orders"]');
    const roK = fig.querySelector('.ro-k'), roV = fig.querySelector('.ro-v');
    const R = 4, M = 6;
    let mode = 'multi', steps = [], k = 0, timer = null, playing = !REDUCE, visible = false, cell = {}, text = {};

    function buildSteps(md) {
      const out = [];
      if (md === 'lockstep') for (let m = 1; m <= M; m++) out.push([0, 1, 2, 3].map(v => [v, m]));
      else if (md === 'single') for (let m = 1; m <= M; m++) out.push([[0, m]]);
      else if (md === 'multi') for (let m = 1; m <= M; m++) for (let v = 0; v < R; v++) out.push([[v, m]]);
      else if (md === 'source') for (let m = 1; m <= M; m++) for (let v = 1; v < R; v++) out.push([[v, m]]);
      else if (md === 'reshoot') for (let v = 1; v < R; v++) for (let m = 1; m <= M; m++) out.push([[v, m]]);
      else {
        const r = rng(11), next = [1, 1, 1, 1];
        while (out.length < R * M) {
          const open = [0, 1, 2, 3].filter(v => next[v] <= M);
          const v = open[Math.floor(r() * open.length)];
          out.push([[v, next[v]++]]);
        }
      }
      return out;
    }
    const unused = v => mode === 'single' && v > 0;
    const given = (v, m) => !unused(v) && (m === 0 || ((mode === 'source' || mode === 'reshoot') && v === 0));

    function build() {
      const W = host.clientWidth, narrow = W < 520;
      if (W < 200) return;
      const lw = narrow ? 50 : 66, top = 22, g = narrow ? 3 : 5;
      const cw = (W - lw - g * M) / (M + 1), ch = Math.min(narrow ? 30 : 42, cw * 0.6);
      const H = top + R * ch + (R - 1) * g + 2;
      const s = svgIn(host, W, H);
      cell = {}; text = {};
      for (let m = 0; m <= M; m++) tx(s, lw + m * (cw + g) + cw / 2, 13, m === 0 ? T('root', '根帧') : `${m} s`, 't-mono-s', 'middle');
      for (let v = 0; v < R; v++) {
        const y = top + v * (ch + g);
        const lab = (mode === 'source' || mode === 'reshoot') && v === 0 ? T('source', '源视频') : T(`view ${v + 1}`, `视角 ${v + 1}`);
        tx(s, 0, y + ch / 2 + 4, lab, unused(v) ? 't-mono-s' : 't-mono');
        for (let m = 0; m <= M; m++) {
          const x = lw + m * (cw + g);
          cell[`${v}:${m}`] = el('rect', { x, y, width: cw, height: ch, rx: 5, class: 'cell', fill: C.wash }, s);
          text[`${v}:${m}`] = tx(s, x + cw / 2, y + ch / 2 + 4, '', 't-cell', 'middle');
        }
      }
      paint();
    }

    function paint() {
      if (!steps.length || !cell['0:0']) return;
      const at = new Map();
      steps.forEach((st, i) => st.forEach(([v, m]) => at.set(`${v}:${m}`, i)));
      const cur = k < steps.length ? steps[k] : [], curSet = new Set(cur.map(([v, m]) => `${v}:${m}`));
      const curM = cur.length ? cur[0][1] : 0;
      let nRead = 0, nSame = 0;
      for (let v = 0; v < R; v++) for (let m = 0; m <= M; m++) {
        const key = `${v}:${m}`, i = at.get(key), r = cell[key], t = text[key];
        let fill = C.wash, label = '', cls = 't-cell', stroke = 'none';
        const isGiven = given(v, m), generated = isGiven || (i !== undefined && i < k);
        if (unused(v)) fill = '#fbfbfc';
        else if (curSet.has(key)) { fill = C.acc; label = i + 1; cls = 't-cell t-white'; }
        else if (isGiven) fill = '#80868b';
        else if (generated) { fill = C.seen; label = i + 1; }
        if (cur.length && !curSet.has(key) && !unused(v) && generated) {
          const readable = mode === 'lockstep' ? m < curM : true;
          if (readable) {
            nRead++;
            if (m === curM) nSame++;
            if (isGiven) stroke = C.accMid; else { fill = C.accMid; cls = 't-cell t-ink'; }
          }
        }
        r.setAttribute('fill', fill);
        r.setAttribute('stroke', stroke);
        r.setAttribute('stroke-width', stroke === 'none' ? 0 : 3);
        t.textContent = label;
        t.setAttribute('class', cls);
      }
      if (cur.length) {
        const [v, m] = cur[0];
        roK.textContent = T(`Step ${k + 1} of ${steps.length}`, `第 ${k + 1} / ${steps.length} 步`);
        if (mode === 'lockstep') roV.textContent = T(`all four views of second ${m} at once · reads ${nRead} cells, none from second ${m}`, `第 ${m} 秒的四个视角同时生成 · 读 ${nRead} 个格子，其中没有第 ${m} 秒的`);
        else roV.textContent = T(`view ${v + 1}, second ${m} · reads ${nRead} cells, ${nSame} of them from second ${m}`, `视角 ${v + 1}，第 ${m} 秒 · 读 ${nRead} 个格子，其中 ${nSame} 个来自第 ${m} 秒`);
      } else {
        roK.textContent = T('Done', '完成');
        roV.textContent = T(`${steps.length} steps, then the order starts again`, `共 ${steps.length} 步，然后重新开始`);
      }
    }

    function tick() {
      timer = null;
      k = k >= steps.length ? 0 : k + 1;
      paint();
      schedule();
    }
    function schedule() {
      clearTimeout(timer); timer = null;
      if (!playing || !visible) return;
      const d = k >= steps.length ? 1800 : mode === 'lockstep' ? 950 : mode === 'single' ? 700 : 520;
      timer = setTimeout(tick, d);
    }
    function setMode(md) {
      mode = md; steps = buildSteps(md); k = 0;
      fig.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === md)));
      build(); schedule();
    }
    const relabel = () => { btn.textContent = playing ? T('Pause', '暂停') : T('Play', '播放'); };
    fig.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    btn.addEventListener('click', () => { playing = !playing; relabel(); schedule(); });
    if (REDUCE) { btn.hidden = false; }
    steps = buildSteps(mode);
    k = REDUCE ? 9 : 0;
    build(); relabel();
    if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => { visible = e.isIntersecting; schedule(); }), { threshold: 0.3 }).observe(host);
    else { visible = true; schedule(); }
    return { build, relabel };
  })();

  /* ======================================================================
     Figure 3 — what one chunk reads (fixed set + K selected frames)
     ====================================================================== */
  const reads = (() => {
    const fig = document.getElementById('reads-fig');
    if (!fig) return null;
    const host = document.getElementById('reads'), btn = fig.querySelector('[data-toggle="reads"]');
    const roK = fig.querySelector('.ro-k'), roV = fig.querySelector('.ro-v');
    const R = 4, S = 20, K = 24;
    const order = [];
    for (let s = 1; s <= S; s++) for (let v = 0; v < R; v++) order.push([v, s]);
    const START = order.findIndex(([v, s]) => v === 0 && s === 8);
    let qi = order.findIndex(([v, s]) => v === 2 && s === 17), timer = null, playing = !REDUCE, visible = false;
    let frame = {}, outline = null, geo = null;
    if (!REDUCE) qi = START;

    /* schematic camera headings (degrees) for the four views */
    const heading = (v, t) => [0, 95, 190, 280][v] + [110, 90, 130, 80][v] * Math.sin((2 * Math.PI * t) / [13, 10, 16, 8.5][v] + [0.3, 1.7, 2.9, 4.1][v]);
    const ft = (s, j) => s - 1 + (j + 0.5) / 4;

    function compute(v, s) {
      const gen = (u, t) => t < s || (t === s && u < v);
      const fixed = new Set();
      for (let u = 0; u < R; u++) fixed.add(`${u}:0:0`);
      for (let u = 0; u < v; u++) for (let j = 0; j < 4; j++) fixed.add(`${u}:${s}:${j}`);
      if (s > 1) for (let j = 0; j < 4; j++) fixed.add(`${v}:${s - 1}:${j}`);
      const hq = heading(v, s - 0.5), cand = [];
      for (let u = 0; u < R; u++) for (let t = 1; t <= S; t++) {
        if (!gen(u, t)) continue;
        for (let j = 0; j < 4; j++) {
          const key = `${u}:${t}:${j}`;
          if (fixed.has(key)) continue;
          cand.push([Math.cos(((heading(u, ft(t, j)) - hq) * Math.PI) / 180) + 0.02 * (t / S), key]);
        }
      }
      cand.sort((a, b) => b[0] - a[0]);
      return { gen, fixed, sel: new Set(cand.slice(0, K).map(c => c[1])) };
    }

    function build() {
      const W = host.clientWidth, narrow = W < 520;
      if (W < 200) return;
      const lw = narrow ? 48 : 62, top = 20, rg = narrow ? 5 : 7, ch = narrow ? 24 : 32;
      const cw = (W - lw) / (S + 0.75), pad = narrow ? 1 : 2.5, fg = narrow ? 0.8 : 1.6;
      const fw = (cw - 2 * pad - 3 * fg) / 4;
      const H = top + R * ch + (R - 1) * rg + 2;
      const s = svgIn(host, W, H);
      const cx0 = lw + cw * 0.75;
      const chunkX = t => cx0 + (t - 1) * cw;
      geo = { lw, top, rg, ch, cw, pad, fg, fw, cx0, chunkX };
      frame = {};
      const ticks = narrow ? [10, 20] : [5, 10, 15, 20];
      tx(s, lw + (cw * 0.75) / 2, 12, T('root', '根帧'), 't-mono-s', 'middle');
      ticks.forEach(t => tx(s, chunkX(t) + cw / 2, 12, `${t} s`, 't-mono-s', 'middle'));
      for (let v = 0; v < R; v++) {
        const y = top + v * (ch + rg);
        tx(s, 0, y + ch / 2 + 4, T(`view ${v + 1}`, `视角 ${v + 1}`), 't-mono');
        const rw = Math.max(3, fw * 1.2);
        frame[`${v}:0:0`] = el('rect', { x: lw + (cw * 0.75 - rw) / 2, y, width: rw, height: ch, rx: 1.5, class: 'cell', fill: C.wash }, s);
        for (let t = 1; t <= S; t++) {
          for (let j = 0; j < 4; j++) {
            frame[`${v}:${t}:${j}`] = el('rect', { x: chunkX(t) + pad + j * (fw + fg), y, width: Math.max(0.8, fw), height: ch, rx: Math.min(1.5, fw / 2), class: 'cell', fill: C.wash }, s);
          }
          const hit = el('rect', { x: chunkX(t), y: y - rg / 2, width: cw, height: ch + rg, fill: 'transparent', class: 'hit' }, s);
          hit.addEventListener('click', () => { qi = order.findIndex(([a, b]) => a === v && b === t); paint(); schedule(); });
        }
      }
      outline = el('rect', { fill: 'none', stroke: C.acc, 'stroke-width': 2, rx: 4, 'pointer-events': 'none' }, s);
      paint();
    }

    function paint() {
      if (!geo) return;
      const [v, s] = order[qi], { gen, fixed, sel } = compute(v, s);
      for (const key in frame) {
        const [u, t] = key.split(':').map(Number);
        let fill = C.faint;
        if (u === v && t === s) fill = C.ink;
        else if (fixed.has(key)) fill = C.accMid;
        else if (sel.has(key)) fill = C.acc;
        else if (t === 0 || gen(u, t)) fill = C.seen;
        frame[key].setAttribute('fill', fill);
      }
      const y = geo.top + v * (geo.ch + geo.rg);
      outline.setAttribute('x', geo.chunkX(s) - 1.5); outline.setAttribute('y', y - 3);
      outline.setAttribute('width', geo.cw + 3); outline.setAttribute('height', geo.ch + 6);
      const views = new Set(), secs = new Set();
      sel.forEach(key => { const [u, t] = key.split(':'); views.add(u); secs.add(`${u}:${t}`); });
      roK.textContent = T(`View ${v + 1} · second ${s}`, `视角 ${v + 1} · 第 ${s} 秒`);
      roV.textContent = T(`reads ${fixed.size} fixed frames and ${sel.size} selected ones, from ${views.size} views and ${secs.size} chunks`, `读取 ${fixed.size} 个固定帧和 ${sel.size} 个选中帧，选中帧来自 ${views.size} 个视角的 ${secs.size} 个块`);
    }

    function tick() {
      timer = null;
      qi = qi >= order.length - 1 ? START : qi + 1;
      paint(); schedule();
    }
    function schedule() {
      clearTimeout(timer); timer = null;
      if (!playing || !visible) return;
      timer = setTimeout(tick, qi === order.length - 1 ? 2200 : 760);
    }
    const relabel = () => { btn.textContent = playing ? T('Pause', '暂停') : T('Play', '播放'); };
    btn.addEventListener('click', () => { playing = !playing; relabel(); schedule(); });
    build(); relabel();
    if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => { visible = e.isIntersecting; schedule(); }), { threshold: 0.3 }).observe(host);
    else { visible = true; schedule(); }
    return { build, relabel };
  })();

  /* ======================================================================
     Videos: groups that load when on screen and play in sync
     ====================================================================== */
  const syncs = new Map();
  class Sync {
    constructor(host) {
      this.host = host; this.visible = false; this.userPaused = REDUCE; this.vids = []; this.token = 0;
      syncs.set(host.id, this);
      const b = document.querySelector(`[data-vtoggle="${host.id}"]`);
      if (b) b.addEventListener('click', () => this.toggle());
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(es => es.forEach(e => { this.visible = e.isIntersecting; this.visible ? this.resume() : this.pause(); }), { threshold: 0.25 }).observe(host);
      } else this.visible = true;
      this.label();
    }
    refresh() {
      this.vids = [...this.host.querySelectorAll('video')];
      this.token++; this.started = false;
      const lead = this.vids[0];
      if (!lead) return;
      lead.onended = () => this.restart();
      lead.ontimeupdate = () => {
        const t = lead.currentTime;
        this.vids.forEach(v => { if (v !== lead && !v.paused && v.duration > t && Math.abs(v.currentTime - t) > 0.25) v.currentTime = t; });
      };
      if (this.visible) this.resume();
    }
    load() { this.vids.forEach(v => { if (!v.getAttribute('src')) { v.preload = 'auto'; v.src = v.dataset.src; } }); }
    ready() {
      return Promise.all(this.vids.map(v => (v.readyState >= 3 ? 0 : new Promise(r => {
        const done = () => { v.removeEventListener('canplay', done); r(); };
        v.addEventListener('canplay', done); setTimeout(done, 6000);
      }))));
    }
    async resume() {
      if (this.userPaused || !this.visible || !this.vids.length) return;
      const tok = this.token;
      this.load();
      if (!this.started) {
        await this.ready();
        if (tok !== this.token || !this.visible || this.userPaused) return;
        this.vids.forEach(v => { v.currentTime = 0; });
        this.started = true;
      } else {
        const t = this.vids[0].currentTime;
        this.vids.forEach(v => { if (v.duration > t && Math.abs(v.currentTime - t) > 0.1) v.currentTime = t; });
      }
      this.vids.forEach(v => v.play().catch(() => {}));
    }
    pause() { this.vids.forEach(v => v.pause()); }
    restart() { this.vids.forEach(v => { v.currentTime = 0; v.play().catch(() => {}); }); }
    toggle() { this.userPaused = !this.userPaused; this.userPaused ? this.pause() : this.resume(); this.label(); }
    label() { const b = document.querySelector(`[data-vtoggle="${this.host.id}"]`); if (b) b.textContent = this.userPaused ? T('Play', '播放') : T('Pause', '暂停'); }
    unload() { this.vids.forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); }); this.vids = []; this.token++; }
  }

  function vtile(id, o = {}) {
    const d = document.createElement('div');
    d.className = 'vt' + (o.cls ? ' ' + o.cls : '') + (o.ours ? ' is-ours' : '');
    const v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.setAttribute('muted', '');
    v.playsInline = true; v.setAttribute('playsinline', '');
    v.preload = 'none';
    v.setAttribute('disablepictureinpicture', '');
    v.poster = PST + id.slice(1) + '.jpg';
    v.dataset.src = VID + id + '.mp4';
    if (o.alt) v.setAttribute('aria-label', o.alt);
    const name = o.name ? Object.assign(document.createElement('div'), { className: 'vt-name', innerHTML: o.name + (o.sub ? `<span class="sub">${o.sub}</span>` : '') }) : null;
    if (name && o.nameTop) d.append(name);
    d.append(v);
    if (name && !o.nameTop) d.append(name);
    return d;
  }

  function thumbStrip(host, items, onPick) {
    host.innerHTML = '';
    items.forEach((src, j) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', T(`Example ${j + 1}`, `例子 ${j + 1}`));
      const im = new Image(); im.src = src; im.alt = ''; im.loading = 'lazy'; im.width = 640; im.height = 368;
      b.append(im);
      b.addEventListener('click', () => onPick(j));
      host.append(b);
    });
    return i => host.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
  }

  /* ---------- Figure 6 — multiplayer gallery ---------- */
  (() => {
    const fig = document.getElementById('mp-fig');
    if (!fig) return;
    const grid = document.getElementById('mp-grid'), thumbs = document.getElementById('mp-thumbs'), note = document.getElementById('mp-note');
    const SETS = {
      image: [
        { img: 'i0039', v: ['v0031', 'v0019', 'v0026', 'v0286'] },
        { img: 'i0037', v: ['v0227', 'v0111', 'v0251', 'v0098'] },
        { img: 'i0040', v: ['v0043', 'v0229', 'v0027', 'v0068'] },
        { img: 'i0044', v: ['v0231', 'v0384', 'v0372', 'v0365'] },
        { img: 'i0046', v: ['v0396', 'v0397', 'v0398', 'v0399'] },
        { img: 'i0056', v: ['v0357', 'v0091', 'v0269', 'v0157'] }
      ],
      video: [
        { v: ['v0071', 'v0325', 'v0212', 'v0025'] },
        { v: ['v0181', 'v0395', 'v0040', 'v0056'] },
        { v: ['v0154', 'v0284', 'v0048', 'v0264'] },
        { v: ['v0213', 'v0150', 'v0259', 'v0175'] }
      ]
    };
    const sync = new Sync(grid);
    let set = 'image', mark = () => {};
    function show(i) {
      sync.unload(); grid.innerHTML = '';
      SETS[set][i].v.forEach((id, j) => grid.append(vtile(id, { alt: set === 'video' && j === 0 ? 'Source video' : `Player ${set === 'video' ? j : j + 1}` })));
      mark(i);
      sync.refresh();
    }
    function setSet(name) {
      set = name;
      thumbs.className = 'thumbs' + (name === 'video' ? ' n4' : '');
      mark = thumbStrip(thumbs, SETS[name].map(ex => (ex.img ? MED + ex.img + '.jpg' : PST + ex.v[0].slice(1) + '.jpg')), show);
      note.innerHTML = name === 'image'
        ? both('All four players start from the selected input image.', '四个玩家都从选中的输入图像出发。')
        : both('Top left is the source video; the other three are players.', '左上是源视频，其余三个是玩家。');
      fig.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.set === name)));
      show(0);
    }
    fig.querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => setSet(b.dataset.set)));
    setSet('image');
  })();

  /* ---------- Figure 8 — multiplayer baselines, one row per method ---------- */
  (() => {
    const host = document.getElementById('mpcmp');
    if (!host) return;
    [['v0084', 'Synchro', '1.3B', true], ['v0326', 'ConsistWorld', '14B'], ['v0110', 'Solaris<sup>*</sup>'], ['v0386', 'γ-World<sup>*</sup>']]
      .forEach(([id, name, sub, ours]) => host.append(vtile(id, { cls: 'strip', ours, name, sub, nameTop: true, alt: name.replace(/<[^>]+>/g, '') })));
    new Sync(host).refresh();
  })();

  /* ---------- Figure 9 — source-video comparison ---------- */
  (() => {
    const grid = document.getElementById('src-grid'), thumbs = document.getElementById('src-thumbs');
    if (!grid) return;
    const EX = [['v0268', 'v0194', 'v0379', 'v0219'], ['v0146', 'v0373', 'v0331', 'v0011'], ['v0010', 'v0288', 'v0032', 'v0126']];
    const NAMES = [[both('Source video', '源视频')], ['InSpatio-World 1.0'], ['InSpatio-World 1.5'], ['Synchro', both('ours', '本文'), true]];
    const sync = new Sync(grid);
    let mark = () => {};
    function show(i) {
      sync.unload(); grid.innerHTML = '';
      EX[i].forEach((id, j) => grid.append(vtile(id, { name: NAMES[j][0], sub: NAMES[j][1], ours: NAMES[j][2], alt: NAMES[j][0].replace(/<[^>]+>/g, ' ') })));
      mark(i); sync.refresh();
    }
    mark = thumbStrip(thumbs, EX.map(e => PST + e[0].slice(1) + '.jpg'), show);
    show(0);
  })();

  /* ---------- Figure 11 — two full turns ---------- */
  (() => {
    const grid = document.getElementById('rot-grid');
    if (!grid) return;
    [['v0241', 'Synchro', '19.52 dB', true], ['v0161', 'LOCI', '13.36 dB'], ['v0301', 'HY-WorldPlay', '13.71 dB'], ['v0022', 'LingBot-World v2', '10.45 dB']]
      .forEach(([id, name, sub, ours]) => grid.append(vtile(id, { cls: 'tall', name, sub, ours, alt: name })));
    new Sync(grid).refresh();
  })();

  /* ---------- Figure 12 — a minute from one image ---------- */
  (() => {
    const grid = document.getElementById('long-grid'), thumbs = document.getElementById('long-thumbs');
    if (!grid) return;
    const EX = ['v0368', 'v0412', 'v0411'];
    const sync = new Sync(grid);
    let mark = () => {};
    function show(i) { sync.unload(); grid.innerHTML = ''; grid.append(vtile(EX[i], { alt: 'Single-player rollout' })); mark(i); sync.refresh(); }
    mark = thumbStrip(thumbs, EX.map(id => PST + id.slice(1) + '.jpg'), show);
    show(0);
  })();

  /* ---------- Figure 15 — applications ---------- */
  (() => {
    const fig = document.getElementById('apps-fig'), panel = document.getElementById('apps-panel');
    if (!fig) return;
    const sync = new Sync(panel);
    const desc = (en, zh) => `<p class="vdesc" data-l="en">${en}</p><p class="vdesc" data-l="zh">${zh}</p>`;
    const k = (en, zh) => `<div class="vrow-k">${both(en, zh)}</div>`;
    const APPS = {
      pano() {
        panel.innerHTML = k('Cached panorama · the yellow outline is the initial view', '缓存的全景图 · 黄框是初始视角') +
          `<div class="vt pano"><img src="${MED}i0007.jpg" width="960" height="160" alt="Panorama of a hall with plants and benches" data-zoom data-caption="Cached panorama" data-caption-zh="缓存的全景图"></div>` +
          k('Player', '玩家') + '<div class="vgrid g1" data-slot></div>' +
          desc('A sweep of the panorama is cached as one view, with its camera rotations. The player walks away while looking left and right and later returns, and what it sees stays consistent with the panorama.', '把全景图扫一遍渲染成视频，连同相机旋转作为一个视角缓存起来。玩家一边左右张望一边走远，之后再回来，看到的画面始终与全景图一致。');
        panel.querySelector('[data-slot]').append(vtile('v0062', { alt: 'Player exploring the panorama' }));
      },
      sparse() {
        panel.innerHTML = k('Given views, cached with their cameras', '给定视图，连同相机一起缓存') +
          `<div class="vgrid g3">${['i0004', 'i0019', 'i0023'].map((im, j) => `<div class="vt"><img src="${MED}${im}.jpg" width="640" height="368" alt="Given view ${j + 1}" data-zoom data-caption="Given view ${j + 1}" data-caption-zh="给定视图 ${j + 1}"></div>`).join('')}</div>` +
          k('Exploration', '探索') + '<div class="vgrid g2" data-slot></div>' +
          desc('The three given views are cached as the roots of other view slots, and the player explores the scene by generating new views. The held-out real video follows the same camera path, for comparison.', '三张给定视图作为其他视角槽位的根帧缓存起来，玩家通过生成新视角来探索场景。作为对照，留出的真实视频沿着同样的相机路径。');
        const slot = panel.querySelector('[data-slot]');
        slot.append(vtile('v0136', { name: both('Real video (held out)', '真实视频（留出）'), alt: 'Real video, held out' }));
        slot.append(vtile('v0205', { name: both('Generated by Synchro', 'Synchro 生成'), ours: true, alt: 'Generated by Synchro' }));
      },
      person() {
        panel.innerHTML = '<div class="vgrid g2" data-slot></div>' +
          desc('The two views start at the character and behind it, and are generated as synchronized views zero-shot, without training on paired gameplay data. Prompt following lets the third-person view show the motion that the text describes.', '两个视角分别从角色身上和角色身后出发，零样本地生成为同步的视角，训练时没有用过成对的游戏数据。得益于对提示词的遵循，第三人称视角能呈现文本描述的角色动作。');
        const slot = panel.querySelector('[data-slot]');
        slot.append(vtile('v0223', { name: both('Third person', '第三人称'), alt: 'Third-person view' }));
        slot.append(vtile('v0151', { name: both('First person', '第一人称'), alt: 'First-person view' }));
      },
      sight() {
        panel.innerHTML = '<div class="vgrid g2" data-slot></div>' +
          desc('An auxiliary observer keeps watching an event while the player looks away. The observer is generated only in latent space and cached, without decoding it to pixels (it is decoded here for display). When the player turns back, the event has moved on, consistent with what the observer saw.', '玩家看向别处时，一个辅助的观察者视角持续观看事件。观察者只在潜空间里生成并缓存，不解码成像素（这里为了展示才解码）。玩家转回来时，事件已经向前发展，并且与观察者看到的一致。');
        const slot = panel.querySelector('[data-slot]');
        slot.append(vtile('v0208', { name: both('Observer', '观察者'), alt: 'Observer view' }));
        slot.append(vtile('v0389', { name: both('Player', '玩家'), alt: 'Player view' }));
      }
    };
    function show(app) {
      sync.unload();
      APPS[app]();
      fig.querySelectorAll('[data-app]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.app === app)));
      sync.refresh();
    }
    fig.querySelectorAll('[data-app]').forEach(b => b.addEventListener('click', () => show(b.dataset.app)));
    show('pano');
  })();

  /* ---------- WorldMemBench table (in the fold) ---------- */
  (() => {
    const body = document.getElementById('wmb-body');
    if (!body) return;
    const cols = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    const best = cols.map(k => { const v = WMB.map(m => m[k]); return k >= 12 ? Math.min(...v) : Math.max(...v); });
    body.innerHTML = WMB.map((m, i) => `<tr${i === WMB.length - 1 ? ' class="ours"' : ''}><td>${m[0]}</td><td class="num">${m[1]}</td>${cols.map((k, j) => `<td class="num${m[k] === best[j] ? ' best' : ''}">${m[k].toFixed(3)}</td>`).join('')}</tr>`).join('');
  })();

  /* ======================================================================
     Contents rail (filled from the h2 headings) and active section
     ====================================================================== */
  (() => {
    const list = document.querySelector('.ar-toc ol');
    if (!list) return;
    const heads = [...document.querySelectorAll('.ar-main h2[id]')];
    heads.forEach(h => {
      const li = document.createElement('li'), a = document.createElement('a');
      a.href = '#' + h.id;
      a.innerHTML = both(h.dataset.toc || h.textContent, h.dataset.tocZh || h.dataset.toc || h.textContent);
      li.append(a); list.append(li);
    });
    const links = [...list.querySelectorAll('a')];
    let ticking = false;
    function update() {
      ticking = false;
      let cur = 0;
      heads.forEach((h, n) => { if (h.getBoundingClientRect().top < 140) cur = n; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = heads.length - 1;
      links.forEach((l, n) => l.classList.toggle('active', n === cur));
    }
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  })();

  /* ---------- Reading time: ≈ 230 English words or 400 Chinese characters a minute, plus a little per figure ---------- */
  (() => {
    const out = document.getElementById('read-time'), body = document.querySelector('.ar-main');
    if (!out || !body) return;
    const update = () => {
      const text = body.innerText || body.textContent;
      const cjk = (text.match(/[㐀-鿿]/g) || []).length;
      const words = text.replace(/[㐀-鿿]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
      const figs = body.querySelectorAll('figure').length;
      const min = Math.max(1, Math.round(cjk / 400 + words / 230 + figs / 6));
      out.textContent = T(`${min} min`, `约 ${min} 分钟`);
    };
    update();
    document.addEventListener('langchange', update);
  })();

  /* ======================================================================
     Lightbox (panorama and given views)
     ====================================================================== */
  (() => {
    const lb = document.getElementById('lightbox');
    if (!lb) return;
    const big = lb.querySelector('img'), cap = lb.querySelector('.lb-cap');
    let list = [], idx = 0, last = null;
    function show(n) {
      idx = (n + list.length) % list.length;
      const im = list[idx];
      big.src = im.currentSrc || im.src; big.alt = im.alt;
      cap.textContent = (lang() === 'zh' && im.dataset.captionZh) || im.dataset.caption || '';
    }
    function open(im) {
      list = [...document.querySelectorAll('img[data-zoom]')];
      last = document.activeElement;
      show(list.indexOf(im));
      lb.hidden = false; document.body.style.overflow = 'hidden';
      lb.querySelector('.lb-close').focus();
    }
    function close() { lb.hidden = true; document.body.style.overflow = ''; if (last) last.focus(); }
    document.addEventListener('click', e => {
      const im = e.target.closest('img[data-zoom]');
      if (im && !lb.contains(im)) open(im);
    });
    lb.querySelector('.lb-close').addEventListener('click', close);
    lb.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
    lb.addEventListener('click', e => { if (e.target === lb) close(); });
    document.addEventListener('keydown', e => {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  })();

  /* ---------- Site nav (mobile) ---------- */
  (() => {
    const t = document.querySelector('.nav-toggle'), bar = document.querySelector('.topbar');
    if (!t || !bar) return;
    t.addEventListener('click', () => t.setAttribute('aria-expanded', String(bar.classList.toggle('open'))));
    bar.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => { bar.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }));
  })();

  /* ---------- Copy BibTeX ---------- */
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const pre = document.getElementById(b.dataset.copy);
    try { await navigator.clipboard.writeText(pre.textContent); b.textContent = T('Copied', '已复制'); }
    catch { const r = document.createRange(); r.selectNodeContents(pre); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = T('Selected', '已选中'); }
    setTimeout(() => (b.textContent = T('Copy', '复制')), 1600);
  }));

  /* ---------- Gentle reveal on scroll ---------- */
  if (!REDUCE && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -6% 0px' });
    document.querySelectorAll('.ar-main > figure, .ar-main > .callout:not(.tldr), .ar-main > .ops, .ar-main > .table-wrap, .ar-main > .eq').forEach(t => {
      t.classList.add('rv'); io.observe(t);
    });
  }

  /* ---------- Draw, and redraw when the language or width changes ---------- */
  drawCharts();
  document.addEventListener('langchange', () => {
    drawCharts();
    if (orders) { orders.build(); orders.relabel(); }
    if (reads) { reads.build(); reads.relabel(); }
    syncs.forEach(s => s.label());
    document.querySelectorAll('[data-copy]').forEach(b => (b.textContent = T('Copy', '复制')));
  });
  setLang(lang(), false);
  /* redraw only when the column width changes (not on mobile toolbar resizes) */
  let rz, lastW = -1;
  const column = document.querySelector('.ar-main');
  const relayout = () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      const w = column.clientWidth;
      if (w === lastW) return;
      lastW = w;
      document.querySelectorAll('[data-chart]').forEach(h => { if (h.clientWidth && h.clientWidth !== h._w) { h._w = h.clientWidth; charts[h.dataset.chart](h); } });
      if (orders) orders.build();
      if (reads) reads.build();
    }, 120);
  };
  if ('ResizeObserver' in window) new ResizeObserver(relayout).observe(column);
  else addEventListener('resize', relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawCharts);
})();

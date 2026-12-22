
// 一公分的海平 v0.5
// p5.js 1.x / 2.x

(() => {

  const S = 960;
  const TAU = Math.PI * 2;

  // =====================================
  // 可自訂參數
  // =====================================

  const C = {

    // 動畫
    duration: 18,
    speedRatio: 2,

    // 高度場
    grid: 440,

    // 島嶼
    islands: 20,
    size: 4.5,
    spread: 0.6,
    spacing: 11,
    largeIslands: 2,
    largeScale: 1.82,

    roughness: 1,
    heightVariation: 0.6,
    channels: 0,
    coastline: 0,
    coastDetail: 1,

    // 海平面
    landPercent: 18,
    remainPercent: 1.2,
    softness: 0.019,
    coastSampling: 1,
    terrainPrint: 'flat',
    printStrength: .7,
    outerFade: 0,
    whitening: 0,
    whiteningStart: .6,
    white: '#faf8f3',

    // 歷史痕跡
    traces: 48,
    opacity: 0.28,
    lineWidth: 0.65,

    majorEvery: 6,
    thinOuterContour: false,
    majorStrength: 2,
    contourStyle: 'solid',
    traceSpacing: 'height',
    paperGrain: 0,
    mapGrid: false,

    // 配色
    sea: '#233a48',
    land: '#c0cfad',
    landAccent: '#8f9e79',
    landVariation: .38,
    trace: '#9dbab5',
    major: '#e9dfc7'
  };

  const themes = [

    [
      '#233a48',
      '#c0cfad',
      '#9dbab5',
      '#e9dfc7'
    ],

    [
      '#eee5d4',
      '#a84535',
      '#ae7768',
      '#6e3c37'
    ],

    [
      '#202b43',
      '#b6b6df',
      '#858ab4',
      '#e8dfcc'
    ]
  ];

  let ctx, mask, mc;
  let history, hc, im, field, levels, traceLevels, paper;
  let islandTint, edgeWidth, shoreMask, shoreContext, shoreImage, exposed, paintedWaterline;
  let coastHeight, coastWidth, coastTint, drownedPrint;

  let elapsed, recorded, paused, currentSeed, landFraction;

  let showTrace = true;
  const clamp = (x, a, b) =>
    Math.max(a, Math.min(b, x));

  const mix = (a, b, t) =>
    a + (b - a) * t;

  function rng(s) {

    return () => {

      s = (
        Math.imul(s, 1664525) + 1013904223
      ) >>> 0;

      return s / 4294967296;
    };
  }

  function cv(w, h) {

    const c = document.createElement('canvas');

    c.width = w;
    c.height = h;

    return c;
  }

  // =====================================
  // 水位加速函數
  // =====================================

  function growth(u) {

    const k = Math.log(C.speedRatio);

    // 1 倍 = 完全等速
    if (Math.abs(k) < 1e-8) return u;

    return Math.expm1(k * u) / Math.expm1(k);
  }

  // =====================================
  // 隨機生成群島
  // =====================================

  function reset(seed) {
    currentSeed = seed;
    const r = rng(seed);
    const G = C.grid;

    const peaks = [];

    initialMask = lost = undefined;
    field = new Float32Array(G * G);
    islandTint = new Uint8Array(G * G);
    const tint = rng(seed ^ 0x9e2a13cf);

    // ---------------------------------
    // 隨機島嶼核心
    // ---------------------------------

    for (let i = 0; i < C.islands; i++) {

      let x, y;
      let tries = 0;

      do {

        x = .09 + r() * .82;
        y = .09 + r() * .82;

        tries++;

      } while (

        tries < 100 &&

        peaks.some(
          p =>
            Math.hypot(x - p.x, y - p.y) <
            C.spacing / 100
        )
      );

      const scale = i < C.largeIslands ? C.largeScale : 1;
      const radius = scale * C.size / 100 * (
        1 + C.spread * (r() * 2 - 1)
      );

      const angle = r() * TAU;

      peaks.push({

        x,
        y,
        split: i < C.largeIslands ? C.channels : 0,

        rx: radius * (.7 + r() * .8),

        ry: radius * (.65 + r() * .95),

        cs: Math.cos(angle),
        sn: Math.sin(angle),
        tint: Math.round(35 + 220 * tint()),

        amp: Math.exp(
          (r() * 2 - 1) * C.heightVariation
        )
      });
    }

    // ---------------------------------
    // 隨機輪廓
    // ---------------------------------

    const ph = Array.from(
      { length: 8 },
      () => r() * TAU
    );

    const freq = Array.from(
      { length: 4 },
      () => 16 + r() * 16
    );

    // ---------------------------------
    // 建立二維高度場
    // ---------------------------------

    for (let y = 0; y < G; y++) {

      for (let x = 0; x < G; x++) {

        const u = x / (G - 1);
        const v = y / (G - 1);

        const q = C.roughness;

        let wu = u + q * (

          .015 * Math.sin(
            u * freq[0] + v * 18 + ph[0]
          )

          + .008 * Math.sin(
            v * 65 + ph[1]
          )
        );

        let wv = v + q * (

          .016 * Math.sin(
            v * freq[1] - u * 21 + ph[2]
          )

          + .007 * Math.cos(
            u * 73 + ph[3]
          )
        );

        // Warp the terrain so the coastline and its recorded traces stay registered.
        if (C.coastline) {
          wu += C.coastline * (.0055 * Math.sin(121 * v + 48 * u + ph[0]) +
            C.coastDetail * (.0022 * Math.sin(194 * u - 189 * v + ph[6]) + .0009 * Math.sin(386 * v + ph[2])));
          wv += C.coastline * (.005 * Math.cos(128 * u - 43 * v + ph[4]) +
            C.coastDetail * (.002 * Math.cos(231 * v + 134 * u + ph[7]) + .001 * Math.sin(402 * u + ph[1])));
        }
        let h = 0;
        let strongest = 0;
        let localTint = 0;
        let mixedTint = 0;

        for (const p of peaks) {

          const dx = wu - p.x;
          const dy = wv - p.y;

          const a =
            (dx * p.cs + dy * p.sn) / p.rx;

          const b =
            (-dx * p.sn + dy * p.cs) / p.ry;

          let peakHeight = p.amp * Math.exp(-a * a - b * b);
          if (p.split && Math.abs(a) < 4 && Math.abs(b) < 4) {
            // The lower saddle between two summits disappears first.
            const ridge = 1.26 * Math.exp(-1.8 * (a + .7) ** 2 - 1.15 * (b + .14) ** 2) +
              1.12 * Math.exp(-2.3 * (a - .8) ** 2 - 1.75 * (b - .16) ** 2) +
              .56 * Math.exp(-5 * (a + .13) ** 2 - 4 * (b - .77) ** 2);
            peakHeight = mix(peakHeight, p.amp * ridge, p.split);
          }
          h += peakHeight;
          if (C.channels) mixedTint += p.tint * peakHeight;
          if (peakHeight > strongest) {
            strongest = peakHeight;
            localTint = p.tint;
          }
        }

        if (C.channels && h > 0) localTint = Math.round(mixedTint / h);
        // 加入細部地形變化
        h += q * (

          .055 * Math.sin(
            u * freq[2] + v * 25 + ph[4]
          )

          + .035 * Math.cos(
            u * 47 - v * freq[3] + ph[5]
          )

          + .015 * C.coastDetail * Math.sin(
            u * 102 + v * 92 + ph[6]
          )
        );

        // 避免島嶼直接超出畫面
        const edge = clamp(
          Math.min(u, 1 - u, v, 1 - v) / .06,
          0,
          1
        );

        field[y * G + x] =
          h * edge * edge * (3 - 2 * edge);
        islandTint[y * G + x] = localTint;
      }
    }

    // ---------------------------------
    // 依目標陸地面積決定水位
    // ---------------------------------

    edgeWidth = new Float32Array(field.length);
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        const px = y * G + x;
        const dx = field[y * G + Math.min(G - 1, x + 1)] - field[y * G + Math.max(0, x - 1)];
        const dy = field[Math.min(G - 1, y + 1) * G + x] - field[Math.max(0, y - 1) * G + x];
        edgeWidth[px] = Math.max(C.softness, .65 * Math.hypot(dx, dy));
      }
    }
    buildCoastMasks();

    const sorted = field.slice().sort();

    const quantile = p =>
      sorted[
        Math.min(
          sorted.length - 1,
          Math.floor(sorted.length * p)
        )
      ];

    levels = [

      quantile(
        1 - C.landPercent / 100
      ),

      quantile(
        1 -
        C.landPercent *
        C.remainPercent / 10000
      )
    ];

    const start = 1 - C.landPercent / 100;
    const end = 1 - C.landPercent * C.remainPercent / 10000;
    traceLevels = Array.from({ length: C.traces + 1 }, (_, i) => {
      const p = i / C.traces;
      return C.traceSpacing === 'area' ? quantile(mix(start, end, p)) : mix(...levels, p);
    });
    hc.clearRect(0, 0, S, S);

    recorded = -1;
    elapsed = 0;
    paused = false;

    setColor();
    paintPaper(seed);
  }

  function paintPaper(seed) {
    paper = null;
    if (!C.paperGrain && !C.mapGrid) return;
    paper = cv(S, S);
    const g = paper.getContext('2d');
    const rand = rng(seed ^ 0x5d128c31);
    g.globalAlpha = C.paperGrain * .27;
    for (let i = 0; i < 10000; i++) {
      g.fillStyle = i % 2 ? '#ffffff' : '#121019';
      g.fillRect(rand() * S, rand() * S, .5 + rand() * 1.8, .55 + rand() * .75);
    }
    if (!C.mapGrid) return;
    g.globalAlpha = .13;
    g.strokeStyle = C.trace;
    g.lineWidth = .7;
    g.beginPath();
    for (let x = 48; x < S; x += 72) {
      g.moveTo(x, 24);
      g.lineTo(x, S - 24);
      g.moveTo(24, x);
      g.lineTo(S - 24, x);
    }
    g.stroke();
  }

  function interpolateCell(values, i, stride, x, y) {
    return mix(mix(values[i], values[i + 1], x), mix(values[i + stride], values[i + stride + 1], x), y);
  }

  function buildCoastMasks() {
    const grid = C.grid;
    const size = Math.min(S, Math.round(grid * C.coastSampling));
    mask = cv(size, size);
    mc = mask.getContext('2d');
    im = mc.createImageData(size, size);
    shoreMask = cv(size, size);
    shoreContext = shoreMask.getContext('2d');
    shoreImage = shoreContext.createImageData(size, size);

    coastHeight = field;
    coastWidth = edgeWidth;
    coastTint = islandTint;
    if (size === grid) return;

    // Resample the existing terrain only for ink coverage at display resolution.
    coastHeight = new Float32Array(size * size);
    coastWidth = new Float32Array(size * size);
    coastTint = new Uint8Array(size * size);
    const scale = (grid - 1) / size;
    for (let y = 0; y < size; y++) {
      const sy = (y + .5) * scale;
      const row = Math.floor(sy);
      for (let x = 0; x < size; x++) {
        const sx = (x + .5) * scale;
        const col = Math.floor(sx);
        const i = row * grid + col;
        const j = y * size + x;
        coastHeight[j] = interpolateCell(field, i, grid, sx - col, sy - row);
        coastWidth[j] = interpolateCell(edgeWidth, i, grid, sx - col, sy - row);
        coastTint[j] = Math.round(interpolateCell(islandTint, i, grid, sx - col, sy - row));
      }
    }
  }

  // =====================================
  // 設定陸地顏色
  // =====================================

  function setColor() {

    paintedWaterline = undefined;
    const col = parseInt(C.land.slice(1), 16);
    const accent = parseInt(C.landAccent.slice(1), 16);

    const p = im.data;

    for (let i = 0; i < p.length; i += 4) {

      const f = coastTint[i / 4] / 255 * C.landVariation;
      p[i] = mix(col >> 16, accent >> 16, f);
      p[i + 1] = mix((col >> 8) & 255, (accent >> 8) & 255, f);
      p[i + 2] = mix(col & 255, accent & 255, f);
    }
    buildTerrainPrint();
  }

  function traceWeight(progress) {
    return mix(1 - C.outerFade, 1, Math.sqrt(progress));
  }

  // The print is registered to the initial terrain. The moving shore mask uncovers it.
  function buildTerrainPrint() {
    drownedPrint = null;
    if (C.terrainPrint === 'flat' || !C.printStrength) return;
    const size = mask.width;
    drownedPrint = cv(size, size);
    const g = drownedPrint.getContext('2d');
    const layer = g.createImageData(size, size);
    const rgb = color => [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16));
    const fine = rgb(C.trace), strong = rgb(C.major);
    const range = Math.max(1e-6, levels[1] - levels[0]);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const h = coastHeight[i];
        const coverage = clamp(.5 + (h - levels[0]) / coastWidth[i], 0, 1);
        if (!coverage) continue;
        const t = clamp((h - levels[0]) / range, 0, 1);
        let tone, opacity;
        if (C.terrainPrint === 'relief') {
          const east = coastHeight[i + (x < size - 1 ? 1 : 0)];
          const south = coastHeight[i + (y < size - 1 ? size : 0)];
          const slope = Math.tanh(((east - h) * .8 + (south - h) * .6) * size / (range * 8));
          tone = (1 + slope) / 2;
          opacity = .1 + .44 * Math.abs(slope);
          for (let ch = 0; ch < 3; ch++) {
            im.data[i * 4 + ch] += slope * 58 * C.printStrength;
          }
        } else if (C.terrainPrint === 'terraces') {
          const band = Math.min(5, Math.floor(t * 6));
          tone = band / 5;
          opacity = .23 + .095 * band;
        } else {
          const px = x * S / size, py = y * S / size;
          const phase = (py + 2.8 * Math.sin(px / 37 + t * 4)) / 8;
          const distance = Math.abs(phase - Math.round(phase)) * 8;
          tone = t;
          opacity = clamp(1.65 - distance, 0, 1) * (.6 + .4 * t);
        }
        const index = i * 4;
        for (let ch = 0; ch < 3; ch++) layer.data[index + ch] = mix(fine[ch], strong[ch], tone);
        layer.data[index + 3] = 255 * coverage * C.printStrength * opacity * traceWeight(t);
      }
    }
    g.putImageData(layer, 0, 0);
  }

  // =====================================
  // 每幀連續更新陸地遮罩
  // =====================================

  let layer = 'normal', initialMask, lost, initialArea, currentArea;
  function originalCoast() {
    if (initialMask) return;
    initialMask = cv(mask.width, mask.height);
    lost = cv(mask.width, mask.height);
    const g = initialMask.getContext('2d');
    const image = g.createImageData(mask.width, mask.height);
    initialArea = 0;
    for (let i = 0; i < coastHeight.length; i++) {
      const dry = clamp(.5 + (coastHeight[i] - levels[0]) / coastWidth[i], 0, 1);
      initialArea += dry;
      const offset = i * 4;
      image.data[offset] = 248;
      image.data[offset + 1] = 218;
      image.data[offset + 2] = 167;
      image.data[offset + 3] = 255 * dry * dry * (3 - 2 * dry);
    }
    g.putImageData(image, 0, 0);
  }

  function paintMask(h) {

    if (h === paintedWaterline) return;
    paintedWaterline = h;
    const p = im.data;

    const shore = shoreImage.data;
    const guard = 1.15 + C.lineWidth * .65;
    let area = 0;
    for (let i = 0; i < coastHeight.length; i++) {
      const relative = (coastHeight[i] - h) / coastWidth[i];
      const dry = clamp(.5 + relative, 0, 1);
      p[i * 4 + 3] = 255 * dry * dry * (3 - 2 * dry);
      area += dry;
      const covered = clamp(guard + relative, 0, 1);
      shore[i * 4 + 3] = 255 * covered * covered * (3 - 2 * covered);
    }

    currentArea = area;
    landFraction = clamp(area * 100 / (coastHeight.length * C.landPercent), 0, 1);
    mc.putImageData(im, 0, 0);
    shoreContext.putImageData(shoreImage, 0, 0);
  }

  // =====================================
  // Marching Squares
  // 提取歷史海岸輪廓
  // =====================================

  function contour(h, k, target = hc) {
    const hc = target;

    const G = C.grid;
    const step = S / (G - 1);

    const major = k % C.majorEvery === 0 && !(k === 0 && C.thinOuterContour);
    const style = C.contourStyle;
    const inset = style === 'inset';

    hc.beginPath();

    hc.strokeStyle =
      major ? C.major : C.trace;

    hc.globalAlpha = clamp(

      C.opacity *
      (major ? C.majorStrength : inset ? mix(.6, 1, k / C.traces) : 1) *
      traceWeight(clamp((h - levels[0]) / (levels[1] - levels[0] || 1), 0, 1)),

      0,
      1
    );

    hc.lineWidth = C.lineWidth * (major ? (inset ? 1.25 : 1.6) : 1);
    hc.lineCap = inset ? 'round' : 'butt';
    const dot = Math.max(.6, C.lineWidth * .72);

    for (let y = 0; y < G - 1; y++) {

      for (let x = 0; x < G - 1; x++) {

        const i = y * G + x;

        const a = field[i];
        const b = field[i + 1];
        const c = field[i + G + 1];
        const d = field[i + G];

        const bits =

          (a > h ? 1 : 0) |
          (b > h ? 2 : 0) |
          (c > h ? 4 : 0) |
          (d > h ? 8 : 0);

        if (!bits || bits === 15) continue;

        const e = [];

        if ((a > h) !== (b > h)) {

          e.push([
            (x + (h - a) / (b - a)) * step,
            y * step
          ]);
        }

        if ((b > h) !== (c > h)) {

          e.push([
            (x + 1) * step,
            (y + (h - b) / (c - b)) * step
          ]);
        }

        if ((d > h) !== (c > h)) {

          e.push([
            (x + (h - d) / (c - d)) * step,
            (y + 1) * step
          ]);
        }

        if ((a > h) !== (d > h)) {

          e.push([
            x * step,
            (y + (h - a) / (d - a)) * step
          ]);
        }

        const seg = (j, l) => {

          const [x0, y0] = e[j];
          const [x1, y1] = e[l];
          const mx = (x0 + x1) / 2;
          const my = (y0 + y1) / 2;
          if (style === 'stipple' && !major) {
            if ((x * 13 + y * 7 + k * 3) % 7 >= 2) return;
            hc.moveTo(mx + dot, my);
            hc.arc(mx, my, dot, 0, TAU);
          } else if (style !== 'engraved' || major || Math.floor((mx + my * .78 + k * 4) / 8) % 5 < 3) {
            let dx = 0;
            let dy = 0;
            if (inset) {
              const gx = (b - a) + (c - d);
              const gy = (d - a) + (c - b);
              const length = Math.hypot(gx, gy) || 1;
              const offset = hc.lineWidth / 2 + .13;
              dx = gx / length * offset;
              dy = gy / length * offset;
            }
            hc.moveTo(x0 + dx, y0 + dy);
            hc.lineTo(x1 + dx, y1 + dy);
          }
        };

        if (e.length === 2) {

          seg(0, 1);

        } else if (e.length === 4) {

          if (
            ((a + b + c + d) / 4 > h) ===
            (a > h)
          ) {

            seg(0, 1);
            seg(2, 3);

          } else {

            seg(0, 3);
            seg(1, 2);
          }
        }
      }
    }

    if (style === 'ribbon') {
      hc.save();
      hc.globalAlpha *= .35;
      hc.lineWidth *= major ? 3.8 : 2.5;
      hc.stroke();
      hc.restore();
    }
    if (style === 'stipple' && !major) {
      hc.fillStyle = C.trace;
      hc.fill();
    } else {
      hc.stroke();
    }
    hc.globalAlpha = 1;
  }

  // =====================================
  // 渲染畫面
  // =====================================

  function render() {

    const u = clamp(
      elapsed / C.duration,
      0,
      1
    );

    // 非線性的水位進度
    const f = growth(u);

    // 連續水位，不受歷史輪廓數量限制
    const h = mix(...levels, f);

    // Prepare the next contour behind the cover. Only submerged pixels can reveal its stroke.
    const target = traceLevels.findLastIndex(level => level <= h + 1e-9);
    const prepared = Math.min(C.traces, target + 1);

    // 向前拖曳時，重新建立歷史痕跡
    if (prepared < recorded) {

      hc.clearRect(0, 0, S, S);

      recorded = -1;
    }

    // 新增歷史輪廓
    while (recorded < prepared) {

      recorded++;

      contour(traceLevels[recorded], recorded);
    }

    // 每一幀平滑更新海岸
    paintMask(h);
    if (showTrace) {
      exposed.clearRect(0, 0, S, S);
      if (drownedPrint) exposed.drawImage(drownedPrint, 0, 0, S, S);
      exposed.drawImage(history, 0, 0);
      maskTraces(exposed);
    }
    if (layer === 'lost' || layer === 'memory') {
      originalCoast();
      const g = lost.getContext('2d');
      g.clearRect(0, 0, lost.width, lost.height);
      g.drawImage(initialMask, 0, 0);
      g.globalCompositeOperation = 'destination-out';
      g.drawImage(mask, 0, 0);
      g.globalCompositeOperation = 'source-over';
      if (layer === 'lost') {
        ctx.fillStyle = C.sea;
        ctx.fillRect(0, 0, S, S);
      } else paintScene(ctx, exposed.canvas, u);
      ctx.globalAlpha = layer === 'lost' ? 1 : .32;
      ctx.drawImage(lost, 0, 0, S, S);
      ctx.globalAlpha = 1;
    } else if (layer === 'history') {
      ctx.fillStyle = C.sea;
      ctx.fillRect(0, 0, S, S);
      ctx.drawImage(exposed.canvas, 0, 0);
    } else paintScene(ctx, showTrace && layer !== 'land' ? exposed.canvas : null, u);
    P5Hub.report('水位 ' + Math.round(f * 100) + '% ｜ ' + elapsed.toFixed(1) + ' 秒', u);
  }

  function maskTraces(target) {
    target.globalCompositeOperation = 'destination-out';
    target.drawImage(shoreMask, 0, 0, S, S);
    target.globalCompositeOperation = 'source-over';
  }

  function paintScene(ctx, traces, u) {
    // 海洋
    ctx.fillStyle = C.sea;
    ctx.fillRect(0, 0, S, S);

    const fade = clamp((u - C.whiteningStart) / (1 - C.whiteningStart), 0, 1);
    const white = C.whitening * fade * fade * (3 - 2 * fade);
    if (white > 0) {
      ctx.fillStyle = C.white;
      ctx.globalAlpha = white;
      ctx.fillRect(0, 0, S, S);
      ctx.globalAlpha = 1;
    }

    // 歷史痕跡
    if (traces) ctx.drawImage(traces, 0, 0, S, S);

    // 目前仍存在的陸地
    ctx.imageSmoothingEnabled = true;

    ctx.drawImage(mask, 0, 0, S, S);
    if (white > 0) {
      // Keep a faint record of the drowned shore after the water turns white.
      ctx.fillStyle = C.white;
      ctx.globalAlpha = white * .32;
      ctx.fillRect(0, 0, S, S);
      ctx.globalAlpha = 1;
    }
    if (paper) ctx.drawImage(paper, 0, 0);
  }

  function drawSnapshot(target, scale) {
    const u = clamp(elapsed / C.duration, 0, 1);
    if (!showTrace) {
      paintScene(target, null, u);
      return;
    }
    const size = Math.round(S * scale);
    const traces = cv(size, size);
    try {
      const ink = traces.getContext('2d');
      ink.scale(scale, scale);
      if (drownedPrint) ink.drawImage(drownedPrint, 0, 0, S, S);
      for (let line = 0; line <= recorded; line++) contour(traceLevels[line], line, ink);
      maskTraces(ink);
      paintScene(target, traces, u);
    } finally {
      traces.width = 0;
    }
  }

  const groups = {
    '時間與水位': [
      ['duration', '動畫時間（秒）', 3, 120, 1],
      ['speedRatio', '末期／初期水位速度比', 1, 15, .1],
      ['landPercent', '初始陸地（%）', 3, 60, 1],
      ['remainPercent', '末期剩餘原陸地（%）', .1, 60, .1],
      ['softness', '海岸柔化', .003, .06, .001],
      ['coastSampling', '海岸渲染取樣倍率', 1, 1.8, .1]
    ],
    '群島': [
      ['islands', '島嶼核心數', 3, 55, 1],
      ['largeIslands', '特大島核心數', 0, 4, 1],
      ['largeScale', '特大島倍率', 1, 2.8, .05],
      ['channels', '大島雙峰與陸橋', 0, 1, .05],
      ['coastline', '細灣與岬角', 0, 1, .05],
      ['coastDetail', '海岸微小細節比例', 0, 1, .05],
      ['size', '基準半徑（%）', 1, 10, .1],
      ['spread', '大小差異', 0, .9, .05],
      ['spacing', '嘗試最小間距（%）', 0, 22, 1],
      ['roughness', '輪廓不規則度', 0, 3, .05],
      ['heightVariation', '島嶼高度差異', 0, 2, .05],
      ['grid', '取樣解析度', 180, 600, 20]
    ],
    '歷史痕跡': [
      ['terrainPrint', '地形印法', [['flat', '原作平塗'], ['relief', '側光浮雕'], ['terraces', '潮位分層'], ['waterlines', '水平水紋']]],
      ['printStrength', '地形印色強度', 0, 1, .05],
      ['outerFade', '外圍痕跡淡化', 0, 1, .05],
      ['contourStyle', '等高線筆觸', [['solid', '連續線'], ['stipple', '點刻'], ['ribbon', '雙層暈邊'], ['engraved', '斷續刻線'], ['inset', '岸內細線']]],
      ['traceSpacing', '等高線間距依據', [['height', '水位'], ['area', '陸地面積']]],
      ['traces', '歷史輪廓間隔數', 5, 140, 1],
      ['opacity', '痕跡透明度', .02, 1, .02],
      ['lineWidth', '痕跡線寬（px）', .2, 3, .1],
      ['majorEvery', '主輪廓間隔', 1, 30, 1],
      ['thinOuterContour', '最外圈用細線'],
      ['majorStrength', '主輪廓強度', 1, 4, .1]
    ],
    '配色': [
      ['sea', '海洋'],
      ['white', '末期白色'],
      ['whitening', '末期變白強度', 0, 1, .05],
      ['whiteningStart', '開始變白的進度', 0, .95, .05],
      ['land', '陸地'],
      ['landAccent', '島群副色'],
      ['landVariation', '島群色差', 0, 1, .05],
      ['trace', '歷史痕跡'],
      ['major', '主輪廓'],
      ['paperGrain', '紙面顆粒', 0, 1, .05],
      ['mapGrid', '地圖網格']
    ]
  };

  function changeTheme() {
    const keys = ['sea', 'land', 'trace', 'major'];
    const current = themes.findIndex(colors => keys.every((id, i) => C[id] === colors[i]));
    const next = themes[(current + 1) % themes.length];
    keys.forEach((id, i) => { C[id] = next[i]; });
    setColor();
    paintPaper(currentSeed);
    hc.clearRect(0, 0, S, S);
    recorded = -1;
    P5Hub.settingsChanged(keys);
  }

  function seek(progress) {
    elapsed = progress * C.duration;
    P5Hub.pause(true);
  }

  function step(seconds) {
    seek(clamp((elapsed + seconds) / C.duration, 0, 1));
  }

  // =====================================
  // p5.js
  // =====================================

  window.setup = () => {

    const canvas = createCanvas(S, S).elt;

    pixelDensity(1);
    frameRate(60);

    ctx = drawingContext;

    history = cv(S, S);

    hc = history.getContext('2d');
    exposed = cv(S, S).getContext('2d');

    P5Hub.mount({
      customView: () => layer !== 'normal',
      explore(action, value) {
        if (action === 'layer') layer = value;
        if (action === 'close') layer = 'normal';
        if (action === 'read') {
          originalCoast();
          return { remaining: currentArea / initialArea, progress: elapsed / C.duration,
            traces: traceLevels.filter(level => level <= paintedWaterline).length };
        }
      },
      canvas, settings: C, groups, reset, seek, loop: true, score: true, drawSnapshot,
      compareSeek: seconds => { elapsed = Math.min(C.duration, seconds); },
      integers: ['grid', 'islands', 'largeIslands', 'traces', 'majorEvery'],
      setPaused: value => { paused = value; },
      actions: [
        { id: 'trace', label: '切換痕跡', run: () => { showTrace = !showTrace; } },
        { id: 'palette', label: '切換配色', run: changeTheme },
        { id: 'finish', label: '完成', run: () => seek(1) },
        { id: 'step-back', hidden: true, run: () => step(-.5) },
        { id: 'step-forward', hidden: true, run: () => step(.5) }
      ]
    });
  };

  window.draw = () => {
    const seconds = Math.min(P5Hub.frameMillis(), 100) / 1000;

    if (!paused) {

      elapsed = Math.min(

        C.duration,

        elapsed + seconds
      );
    }

    render();
    const event = [.8, .56, .34, .17, .065, .025].filter(fraction => landFraction < fraction).length;
    P5Hub.score(elapsed, elapsed / C.duration, elapsed >= C.duration ? 'hold' : '', undefined,
      { event, landFraction });
    P5Hub.cycle(elapsed >= C.duration, seconds, C.sea);
  };

})();

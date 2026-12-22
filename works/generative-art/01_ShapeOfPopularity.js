
// 流行的形狀 v0.6
// p5.js 1.x / 2.x

(() => {
  const S = 960;
  const TAU = Math.PI * 2;
  const BACKGROUND = '#182126';

  // =====================================
  // 可自訂參數
  // =====================================

  const C = {
    duration: 24,
    startRate: 2.5,
    endRate: 12,
    grid: 5,

    novelty: 0.95,
    pressure: 2.6,
    loss: 0.87,
    minRes: 36,
    printVariation: .35,
    convergeBy: 'image',
    paletteMode: 'varied',
    baseColor: '#ba816b',
    targetColor: '#337d87',
    colorCurve: 1.35,
    lateNovelty: .64,
    toneCollapse: 0,
    detailCollapse: 0,
    detailDelay: 0,
    paperFinish: 0,
    inkBands: 0,
    motifStyle: 'classic',
    localSpread: 0,
    lastPrint: false,
    firstAccent: '#cc482c',
    survivorWindow: .23,
    finalDelay: .57,
    finalSoundLead: 0,

    overlap: 0.13,
    jitter: 0.18,
    scatter: .88,
    sizeVariation: .42,
    rotation: 12,
    motion: 0.32,
    lateDisorder: 0
  };

  let rnd, ctx, paper, pc;
  let slots, deck, pending, locked, finalGrid;
  let time, next, paused;
  let serial, finalPrints;
  let placements, survivor, impressions, lastImpression;

  function rng(s) {
    return () => {
      s = (
        Math.imul(s, 1664525) + 1013904223
      ) >>> 0;
      return s / 4294967296;
    };
  }

  const clamp = (x, a, b) =>
    Math.max(a, Math.min(b, x));

  const mix = (a, b, t) =>
    a + (b - a) * t;

  function cv(w) {
    const c = document.createElement('canvas');
    c.width = c.height = w;
    return c;
  }

  function path(g, n, fn) {
    g.beginPath();

    for (let j = 0; j <= n; j++) {
      const p = fn(j / n);

      if (j) g.lineTo(...p);
      else g.moveTo(...p);
    }

    g.stroke();
  }

  // =====================================
  // 生成不同的原創作品
  // =====================================

  const between = (min, max) => mix(min, max, rnd());
  const integer = (min, max) => Math.floor(between(min, max + 1));
  let baseHue, targetInk, inkLight;

  const lightness = (r, g, b) => (r * .2126 + g * .7152 + b * .0722) / 255;

  function hexChannels(hex) {
    const value = parseInt(hex.slice(1), 16);
    return [16, 8, 0].map(shift => (value >> shift) & 255);
  }

  function getHue([red, green, blue]) {
    const high = Math.max(red, green, blue);
    const low = Math.min(red, green, blue);
    const span = high - low;
    if (!span) return 0;
    const offset = high === red ? (green - blue) / span :
      high === green ? 2 + (blue - red) / span : 4 + (red - green) / span;
    return (offset + 6) % 6 * 60;
  }

  function original() {
    if (engravedStyle()) return engravedPrint();
    const c = cv(240);
    const g = c.getContext('2d');
    const family = serial++;
    const sampleHue = between(0, 360);
    const accentOffset = (rnd() < .5 ? -1 : 1) * between(28, 185);
    const restricted = C.paletteMode === 'restricted';
    const hue = restricted ? baseHue + (sampleHue - 180) / 9 : sampleHue;
    const accent = hue + accentOffset * (restricted ? .16 : 1);
    const dark = rnd() < .55;
    const paperLight = dark ? between(10, 25) : between(73, 88);
    const curated = C.motifStyle === 'curated';
    const matte = C.paperFinish;
    const bg = 'hsl(' + hue + ' ' + mix(30, 19, matte) + '% ' + paperLight + '%)';

    const angle = between(0, TAU);
    const dx = 135 * Math.cos(angle);
    const dy = 135 * Math.sin(angle);
    const wash = g.createLinearGradient(120 - dx, 120 - dy, 120 + dx, 120 + dy);
    wash.addColorStop(0, bg);
    wash.addColorStop(1, 'hsl(' + accent + ' ' + mix(34, 22, matte) + '% ' + (paperLight + (dark ? 9 : -12)) + '%)');
    g.fillStyle = wash;
    g.fillRect(0, 0, 240, 240);

    // 版畫底紋的密度與方向獨立於上層構圖。
    g.fillStyle = dark ? '#fff' : '#182126';
    g.globalAlpha = between(.06, .2) * mix(1, .47, matte) * (curated ? .6 : 1);
    const grain = integer(90, 480);
    const grainWidth = between(.55, 3.5);
    for (let i = 0; i < grain; i++) {
      g.fillRect(between(0, 240), between(0, 240), between(.4, grainWidth), between(.35, 1.6));
    }

    // 每幅獨立決定主圖、疊印位置、大小、方向與筆觸。
    const layers = integer(1, 4);
    const primary = integer(0, 3);
    const axis = between(0, TAU);
    for (let i = 0; i < layers; i++) {
      const motif = (primary + (i === 0 ? 0 : integer(1, 3))) % 4;
      const distance = i === 0 ? between(0, curated ? 23 : 38) : between(28, 104);
      const direction = axis + between(-1.3, 1.3) + i * TAU / layers;
      const scale = i === 0 ? between(curated ? .9 : .71, 1.38) : between(.35, .86);
      const ink = (i % 2 === 0 ? accent : hue) + between(-22, 22);

      g.save();
      g.translate(120 + distance * Math.cos(direction), 120 + distance * Math.sin(direction));
      g.rotate(between(0, TAU));
      g.scale(scale, scale * between(.56, 1.35));
      g.globalAlpha = i === 0 ? between(.72, .96) : between(.28, .69) * mix(1, .64, matte) * (curated ? .57 : 1);
      drawMotif(g, motif, ink, dark, i === 0 ? (curated ? .85 : matte) : 0);
      g.restore();
    }

    if (rnd() < .55) {
      g.globalAlpha = between(.2, .55);
      g.strokeStyle = dark ? '#f3ecdc' : '#29262c';
      g.lineWidth = between(.6, 1.6);
      const inset = between(6, 17);
      g.strokeRect(inset, inset, 240 - inset * 2, 240 - inset * 2);
    }
    if (matte > 0) {
      g.globalAlpha = .76 * matte;
      g.strokeStyle = bg;
      g.lineWidth = 8;
      g.strokeRect(2, 2, 236, 236);
      g.globalAlpha = .33 * matte;
      g.strokeStyle = dark ? '#e4d7c0' : '#fff8e9';
      g.lineWidth = 2;
      g.strokeRect(1, 1, 238, 238);
    }
    return { c, family, bg };
  }

  function engravedStyle() {
    return C.motifStyle === 'intaglio' || C.motifStyle === 'folio';
  }

  // One plate, two inks and a cut-out sun. All copies sample the printed pixels.
  function engravedPrint() {
    const plates = [
      ['#173939', '#b5ddcb', '#f29b67'], ['#ece1be', '#1a4854', C.firstAccent],
      ['#29243d', '#ebbc8c', '#df7464'], ['#b7432d', '#ffe5af', '#2d2434'],
      ['#e6bf76', '#50263a', '#f9e9c3'], ['#d8dfce', '#27374c', '#b34230'],
      ['#273958', '#dec7e7', '#f4b84e'], ['#efe0c9', '#803142', '#194854']
    ];
    const selected = integer(0, plates.length - 1);
    const first = C.lastPrint && serial === 0;
    const plateIndex = C.lastPrint && selected === 1 ? 6 : selected;
    let [bg, ink, accent] = plates[first ? 1 : plateIndex];
    if (C.paletteMode === 'restricted') {
      const dark = lightness(...hexChannels(bg)) < .48;
      const hue = baseHue + (selected - 3.5) * 4;
      bg = 'hsl(' + hue + ' 27% ' + (dark ? 19 : 87) + '%)';
      ink = 'hsl(' + (hue - 14) + ' 42% ' + (dark ? 84 : 17) + '%)';
      accent = first ? C.firstAccent : 'hsl(' + (hue + 22) + ' 62% 51%)';
    }
    const c = cv(480);
    const g = c.getContext('2d');
    g.scale(2, 2);
    g.fillStyle = bg;
    g.fillRect(0, 0, 240, 240);
    if (C.paperFinish) {
      const grain = rng(Math.imul(serial + 1, 7391189));
      g.globalAlpha = C.paperFinish * .19;
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = i % 2 ? '#fff1c8' : '#281d26';
        g.fillRect(grain() * 240, grain() * 240, grain() * 1.9, .65);
      }
      g.globalAlpha = 1;
    }
    g.strokeStyle = ink;
    g.lineWidth = .8;
    g.strokeRect(10, 10, 220, 220);
    g.beginPath();
    g.rect(15, 15, 210, 210);
    g.clip();
    const offsetX = between(-19, 19), offsetY = between(-20, 20);
    g.translate(first ? 120 : 120 + offsetX, first ? 120 : 120 + offsetY);
    g.rotate(between(-1, 1));
    const varied = C.motifStyle === 'folio' && !first;
    if (varied) {
      drawFolio(g, ink, accent, bg);
      return { c, bg, family: serial++ };
    }
    const motif = integer(0, 3);
    const phase = between(0, TAU);
    const lobes = integer(3, 7);
    const twist = between(-1.1, 1.1);
    const sunX = between(-62, 62), sunY = between(-68, -22);
    g.fillStyle = accent;
    g.beginPath();
    const radius = between(23, 52);
    g.arc(first ? 0 : sunX, first ? 0 : sunY, first ? 43 : radius, 0, TAU);
    g.fill();
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      g.lineWidth = i % 6 === 0 ? 2.25 : 1.08;
      if (motif === 0) {
        path(g, 112, u => {
          const x = (u - .5) * 340;
          return [x, 165 * t - 54 + 32 * Math.sin(.023 * x + phase + twist * t) +
            12 * Math.cos(.048 * x - 4 * t) + 26 * Math.sin(3 * t + x * .01)];
        });
      } else {
        path(g, 155, u => {
          const a = u * TAU;
          if (motif === 1) {
            const radius = (9 + 90 * t) * (1 + .19 * Math.sin(lobes * a + phase + twist * t * 4));
            return [radius * Math.cos(a), radius * Math.sin(a)];
          }
          const tilt = twist * t * 2 + (motif === 2 ? .7 : 0);
          const x = (motif === 2 ? 109 : 86) * Math.cos(a);
          const y = (16 + 55 * t) * Math.sin(a) + (motif === 2 ? 0 : 20 * Math.sin(3 * a + phase));
          return [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt) + 46 * (t - .5)];
        });
      }
    }
    return { c, bg, family: serial++ };
  }

  // Broadly different compositions share the same paper and two-ink process.
  function drawFolio(g, ink, accent, bg) {
    const motif = integer(0, 9);
    const phase = between(0, TAU);
    const twist = between(-1.4, 1.4);
    const density = integer(14, 37);
    const offset = between(-25, 25);
    g.strokeStyle = ink;
    g.fillStyle = accent;
    g.lineJoin = 'round';
    if (motif === 0 || motif === 1) {
      // Open waves and concentric botanical contours.
      if (motif === 0) g.fillRect(-110, -65, 220, between(21, 57));
      else {
        g.beginPath();
        g.ellipse(offset, -35, 34, 54, twist, 0, TAU);
        g.fill();
      }
      const lobes = integer(3, 8);
      for (let i = 0; i < density; i++) {
        const t = i / (density - 1);
        g.lineWidth = i % 5 ? .95 : 2.1;
        path(g, 112, u => {
          const a = TAU * u;
          if (motif === 0) {
            const x = (u - .5) * 340;
            return [x, 186 * t - 91 + 29 * Math.sin(x * .026 + phase + t * twist)];
          }
          const r = (5 + 101 * t) * (1 + .23 * Math.sin(lobes * a + phase + t * twist));
          return [offset + r * Math.cos(a), r * Math.sin(a)];
        });
      }
    } else if (motif === 2) {
      // Broad geometric planes with linework confined to each plane.
      for (let i = 0; i < 4; i++) {
        g.save();
        g.translate(-79 + i * 53, between(-43, 43));
        g.rotate(between(-.65, .65));
        g.fillStyle = i % 2 ? accent : ink;
        g.fillRect(-31, -76, 62, 152);
        g.beginPath();
        g.rect(-31, -76, 62, 152);
        g.clip();
        g.strokeStyle = i % 2 ? bg : accent;
        g.lineWidth = 1.3;
        for (let y = -120; y < 120; y += 8) path(g, 2, t => [-80 + t * 160, y + t * 38]);
        g.restore();
      }
    } else if (motif === 3) {
      // A branching fern with asymmetric leaf shapes and engraved veins.
      g.rotate(twist * .5);
      g.lineWidth = 2;
      path(g, 60, t => [22 * Math.sin(t * 2.2 + phase), 106 - 212 * t]);
      for (let i = 0; i < 17; i++) {
        const t = (i + 1) / 18, side = i % 2 ? -1 : 1;
        const x = 22 * Math.sin(t * 2.2 + phase), y = 106 - 212 * t;
        const length = (22 + 78 * Math.sin(t * Math.PI)) * between(.75, 1.1);
        g.fillStyle = i % 3 ? ink : accent;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + side * length * .45, y - 46, x + side * length, y - 24);
        g.quadraticCurveTo(x + side * length * .7, y + 19, x, y);
        g.fill();
        g.strokeStyle = bg;
        g.lineWidth = .8;
        path(g, 20, u => [x + side * length * u, y - 24 * u - 9 * Math.sin(u * Math.PI)]);
      }
    } else if (motif === 4) {
      // Offset square structures with generous negative space.
      g.rotate(twist * .35);
      for (let i = 0; i < 11; i++) {
        const r = 9 + i * 9;
        g.save();
        g.rotate(.12 * i);
        g.strokeStyle = i % 4 ? ink : accent;
        g.lineWidth = i % 4 ? 1.3 : 4.3;
        g.strokeRect(-r + offset, -r - offset * .35, 2 * r, 2 * r);
        g.restore();
      }
    } else if (motif === 5) {
      // Gradient dot field interrupted by contrasting elliptical forms.
      const size = integer(7, 12);
      for (let y = -115; y <= 115; y += size) {
        for (let x = -115; x <= 115; x += size) {
          const factor = .5 + .5 * Math.sin(x * .045 + y * .023 + phase) * Math.cos(y * .039 - twist);
          g.fillStyle = Math.hypot(x - offset, y + offset) < 52 ? accent : ink;
          g.beginPath();
          g.arc(x, y, size * (.09 + .38 * factor), 0, TAU);
          g.fill();
        }
      }
    } else if (motif === 6) {
      // A radiating fan with variable length and an offset circular cutout.
      const x = offset * 2, y = 68 + offset;
      const span = between(2.2, 4.6);
      for (let i = 0; i < density * 2; i++) {
        const a = phase + span * i / (density * 2 - 1);
        const radius = between(100, 200);
        g.strokeStyle = i % 6 ? ink : accent;
        g.lineWidth = i % 6 ? 1.1 : 2.7;
        path(g, 35, t => [x + radius * t * Math.cos(a + twist * t * .33), y + radius * t * Math.sin(a + twist * t * .33)]);
      }
      g.fillStyle = accent;
      g.beginPath(); g.arc(x, y, between(17, 32), 0, TAU); g.fill();
    } else if (motif === 7) {
      // Interference of two separated line fields.
      for (const side of [-1, 1]) {
        g.save();
        g.translate(side * 47, 0);
        g.rotate(side * between(.45, 1.1));
        g.strokeStyle = side < 0 ? ink : accent;
        for (let i = 0; i < density; i++) {
          const t = i / (density - 1);
          g.lineWidth = i % 6 ? 1.1 : 2.3;
          path(g, 75, u => {
            const a = u * TAU;
            return [(15 + 52 * t) * Math.cos(a), (35 + 65 * t) * Math.sin(a + twist * .13 * t)];
          });
        }
        g.restore();
      }
    } else if (motif === 8) {
      // Open organic silhouettes, with hatching only inside the shapes.
      for (let i = 0; i < 3; i++) {
        g.save();
        g.translate(between(-64, 64), -62 + i * 64);
        g.rotate(between(-1.6, 1.6));
        g.beginPath();
        g.moveTo(-65, 0);
        g.bezierCurveTo(-28, -55, 63, -52, 68, 0);
        g.bezierCurveTo(40, 47, -40, 42, -65, 0);
        g.fillStyle = i % 2 ? accent : ink;
        g.fill();
        g.clip();
        g.strokeStyle = bg;
        g.lineWidth = 1;
        for (let x = -80; x < 90; x += 6) path(g, 2, t => [x + 25 * t, -70 + 140 * t]);
        g.restore();
      }
    } else {
      // Open abstract lattice with variable spacing and two crossing inks.
      for (const side of [-1, 1]) {
        g.strokeStyle = side < 0 ? ink : accent;
        g.lineWidth = 1.6;
        for (let i = 0; i < density; i++) {
          const t = i / (density - 1);
          path(g, 72, u => {
            const x = (u - .5) * 330;
            const y = (t - .5) * 285 + side * 29 * Math.sin(x * .028 + phase + twist * t);
            return side < 0 ? [x, y] : [y, x];
          });
        }
      }
    }
  }

  function tintPrint(art, amount, progress = 0) {
    if (amount <= 0) return art;
    const fade = clamp((progress - .42) / .58, 0, 1);
    const late = fade * fade * (3 - 2 * fade);
    const detail = C.detailCollapse * late;
    const tone = C.toneCollapse * late;
    const plateSize = engravedStyle() ? 480 : 240;
    const size = Math.min(art.c.width, Math.max(16, Math.round(plateSize * (1 - detail))));
    const c = cv(size);
    const g = c.getContext('2d', { willReadFrequently: true });
    if (C.inkBands && detail > 0) {
      // Consolidate fine marks before grading them into a few ink values.
      const sample = cv(Math.max(8, Math.round(size * mix(1, .48, late))));
      sample.getContext('2d').drawImage(art.c, 0, 0, sample.width, sample.height);
      g.drawImage(sample, 0, 0, size, size);
    } else {
      g.drawImage(art.c, 0, 0, size, size);
    }
    const image = g.getImageData(0, 0, size, size);
    const data = image.data;
    const bands = Math.max(3, Math.round(20 * (1 - detail)));
    for (let i = 0; i < data.length; i += 4) {
      const light = lightness(data[i], data[i + 1], data[i + 2]);
      const simplified = detail > 0 ? Math.round(light * bands) / bands : light;
      let shade = mix(simplified, inkLight + (simplified - .5) * .105, tone);
      if (C.inkBands && late > 0) {
        const levels = C.inkBands - 1;
        const ink = levels ? Math.round(light * levels) / levels : .5;
        shade = mix(shade, inkLight + (ink - .5) * mix(.24, .115, tone), late);
      }
      for (let channel = 0; channel < 3; channel++) {
        const ink = targetInk[channel];
        // Anchor the ink at its own luminance so successive tinting keeps tonal detail.
        const toned = shade < inkLight ? ink * shade / inkLight :
          mix(ink, 255, (shade - inkLight) / (1 - inkLight));
        data[i + channel] = mix(data[i + channel], toned, amount);
      }
    }
    g.putImageData(image, 0, 0);
    return { ...art, c, flat: !C.inkBands && detail > .58 };
  }

  // All plates use the same sampled composition, so the style can be compared at a fixed seed.
  function drawCutPaper(g, motif, phase, lobes, warp) {
    g.beginPath();
    const corners = 5 + motif;
    for (let i = 0; i < corners; i++) {
      const a = phase + i * TAU / corners;
      const radius = 98 * (1 + warp * Math.sin(i * 2 + lobes));
      const x = Math.cos(a) * radius, y = Math.sin(a) * radius;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
    // An offset circular cut lets the backing or a lower sheet show through.
    const cx = 32 * Math.cos(phase), cy = 32 * Math.sin(phase);
    const hole = 18 + lobes * 2.8;
    g.moveTo(cx + hole, cy);
    g.arc(cx, cy, hole, 0, TAU);
    g.fill('evenodd');
  }

  function drawScore(g, motif, phase, lines, twist) {
    const rows = 3 + motif;
    const beats = Math.ceil(lines / 4);
    for (let row = 0; row < rows; row++) {
      const y = (row - (rows - 1) / 2) * 29;
      g.fillRect(-100, y, 200, 1.5);
      for (let beat = 0; beat < beats; beat++) {
        const pulse = Math.sin(beat * 1.8 + row * twist + phase);
        if (pulse < -.38) continue;
        const x = -96 + beat * 190 / beats;
        const height = 6 + (1 + pulse) * 8;
        g.fillRect(x, y - height, 1.6, height);
        g.fillRect(x, y - height, 5 + pulse * 3, 4);
        if (pulse > .48) g.fillRect(x - 4, y - 2, 6, 4);
      }
    }
  }

  function drawFrond(g, motif, phase, lobes, twist) {
    const bend = 27 * Math.sin(phase);
    const spine = t => bend * Math.sin(t * Math.PI) + 12 * twist * t;
    g.lineWidth = 2.2;
    path(g, 30, t => [spine(t), 101 - 202 * t]);
    const pairs = 4 + lobes;
    for (let i = 1; i <= pairs; i++) {
      for (const side of [-1, 1]) {
        const t = (i + (side > 0 ? .25 : 0)) / (pairs + 1);
        const x = spine(t), y = 101 - 202 * t;
        const length = 13 + (40 + motif * 7) * Math.sin(Math.PI * t);
        const lift = 11 + length * .42;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + side * length * .45, y + 4, x + side * length, y - lift);
        g.quadraticCurveTo(x + side * length * .52, y - lift, x, y);
        g.fill();
      }
    }
  }

  function drawMotif(g, motif, hue, dark, emphasisAmount) {
    const phase = between(0, TAU);
    const lines = integer(12, 36);
    const frequency = between(1.5, 4.5);
    const warp = between(.06, .31);
    const twist = between(-2, 2);
    const lobes = integer(3, 11);
    const width = between(.45, 1.7);
    const interval = integer(3, 8);
    const curated = C.motifStyle === 'curated';
    if (C.motifStyle !== 'classic' && !curated) {
      const ink = 'hsl(' + hue + ' 62% ' + (dark ? 79 : 28) + '%)';
      g.fillStyle = g.strokeStyle = ink;
      if (C.motifStyle === 'cut') drawCutPaper(g, motif, phase, lobes, warp);
      if (C.motifStyle === 'score') drawScore(g, motif, phase, lines, twist);
      if (C.motifStyle === 'frond') drawFrond(g, motif, phase, lobes, twist);
      return;
    }
    // The selected set uses waves, lobed rings and foliage.
    if (curated && motif === 2) {
      g.fillStyle = g.strokeStyle = 'hsl(' + hue + ' 53% ' + (dark ? 75 : 32) + '%)';
      drawFrond(g, motif, phase, lobes, twist);
      return;
    }
    if (curated && motif === 3) motif = lobes % 2;
    for (let k = 0; k < lines; k++) {
      const p = k / (lines - 1);
      const emphasis = k % interval === 0;
      const light = dark ? mix(46, 82, p) : mix(29, 58, p);
      g.strokeStyle = 'hsl(' + (hue + twist * p * 38) + ' ' +
        (emphasis ? 78 : 55) + '% ' + (light + (emphasis ? 8 : 0)) + '%)';
      g.lineWidth = width * (emphasis ? mix(1.45, 2.1, emphasisAmount) : .76);

      if (motif === 0) {
        const y = mix(-99, 99, p ** 1.2);
        path(g, 82, t => {
          const x = mix(-116, 116, t);
          return [x, y + 90 * warp * Math.sin(t * TAU * frequency + phase + p * twist) +
            6 * Math.sin(x * .077 - p * 5)];
        });
      } else if (motif === 1) {
        const radius = mix(4, 112, p ** 1.17);
        path(g, 124, t => {
          const a = t * TAU;
          const r = radius * (1 + warp * Math.sin(a * lobes + phase + p * twist) +
            warp * .43 * Math.cos(a * (lobes + 3) - p * 3));
          return [r * Math.cos(a) + 28 * p * twist, r * Math.sin(a)];
        });
      } else if (motif === 2) {
        const radius = mix(6, 112, p);
        path(g, lobes, t => {
          const a = t * TAU + p * twist * 1.4 + phase;
          return [radius * Math.cos(a) + 38 * warp * p, radius * Math.sin(a)];
        });
      } else {
        path(g, 140, t => {
          const a = t * TAU * frequency + p * TAU + phase;
          const r = mix(5, 112, t ** (1 + warp)) * (1 + warp * .62 * Math.sin(a * 3));
          return [r * Math.cos(a + twist * t * t), r * Math.sin(a)];
        });
      }
    }
  }

  // =====================================
  // 從既有作品進行再製
  // =====================================

  function copyArt(p, variation = 0, progress = 1) {

    const wear = clamp((progress - C.detailDelay) / (1 - C.detailDelay), 0, 1);
    const retention = C.detailDelay ? mix(1, C.loss, wear) : C.loss;
    const floor = C.detailDelay ? Math.round(mix(220, C.minRes, wear)) : C.minRes;
    const n = Math.min(p.c.width, Math.max(floor, Math.round(p.c.width * retention)));

    const c = cv(n);
    const g = c.getContext('2d');

    g.fillStyle = p.bg;
    g.fillRect(0, 0, n, n);

    g.imageSmoothingEnabled = true;

    // 直接使用上一張作品
    // 不重新讀取最初的向量圖形
    if (variation > 0) {
      const edge = n * .065 * variation;
      const x = between(-edge, edge);
      const y = between(-edge, edge);
      g.drawImage(p.c, x, y, n, n);
      g.globalAlpha = .14 * variation;
      g.fillRect(0, 0, n, n);
    } else {
      g.drawImage(p.c, 0, 0, n, n);
    }

    return {
      c,
      family: p.family,
      parent: P5Hub.exhibition ? p : undefined,
      generation: (p.generation ?? 0) + 1,
      parentPosition: placements.get(p),
      bg: p.bg
    };
  }

  // =====================================
  // 隨機決定覆蓋位置
  // =====================================

  function shuffle() {

    deck = Array.from(
      { length: C.grid * C.grid },
      (_, i) => i
    );

    for (let i = deck.length - 1; i > 0; i--) {

      const j = Math.floor(rnd() * (i + 1));

      [deck[i], deck[j]] =
        [deck[j], deck[i]];
    }
  }

  // =====================================
  // 決定下一張作品
  // =====================================

  function choose(u) {

    // 最後只產出完全相同的圖案
    if (locked) return locked;

    const available = slots.filter(Boolean);

    if (!available.length) {
      const first = original();
      if (u < 1 || C.convergeBy === 'color') return first;
      locked = tintPrint(copyArt(first), C.convergeBy === 'both' ? 1 : 0);
      return locked;
    }

    // 計算每個作品家族的流行程度
    const counts = new Map();

    for (const p of available) {
      counts.set(
        p.family,
        (counts.get(p.family) || 0) + 1
      );
    }

    // 找出目前最流行的作品
    let winner = available[0];

    for (const p of available) {

      if (
        counts.get(p.family) >
        counts.get(winner.family)
      ) {
        winner = p;
      }
    }

    // 進入完全同質化階段
    if (u >= 1 && C.convergeBy !== 'color') {
      locked = tintPrint(copyArt(winner), C.convergeBy === 'both' ? 1 : 0);
      return locked;
    }

    // 原創機率逐漸減少
    const originalChance = C.convergeBy === 'color'
      ? mix(C.novelty, C.lateNovelty, u)
      : C.novelty * (1 - u) ** 2;

    if (rnd() < originalChance) {
      return original();
    }

    // 人氣回饋：
    // 越常出現的作品越容易再次被複製
    const pressure = C.pressure * u * (C.convergeBy === 'color' ? 1 - u : 1);
    const weights = available.map(p => counts.get(p.family) ** pressure);

    let v = rnd() * weights.reduce(
      (a, b) => a + b, 0
    );

    let i = 0;

    while (
      i < weights.length - 1 &&
      (v -= weights[i]) > 0
    ) {
      i++;
    }

    return copyArt(available[i], C.printVariation * (1 - u), u);
  }

  // =====================================
  // 產出並貼入新作品
  // =====================================

  function spawn(u) {

    // 進入末期時重新排一輪，讓每個格位都在這一輪被覆蓋。
    if (!deck.length || (u >= 1 && !finalGrid)) shuffle();
    finalGrid ||= u >= 1;

    const id = deck.pop();
    if (u >= 1) finalPrints++;
    const source = choose(u);
    const art = !locked && C.convergeBy !== 'image' ? tintPrint(source, u ** C.colorCurve, u) : source;
    const cell = S / C.grid;

    // 越到後期越規則
    const disorder = 1 - u + C.lateDisorder * u;
    const j = (C.jitter * disorder + .25 * C.lateDisorder * u) * cell;

    const a = C.rotation * disorder * Math.PI / 180;
    const scatter = C.scatter * (1 - u * u + C.lateDisorder * u * u * .37);
    const scale = 1 + between(-C.sizeVariation, C.sizeVariation) * disorder;
    const size = cell * (1 + C.overlap * disorder) * scale;
    const margin = Math.min(S / 4, size * .28);
    const gridX = (id % C.grid + .5) * cell;
    const gridY = (Math.floor(id / C.grid) + .5) * cell;

    const p = {
      art,

      x: mix(gridX + between(-j, j), between(margin, S - margin), scatter),
      y: mix(gridY + between(-j, j), between(margin, S - margin), scatter),
      a: between(-a, a),
      size,

      born: time,

      dx: (rnd() * 2 - 1) * cell * .5,
      dy: (rnd() * 2 - 1) * cell * .5
    };

    if (C.localSpread && source.parentPosition && u < .9) {
      const parent = source.parentPosition;
      const direction = between(0, TAU);
      const distance = cell * between(.64, 1.27);
      const pull = C.localSpread * (1 - u ** 5);
      p.x = clamp(mix(p.x, parent.x + distance * Math.cos(direction), pull), margin, S - margin);
      p.y = clamp(mix(p.y, parent.y + distance * Math.sin(direction), pull), margin, S - margin);
      p.dx = (parent.x - p.x) * .65;
      p.dy = (parent.y - p.y) * .65;
    }
    // Keep a window onto the first plate until the last impression of the run.
    if (C.lastPrint && !survivor) {
      p.x = S * between(.34, .66);
      p.y = S * between(.34, .66);
      p.size = cell * 1.36;
      survivor = p;
    } else if (survivor && finalPrints === slots.length + 1) {
      p.x = survivor.x;
      p.y = survivor.y;
      p.size = survivor.size * 1.12;
      p.a = survivor.a + .08;
      p.last = true;
    } else if (survivor) {
      if (u === 1) {
        p.x = mix(gridX, p.x, .52);
        p.y = mix(gridY, p.y, .52);
        p.size = Math.max(p.size, cell * 1.68);
      }
      const dx = p.x - survivor.x, dy = p.y - survivor.y;
      const distance = Math.hypot(dx, dy);
      const direction = Math.atan2(dy, dx);
      const angle = direction - p.a;
      const clearance = (p.size / 2 + cell * mix(Math.max(.39, C.survivorWindow), C.survivorWindow, u)) /
        Math.max(Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle)));
      if (distance < clearance) {
        p.x = survivor.x + clearance * Math.cos(direction);
        p.y = survivor.y + clearance * Math.sin(direction);
        p.dx *= .15;
        p.dy *= .15;
      }
    }
    if (C.localSpread) placements.set(art, { x: p.x, y: p.y });
    slots[id] = art;

    pending.push(p);
  }

  // =====================================
  // 貼紙動畫
  // =====================================

  function stamp(g, p, f, pixelScale = 1) {

    const e = 1 - (1 - f) ** 3;
    const z = mix(.72, 1, e);

    const s = p.size * z;

    g.save();

    g.translate(
      p.x + p.dx * (1 - e),
      p.y + p.dy * (1 - e)
    );

    g.rotate(p.a);

    g.globalAlpha = mix(.12, 1, e);

    if (engravedStyle()) {
      g.shadowColor = 'rgba(22,12,8,' + (.24 + .19 * (1 - e)) + ')';
      g.shadowBlur = (2.3 + 13 * (1 - e)) * pixelScale;
      g.shadowOffsetY = (1.4 + 9 * (1 - e)) * pixelScale;
    } else if (f < 1) {
      g.shadowColor = '#0009';
      g.shadowBlur = 12 * pixelScale;
      g.shadowOffsetY = 5 * pixelScale;
    }

    g.imageSmoothingEnabled = !p.art.flat;

    g.drawImage(
      p.art.c,
      -s / 2,
      -s / 2,
      s,
      s
    );
    if (engravedStyle() && C.paperFinish) {
      g.shadowColor = 'transparent';
      g.lineWidth = .85;
      g.strokeStyle = 'rgba(255,220,180,' + .27 * C.paperFinish + ')';
      g.beginPath();
      g.moveTo(-s / 2, s / 2);
      g.lineTo(-s / 2, -s / 2);
      g.lineTo(s / 2, -s / 2);
      g.stroke();
    }

    g.restore();
  }

  let exhibitionStamps, inspecting, chosen;

  function settleStamp() {
    const print = pending.shift();
    if (!print.cued) lastImpression = { event: ++impressions, pan: print.x / S * 1.6 - .8, final: print.last };
    stamp(pc, print, 1);
    exhibitionStamps?.push(print);
  }

  // =====================================
  // 初始化與重播
  // =====================================

  function reset(seed) {
    rnd = rng(seed);

    if (P5Hub.story) C.startRate = 1.1;
    chosen = undefined;
    serial = 0;
    placements = new WeakMap();
    survivor = lastImpression = null;
    impressions = 0;

    slots = Array(C.grid * C.grid).fill(null);

    deck = [];
    pending = [];
    exhibitionStamps = P5Hub.exhibition ? [] : undefined;
    locked = null;
    finalGrid = false;
    finalPrints = 0;
    baseHue = getHue(hexChannels(C.baseColor));
    targetInk = hexChannels(C.targetColor);
    inkLight = clamp(lightness(...targetInk), .05, .95);

    time = 0;
    next = 0;
    paused = false;

    pc.fillStyle = BACKGROUND;
    pc.fillRect(0, 0, S, S);
  }

  function drawPending(target, pixelScale = 1) {
    for (const p of pending) {

      stamp(
        target,
        p,
        clamp(
          (time - p.born) / C.motion,
          0,
          1
        ),
        pixelScale
      );
    }
  }

  function render() {
    ctx.drawImage(paper, 0, 0);
    drawPending(ctx);
  }

  function drawSnapshot(target, pixelScale) {
    target.fillStyle = BACKGROUND;
    target.fillRect(0, 0, S, S);
    for (const print of exhibitionStamps) stamp(target, print, 1, pixelScale);
    drawPending(target, pixelScale);
  }

  function finish() {

    time = Math.max(time, C.duration);

    while (pending.length) {
      settleStamp();
    }

    next = time;

    if (finalGrid) shuffle();

    for (let i = 0; i < slots.length + Number(C.lastPrint); i++) {
      spawn(1);
      settleStamp();
    }

    render();
    P5Hub.pause(true);
  }

  const groups = {
    '節奏': [
      ['duration', '同質化時間（秒）', 4, 120, 1],
      ['startRate', '初期產出（張／秒）', .2, 20, .1],
      ['endRate', '末期產出（張／秒）', .2, 40, .1],
      ['motion', '貼入時間（秒）', .08, 1, .02]
    ],
    '拼貼': [
      ['grid', '每邊格數', 3, 12, 1],
      ['overlap', '初期重疊比例', 0, .7, .01],
      ['jitter', '格內偏移比例', 0, .5, .01],
      ['scatter', '自由落點強度', 0, 1, .01],
      ['lateDisorder', '末期保留散貼', 0, 1, .05],
      ['sizeVariation', '初期尺寸差異', 0, .7, .01],
      ['rotation', '初期旋轉角度（°）', 0, 45, 1]
    ],
    '多樣性與衰減': [
      ['motifStyle', '原創圖樣', [['classic', '原作線圖'], ['cut', '挖孔剪紙'], ['score', '節拍譜記'], ['frond', '葉影標本'], ['curated', '波紋、輪花與葉影'], ['intaglio', '雙色銅版畫'], ['folio', '多樣雙色版畫']]],
      ['localSpread', '沿母版擴散', 0, 1, .05],
      ['lastPrint', '最後覆蓋首張原作'],
      ['firstAccent', '首張銅版畫圓心色'],
      ['survivorWindow', '末期保留原作區域', .1, .6, .01],
      ['finalDelay', '最後覆蓋間隔（秒）', .1, 4, .05],
      ['finalSoundLead', '最後覆蓋音提前（秒）', 0, .6, .01],
      ['novelty', '初期原創機率', 0, 1, .05],
      ['pressure', '流行回饋強度', 0, 6, .1],
      ['loss', '解析度保留比例', .4, 1, .01],
      ['minRes', '最低解析度（px）', 12, 240, 1],
      ['printVariation', '再製微差強度', 0, 1, .01]
    ],
    '風格收斂': [
      ['convergeBy', '統一的元素', [['image', '圖樣'], ['color', '色彩'], ['both', '圖樣與色彩']]],
      ['paletteMode', '初期色域', [['varied', '多色'], ['restricted', '同色系']]],
      ['baseColor', '同色系基準'],
      ['targetColor', '末期目標墨色'],
      ['colorCurve', '色彩收斂曲線', .35, 4, .05],
      ['lateNovelty', '色彩模式末期原創率', .15, 1, .05],
      ['toneCollapse', '末期深淺統一強度', 0, 1, .01],
      ['detailCollapse', '末期細節簡化強度', 0, 1, .01],
      ['detailDelay', '前期保留細節比例', 0, .8, .02],
      ['paperFinish', '霧面紙張與主筆觸', 0, 1, .05],
      ['inkBands', '末期墨色階數（0 經典）', 0, 6, 1]
    ]
  };

  // =====================================
  // p5.js
  // =====================================

  window.setup = () => {

    const canvas = createCanvas(S, S).elt;

    pixelDensity(1);
    frameRate(60);

    ctx = drawingContext;

    paper = cv(S);
    pc = paper.getContext('2d');

    canvas.addEventListener('click', event => {
      if (!inspecting) return;
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX - rect.left) * S / rect.width;
      const y = (event.clientY - rect.top) * S / rect.height;
      chosen = exhibitionStamps.findLast(p => {
        const c = Math.cos(p.a), s = Math.sin(p.a);
        const dx = x - p.x, dy = y - p.y;
        return Math.max(Math.abs(dx*c + dy*s), Math.abs(dy*c - dx*s)) <= p.size / 2;
      })?.art;
    });
    P5Hub.mount({
      scene() { return { prints: exhibitionStamps.length }; },
      explore(action) {
        inspecting = action !== 'close';
        if (!inspecting) chosen = undefined;
        if (action !== 'read') return;
        const lineage = [];
        let art = chosen ?? exhibitionStamps.at(-1)?.art;
        while (art) {
          lineage.unshift(art.c);
          art = art.parent;
        }
        return { lineage, total: exhibitionStamps.length + pending.length, originals: serial,
          families: new Set(slots.filter(Boolean).map(p => p.family)).size };
      },
      canvas, settings: C, groups, reset, loop: true, score: true, drawSnapshot,
      compareStep: advance,
      integers: ['grid', 'minRes', 'inkBands'],
      setPaused: value => { paused = value; },
      actions: [{ id: 'finish', label: '最終畫面', run: finish }]
    });
  };

  function advance(seconds) {
    const looping = C.loopMode !== 'off' || P5Hub.finishingExport;
    const finalCount = slots.length + Number(C.lastPrint);

    if (!paused) {

      time += seconds;

      const u = clamp(time / C.duration, 0, 1);

      const rate = mix(
        C.startRate,
        C.endRate,
        u * u
      );

      let n = 0;

      // 不斷產出新的作品
      while (time >= next && n++ < 30 && (!looping || finalPrints < finalCount)) {
        if (C.lastPrint) {
          const progress = Math.min(1, next / C.duration);
          spawn(progress);
          next += finalPrints === slots.length ? C.finalDelay : 1 / mix(C.startRate, C.endRate, progress ** 2);
        } else {
          spawn(u);
          next += 1 / rate;
        }
      }

      // 已完成動畫的作品永久覆蓋舊畫面
      while (
        pending.length &&
        time - pending[0].born >= C.motion
      ) {

        settleStamp();
      }
      const covering = pending.find(print => print.last && !print.cued);
      if (covering && C.finalSoundLead > 0 &&
          time - covering.born >= Math.max(0, C.motion - C.finalSoundLead)) {
        covering.cued = true;
        lastImpression = { event: ++impressions, pan: 0, final: true, early: true };
      }
    }

  }

  window.draw = () => {
    const seconds = Math.min(P5Hub.frameMillis(), 100) / 1000;
    advance(seconds);
    render();
    const finalCount = slots.length + Number(C.lastPrint);
    const complete = finalPrints >= finalCount && !pending.length;
    P5Hub.score(time, Math.min(1, time / C.duration), complete ? 'hold' : '', undefined, lastImpression ?? {});

    const families = new Set(slots.filter(Boolean).map(p => p.family)).size;
    P5Hub.report(
      `作品家族 ${families} ｜ ${time.toFixed(1)} 秒 ｜ ${locked ? '已鎖定圖像' : finalGrid ? '色盤已收斂' : '演化中'}`
    );
    P5Hub.cycle(complete, seconds, BACKGROUND);
  };
})();

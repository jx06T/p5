
// 沒有消失 v0.10 — 加入半圈翻面交班
// p5.js 1.x / 2.x，無額外套件

(() => {

  const S = 960;
  const L = 480;
  const H = L / 2;
  const LOOP = 4 * L;
  const TAU = Math.PI * 2;
  const CAMERA_DISTANCE = 1500;
  const FRONT_YAW = .20;
  const isGlobe = P5Hub.variant === 'globe';

  const DT = 1 / 60;
  const SWEEP_AUDIO_POINT = .28;
  const CELL = 24;
  const NX = Math.ceil(LOOP / CELL);
  const NY = Math.ceil(L / CELL);

  // =====================================
  // 可自訂參數
  // =====================================

  const C = {

    // 碎片
    count: 760,
    minSize: 4,
    maxSize: 9,
    frontShare: 85,
    shardShape: 'mixed',
    shardPalette: 'classic',
    markerSize: 0,
    markerRed: '#e04225',
    markerGold: '#ffbc39',
    markerBlue: '#153989',
    shardRelief: 0,
    discRelief: 0,
    discStyle: 'classic',
    releaseSpread: 0,

    // 清理者
    sweepTime: 1.25,
    returnTime: .65,
    returnNudge: .55,
    returnContactRadius: 0,
    sweepWidth: 112,
    ballRadius: 32,
    discRadius: 10,
    pushSpeed: 440,
    lanes: 5,
    cleaningMode: 'front',
    cycleSeconds: 18,
    travelSeconds: 2.8,
    flipSeconds: 4,
    flipGather: 2.2,
    flipRecovery: 3.5,
    alignSeconds: 1.8,
    dropSeconds: 2.4,
    turnoverArrival: 'glide',
    turnoverAppearSeconds: .8,
    turnoverSweepTop: .46,
    turnoverSweepBottom: .86,

    // 物理與回流
    returnShare: 27,
    returnSpeed: 38,
    transferSpeed: 95,
    gravity: 55,
    deposition: 'floor',
    depositHeight: .67,
    depositSpread: .24,
    sideRetention: 0,
    collisionPasses: 4,

    // 鏡頭
    rotationPeriod: 24,
    turnoverFrontSlowdown: 0,
    orbitResumeSeconds: 1,
    tilt: -16,
    zoom: 1.10,
    autoRotate: true,
    studioFinish: false,
    studioLight: .75,
    studioShadow: .42,
    studioEdge: .85,

    // 配色
    bg: isGlobe ? '#101923' : '#1c2529',
    face: isGlobe ? '#286077' : '#e5dfcf',
    person: isGlobe ? '#f4e9c9' : '#203e49',
    planetLand: '#94ae84',
    planetHalo: '#639aae'
  };

  const PAL = [
    '#9f493a',
    '#d99c5b',
    '#d2b66f',
    '#3b6b70',
    '#748d82',
    '#56637f',
    '#b37362',
    '#263f49'
  ];

  const palettes = {
    cobalt: ['#193660', '#295489', '#4874a1', '#7597ae', '#a3bdc7', '#41465c'],
    moonstone: ['#ece1be', '#aebfcb', '#dcaa64', '#8794aa', '#d4cad7', '#ad926e'],
    classic: PAL,
    signal: ['#fbba57', '#f13d43', '#ffedcb', '#fee276', '#8dbab5', '#9e2a57'],
    mineral: ['#c4d5d2', '#537d84', '#a78d62', '#f1dd9b', '#486689', '#c67a60'],
    carbon: ['#201f26', '#575057', '#9e8f80', '#c29456', '#eecc8a', '#613b46'],
    plastic: ['#ed5d76', '#6bc7a7', '#e9bb4e', '#9696ed', '#f29d6d', '#f4e5de']
  };

  let ctx, canvas;
  let P = [];
  let pushLoad = 0, falling = 0;
  const bins = Array.from({ length: NX * NY }, () => []);

  let elapsed = 0;
  let acc = 0;
  let paused = false;

  let yaw = FRONT_YAW;
  let orbitYaw = FRONT_YAW;
  let orbitStart = 0;
  let orbitRecovery = 0;
  let auto = true;
  let orbitDrag;

  let cleaner, globeRenderer;
  const startsFrontal = P5Hub.frontOnly && !isGlobe;
  let frontal = startsFrontal;
  let initialIds, revealAt;

  function onFront(p) {
    return p.u < L + p.r || p.u > LOOP - p.r;
  }

  function openingSweepSeconds() {
    if (!startsFrontal || C.cleaningMode !== 'turnover') return C.cycleSeconds;
    const lanes = Math.max(5, C.lanes);
    const strokes = 2 * (2 * lanes - 2);
    return Math.max(C.cycleSeconds, strokes * (C.sweepTime + C.returnTime));
  }

  function frontState(action) {
    const firstSweep = openingSweepSeconds();
    const clean = elapsed + 1e-8 >= firstSweep;
    // The first round covers the whole face. Releasing the camera continues
    // the same particle simulation into the two turnovers.
    if (action === 'reveal' && clean && frontal) {
      revealAt = elapsed;
      frontal = false;
      resumeOrbit();
    }
    const period = C.cleaningMode === 'turnover' ? turnoverPeriod() :
      C.cycleSeconds + (C.cleaningMode === 'alternate' ? C.travelSeconds : C.cleaningMode === 'flip' ? C.flipSeconds : 0);
    const firstPeriod = period + firstSweep - C.cycleSeconds;
    const settled = revealAt != null && elapsed + 1e-8 >= firstPeriod;
    const complete = revealAt != null && elapsed + 1e-8 >= firstPeriod + period;
    const unique = new Set(P.map(p => p.id));
    return { clean, settled, complete, before: initialIds.size, after: P.length, front: P.filter(onFront).length,
      conserved: unique.size === P.length && unique.size === initialIds.size && P.every(p => initialIds.has(p.id)) };
  }
  let cleaningFace = 0;

  const clamp = (x, a, b) =>
    Math.max(a, Math.min(b, x));

  const mix = (a, b, t) =>
    a + (b - a) * t;

  const ease = t =>
    t * t * (3 - 2 * t);

  // 四個側面相連
  const wrap = x =>
    ((x % LOOP) + LOOP) % LOOP;

  const diff = (a, b) =>
    ((b - a + LOOP * 1.5) % LOOP) - LOOP / 2;

  const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  function rng(s) {
    return () => {
      s = (
        Math.imul(s, 1664525) + 1013904223
      ) >>> 0;

      return s / 4294967296;
    };
  }

  // =====================================
  // 隨機生成碎片
  // =====================================

  function reset(seed) {
    const r = rng(seed);
    const colors = palettes[C.shardPalette];
    if (isGlobe) globeRenderer.reset(seed, C);

    P = [];
    frontal = startsFrontal;
    revealAt = undefined;
    pushLoad = falling = 0;
    elapsed = acc = 0;
    paused = false;

    auto = C.autoRotate;
    yaw = FRONT_YAW;
    orbitYaw = C.cleaningMode === 'turnover' ? 0 : FRONT_YAW;
    orbitStart = 0;
    orbitRecovery = 0;
    orbitDrag = undefined;
    cleaningFace = 0;

    for (let i = 0; i < C.count; i++) {

      const f = r() < C.frontShare / 100
        ? 0
        : 1 + Math.floor(r() * 3);

      const rad = mix(
        C.minSize,
        C.maxSize,
        r()
      );

      P.push({
        id: i,

        u: f * L + mix(rad, L - rad, r()),
        v: mix(rad, L - rad, r()),

        vx: 0,
        vy: 0,

        r: rad,
        a: r() * TAU,

        spin: (r() - .5) * 5,

        color: colors[
          Math.floor(r() * colors.length)
        ],

        kind: Math.floor(r() * 4),
        parking: ((Math.imul(i + 1, 2246822519) ^ seed) >>> 0) / 4294967296,
        layer: ((Math.imul(i + 1, 2654435761) ^ seed) >>> 0) / 4294967296,

        returning:
          r() < C.returnShare / 100
      });
    }

    if (C.markerSize && !isGlobe) {
      // Select existing fragments on the working face. Their identity survives every transfer.
      const candidates = P.filter(p => p.u < L);
      for (const [x, y, color, kind] of [
        [.52, .5, C.markerRed, 0], [.29, .65, C.markerGold, 3], [.73, .77, C.markerBlue, 2]
      ]) {
        if (!candidates.length) break;
        const distance = p => Math.hypot(p.u - x * L, p.v - y * L);
        const closest = candidates.reduce((a, b) => distance(a) < distance(b) ? a : b);
        candidates.splice(candidates.indexOf(closest), 1);
        Object.assign(closest, { marker: true, r: C.markerSize, color, kind });
        walls(closest);
      }
    }
    if (frontal) {
      initialIds = new Set(P.map(p => p.id));
      auto = false;
      yaw = orbitYaw = 0;
    }
    cleaner = cleanerRoute(0);

    // 初始碰撞修正
    for (let i = 0; i < 12; i++) {
      collide();
    }
  }

  // =====================================
  // 清理者的循環運動
  // =====================================

  function worker(t, firstRow = 42, lastRow = L - 42, fullFace = false) {

    const cycle =
      C.sweepTime + C.returnTime;

    const k = Math.floor(t / cycle);
    const local = t - k * cycle;

    // 左右交替掃動
    const dir = k % 2 === 0 ? 1 : -1;

    const lanes = fullFace ? Math.max(5, C.lanes) : C.lanes;
    const rowCount = fullFace ? 2 * lanes - 2 : lanes;
    const laneAt = i => {
      const index = i % rowCount;
      return index < lanes ? index : rowCount - index;
    };
    const lane = laneAt(Math.floor(k / 2));
    const nextLane = laneAt(Math.floor(k / 2) + 1);

    const row = i =>
      lanes === 1
        ? (firstRow + lastRow) / 2
        : mix(firstRow, lastRow, i / (lanes - 1));

    const active = local < C.sweepTime;

    const q = active
      ? local / C.sweepTime
      : (local - C.sweepTime) / C.returnTime;

    const reach = active
      ? ease(q)
      : 1 - ease(q);

    const y = active || dir === 1
      ? row(lane)
      : mix(
          row(lane),
          row(nextLane),
          ease(q)
        );

    const x = H + dir * reach * (H - C.ballRadius);

    return { x, y, dir, active, stroke: k, strokeProgress: active ? q : 0 };
  }

  function cleanerRoute(t) {
    if (C.cleaningMode === 'turnover') return turnoverRoute(t);
    if (C.cleaningMode === 'front') {
      const disc = worker(t);
      return { ...disc, u: disc.x, face: 0, flip: 0 };
    }
    const swap = C.cleaningMode === 'alternate';
    const transition = swap ? C.travelSeconds : C.flipSeconds;
    const period = C.cycleSeconds + transition;
    const cycle = Math.floor(t / period);
    const age = t - cycle * period;
    const face = swap ? cycle % 2 * 2 : 0;
    if (age < C.cycleSeconds) {
      const disc = worker(age);
      const gather = !swap && cycle > 0 ? 1 - ease(clamp(age / C.flipRecovery, 0, 1)) : 0;
      return { ...disc, u: face * L + disc.x, face, flip: 0, gather };
    }
    const start = worker(C.cycleSeconds);
    const end = worker(0);
    const q = ease(clamp((age - C.cycleSeconds) / transition, 0, 1));
    const u = wrap(mix(face * L + start.x, (face + (swap ? 2 : 0)) * L + end.x, q));
    return {
      u, x: u % L, y: mix(start.y, end.y, q), face,
      active: false, transition: true,
      flip: swap ? 0 : TAU * q,
      gather: swap ? 0 : q
    };
  }

  function turnoverWorker(t, inverted, fullFace = false) {
    const start = (fullFace ? .07 : C.turnoverSweepTop) * L;
    const end = (fullFace ? .93 : C.turnoverSweepBottom) * L;
    return inverted ? worker(t, L - start, L - end, fullFace) : worker(t, start, end, fullFace);
  }

  function turnoverPeriod() {
    const dropAt = C.cycleSeconds + C.alignSeconds + C.flipSeconds;
    return C.turnoverArrival === 'appear' ? dropAt + Math.max(C.dropSeconds, C.turnoverAppearSeconds)
      : dropAt + C.dropSeconds + C.travelSeconds;
  }

  function turnoverRoute(t) {
    const standardPeriod = turnoverPeriod();
    const firstSweep = openingSweepSeconds();
    const extra = firstSweep - C.cycleSeconds;
    const opening = startsFrontal && t < standardPeriod + extra;
    const period = opening ? standardPeriod + extra : standardPeriod;
    const aimAt = opening ? firstSweep : C.cycleSeconds;
    const flipAt = aimAt + C.alignSeconds;
    const dropAt = flipAt + C.flipSeconds;
    const travelAt = dropAt + C.dropSeconds;
    const appears = C.turnoverArrival === 'appear';
    const appearanceWindow = Math.max(C.dropSeconds, C.turnoverAppearSeconds);
    const routeTime = opening ? t : t - extra;
    const cycle = Math.floor(routeTime / period);
    const age = routeTime - cycle * period;
    const parity = cycle % 2;
    const face = parity * 2;
    const pitch = parity * Math.PI;
    // 04Q has already started its sweep during the preceding appearance.
    const sweepLead = appears && cycle > 0 ? appearanceWindow : 0;
    // Maintain forward motion through the flip. The larger part of the lap
    // eases off by flipAt, so the active face is framed as the pitch begins.
    const drift = Math.min(.62, .22 * period / C.rotationPeriod);
    const fastPart = (1 - drift) * ease(clamp(age / flipAt, 0, 1));
    const afterFlip = drift * (period - flipAt) / period;
    const orbit = TAU * (cycle + fastPart + drift * age / period + afterFlip);
    // Ease around the head-on cleaning view without changing the lap or flip timing.
    const cameraYaw = FRONT_YAW + orbit - C.turnoverFrontSlowdown / 100 * Math.sin(orbit);
    if (age < aimAt) {
      const disc = turnoverWorker(sweepLead + age, parity, opening);
      const nextPush = (disc.stroke + 1) * (C.sweepTime + C.returnTime) + SWEEP_AUDIO_POINT * C.sweepTime;
      const echoToFlip = nextPush >= sweepLead + aimAt ? flipAt - age : 0;
      return { ...disc, u: face * L + disc.x, face, flip: pitch,
        cameraYaw, echoToFlip, stage: 'sweep' };
    }

    if (age < flipAt) {
      const q = (age - aimAt) / C.alignSeconds;
      const disc = turnoverWorker(sweepLead + aimAt + C.alignSeconds * (q - q * q / 2), parity, opening);
      return { ...disc, u: face * L + disc.x, face, flip: pitch, cameraYaw, stage: 'align' };
    }
    const start = turnoverWorker(sweepLead + aimAt + C.alignSeconds / 2, parity, opening);
    const turn = Math.PI * ease(clamp((age - flipAt) / C.flipSeconds, 0, 1));
    const transition = { ...start, face, cameraYaw, active: false, transition: true, flip: pitch + turn };
    if (appears) {
      if (age < dropAt) {
        const fade = ease(clamp((age - flipAt) / (C.flipSeconds * .72), 0, 1));
        return { ...transition, u: face * L + start.x, displayScale: 1 - fade, stage: 'flip' };
      }
      const sweepTime = age - dropAt;
      const progress = clamp(sweepTime / C.turnoverAppearSeconds, 0, 1);
      const settling = C.dropSeconds > 0 ? 1 - ease(clamp(sweepTime / C.dropSeconds, 0, 1)) : 0;
      const nextFace = (face + 2) % 4;
      const disc = turnoverWorker(sweepTime, !parity);
      return { ...disc, u: nextFace * L + disc.x, face: nextFace, cameraYaw,
        flip: pitch + turn, displayScale: mix(.12, 1, ease(progress)), settling,
        stage: progress < 1 ? 'appear' : 'sweep' };
    }

    // A single surface path spans the flip, settling and handoff phases.
    const end = turnoverWorker(0, !parity);
    const q = ease(clamp((age - flipAt) / (period - flipAt), 0, 1));
    const u = wrap(mix(face * L + start.x, (face + 2) * L + end.x, q));
    const stage = age < dropAt ? 'flip' : age < travelAt ? 'drop' : 'travel';
    return { ...transition, u, x: u % L, y: mix(start.y, end.y, q), stage };
  }

  function depositVelocity(p, speed, down) {
    if (C.deposition === 'floor') return speed * down;
    const height = clamp(C.depositHeight + (p.layer - .5) * C.depositSpread, .15, .92);
    const target = (down === 1 ? height : .5 + (height - .5) * down) * L;
    return clamp((target - p.v) * .92, -speed, speed);
  }

  // =====================================
  // 立方體表面邊界
  // =====================================

  function walls(p) {

    // 水平方向可以跨越不同面
    p.u = wrap(p.u);

    // 垂直方向不能離開立方體
    p.v = clamp(
      p.v,
      p.r,
      L - p.r
    );
  }

  // =====================================
  // 碎片碰撞
  // Spatial Hash 空間分割
  // =====================================

  function collide() {

    for (const bin of bins) bin.length = 0;
    const reach = Math.ceil(2 * Math.max(C.maxSize, C.markerSize) / CELL);

    for (let i = 0; i < P.length; i++) {

      const p = P[i];

      const x = Math.floor(p.u / CELL);

      const y = Math.min(
        NY - 1,
        Math.floor(p.v / CELL)
      );

      bins[y * NX + x].push(i);
    }

    for (let i = 0; i < P.length; i++) {

      const a = P[i];

      const x = Math.floor(a.u / CELL);

      const y = Math.min(
        NY - 1,
        Math.floor(a.v / CELL)
      );

      for (
        let dy = -reach;
        dy <= reach;
        dy++
      ) {

        for (
          let dx = -reach;
          dx <= reach;
          dx++
        ) {

          const yy = y + dy;

          if (yy < 0 || yy >= NY) continue;

          const xx =
            (x + dx + NX) % NX;

          for (const j of bins[yy * NX + xx]) {

            if (j <= i) continue;

            const b = P[j];

            let vx = diff(a.u, b.u);
            let vy = b.v - a.v;

            const limit = a.r + b.r;
            const d2 = vx * vx + vy * vy;

            if (d2 >= limit * limit) {
              continue;
            }

            let d = Math.sqrt(d2);

            if (d < .00001) {
              vx = .001;
              vy = 0;
              d = .001;
            }

            const nx = vx / d;
            const ny = vy / d;

            const m = (limit - d) * .5;

            // 碰撞位置修正
            a.u -= nx * m;
            a.v -= ny * m;

            b.u += nx * m;
            b.v += ny * m;

            const closing =

              (b.vx - a.vx) * nx +

              (b.vy - a.vy) * ny;

            // 碰撞速度修正
            if (closing < 0) {

              const impulse = -closing * .56;

              a.vx -= nx * impulse;
              a.vy -= ny * impulse;

              b.vx += nx * impulse;
              b.vy += ny * impulse;
            }

            walls(a);
            walls(b);
          }
        }
      }
    }
  }

  // =====================================
  // 核心物理運算
  // =====================================

  function nudgeOnReturn(p, disc, moveX, moveY, limit, contactScale) {
    const dx = p.u - cleaningFace * L - disc.x;
    const dy = p.v - disc.y;
    if (dx * moveX + dy * moveY <= 0) return;

    const contact = (C.returnContactRadius || C.discRadius) * contactScale + p.r;
    const distanceSquared = dx * dx + dy * dy;
    if (distanceSquared >= contact * contact) return;

    const distance = Math.sqrt(distanceSquared);
    // 讓碎片沿圓盤邊緣讓位，保留原本的速度。
    if (!distance) return;
    const fraction = Math.min(contact - distance, limit) / distance;
    p.u += dx * fraction;
    p.v += dy * fraction;
  }

  function physics() {

    if (frontal && elapsed + 1e-8 >= openingSweepSeconds()) return;
    const previous = cleaner;
    const previousFace = cleaningFace;
    elapsed += DT;

    cleaner = cleanerRoute(elapsed);
    cleaningFace = cleaner.face;

    const w = cleaner;
    // The initial clean covers the full face and suppresses return currents
    // through alignment. Particles still leave by normal pushes and collisions.
    const opening = startsFrontal && C.cleaningMode === 'turnover' && elapsed < openingSweepSeconds() + C.alignSeconds;
    const sweepWidth = opening ? Math.max(C.sweepWidth, 180) : C.sweepWidth;
    const growing = w.stage === 'appear';
    const contactScale = growing ? mix(.38, 1, w.displayScale) : 1;
    const pushStrength = growing ? mix(.28, 1, w.displayScale) : 1;
    const pushX = w.x + w.dir * C.ballRadius * .36 * contactScale;
    const moveX = w.x - previous.x;
    const moveY = w.y - previous.y;
    const returning = !w.active && !w.transition && !previous.transition && previousFace === cleaningFace;
    const nudge = C.returnNudge && C.returnContactRadius ? 1 + C.returnNudge : C.returnNudge;
    const returnLimit = returning ? nudge * Math.hypot(moveX, moveY) : 0;
    const down = C.cleaningMode === 'turnover' ? Math.cos(w.flip) : 1;
    let contact = 0;
    let sliding = 0;

    for (const p of P) {
      const returningFragment = p.returning && !opening;
      const f = Math.floor(p.u / L);
      const x = p.u - f * L;
      const role = (f - cleaningFace + 4) % 4;

      let tx = 0;
      let ty = 0;
      let follow = 2.6;

      // ---------------------------------
      // 正面：清理與回流
      // ---------------------------------

      if (role === 0) {

        // 碎片慢慢向中央回流
        tx = (H - x) * .14;
        ty = (H - p.v) * .018;
        if (w.settling) ty = mix(ty, depositVelocity(p, C.gravity, down), w.settling);

        if (w.active) {

          const dx = x - pushX;
          const dy = p.v - w.y;
          const reachX = C.ballRadius * contactScale + p.r;
          const reachY = sweepWidth / 2 * contactScale + p.r;
          const q = (dx / reachX) ** 2 + (dy / reachY) ** 2;

          // 清理圓盤向外移動時，近處碎片沿掃動方向被推開。
          if (q < 1) {
            contact += 1 - q;
            follow = growing ? mix(follow, 9, pushStrength) : 9;
            const force =
              .45 + .55 * (1 - q);

            const push = w.dir * C.pushSpeed * force;
            tx = growing ? mix(tx, push, pushStrength) : push;
            ty = growing ? mix(ty, dy * 1.35, pushStrength) : dy * 1.35;
          }
        }

      // ---------------------------------
      // 左右側面：轉移與回流
      // ---------------------------------

      } else if (role === 1 || role === 3) {

        const side = role === 1 ? 1 : -1;

        tx = side * (
          returningFragment
            ? -C.returnSpeed
            : C.transferSpeed
        );

        if (!returningFragment && p.parking < C.sideRetention) {
          tx = clamp((H - x) * .53, -C.transferSpeed, C.transferSpeed);
          ty = depositVelocity(p, C.gravity * .58, down);
        } else {
          ty = depositVelocity(p, C.gravity * .42, down);
        }

      // ---------------------------------
      // 背面：逐漸堆積
      // ---------------------------------

      } else {

        tx = returningFragment

          ? (
              x < H
                ? -C.returnSpeed
                : C.returnSpeed
            )

          : clamp(
              (H - x) * .85,
              -C.transferSpeed,
              C.transferSpeed
            );

        ty = depositVelocity(p, C.gravity, down);
      }

      if (C.cleaningMode === 'flip' && (w.flip || w.gather)) {
        ty = mix(ty * Math.cos(w.flip), (H - p.v) * C.flipGather, w.gather);
      }

      if (C.releaseSpread && C.cleaningMode === 'turnover') {
        if (w.stage === 'flip' && role === 2) {
          // Hold part of the pile on the old face until the surface has tipped.
          const sign = cleaningFace === 0 ? 1 : -1;
          const slope = (1 - sign * down) / 2;
          const release = ease(clamp((slope - .29 - p.parking * .54) / .17, 0, 1));
          const slip = depositVelocity(p, C.gravity * (1.25 + p.layer * .55), sign * (1 - 2 * release));
          ty = mix(ty, slip * (1 + release * .75), C.releaseSpread);
        } else if (w.settling && role === 0 && !w.active) {
          ty *= 1 + C.releaseSpread * w.settling * (.45 + p.layer);
        }
      }
      if (role === 0 && w.settling) sliding += Math.abs(p.vy);

      // 平滑調整速度
      const a =
        1 - Math.exp(-follow * DT);

      p.vx = mix(p.vx, tx, a);
      p.vy = mix(p.vy, ty, a);

      p.u += p.vx * DT;
      p.v += p.vy * DT;

      if (returnLimit > 0 && role === 0 && p.u >= f * L && p.u < (f + 1) * L) {
        nudgeOnReturn(p, w, moveX, moveY, returnLimit, contactScale);
      }
      walls(p);

      // 碎片滾動與旋轉
      p.a +=

        p.spin * DT *

        Math.min(
          1,
          Math.hypot(p.vx, p.vy) / 65
        );
    }

    pushLoad = mix(pushLoad, clamp(contact / 10, 0, 1), .24);
    falling = clamp(sliding / (P.length * 29), 0, 1);
    // 碰撞迭代
    for (
      let i = 0;
      i < C.collisionPasses;
      i++
    ) {
      collide();
    }
  }

  // A comparison can revisit a previous point without repeating every
  // collision since the initial seed. The constant fragment properties are
  // retained; only the evolving state is copied.
  function captureComparisonState() {
    const particles = new Float64Array(P.length * 5);
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      particles.set([p.u, p.v, p.vx, p.vy, p.a], i * 5);
    }
    return { particles, elapsed, pushLoad, falling, cleaningFace, cleaner: { ...cleaner } };
  }

  function restoreComparisonState(state) {
    for (let i = 0; i < P.length; i++) {
      const p = P[i], start = i * 5;
      p.u = state.particles[start];
      p.v = state.particles[start + 1];
      p.vx = state.particles[start + 2];
      p.vy = state.particles[start + 3];
      p.a = state.particles[start + 4];
    }
    elapsed = state.elapsed;
    pushLoad = state.pushLoad;
    falling = state.falling;
    cleaningFace = state.cleaningFace;
    cleaner = { ...state.cleaner };
    acc = 0;
  }

  // =====================================
  // 立方體表面座標 → 3D 座標
  // =====================================

  function xyz(f, x, y) {

    x -= H;
    y -= H;

    // 正面
    if (f === 0) return [x, y, H];

    // 右面
    if (f === 1) return [H, y, -x];

    // 背面
    if (f === 2) return [-x, y, -H];

    // 左面
    if (f === 3) return [-H, y, x];

    // 頂面及底面
    return [
      x,
      f === 4 ? -H : H,
      y
    ];
  }

  let cy, sy, ct, st;

  function rotate3(p) {

    const [x, y, z] = p;

    const a = cy * x + sy * z;

    const b = -sy * x + cy * z;

    return [
      a,
      ct * y - st * b,
      st * y + ct * b
    ];
  }

  // 3D 透視投影
  const perspective = z => C.zoom * CAMERA_DISTANCE / (CAMERA_DISTANCE - z);

  function project(p) {
    const [x, y, z] = rotate3(p);
    const k = perspective(z);
    return [S / 2 + x * k, S / 2 + y * k];
  }

  const pt = (f, x, y) =>
    project(xyz(f, x, y));

  function polygon(points) {
    ctx.beginPath();
    tracePolygon(points);
  }

  function tracePolygon(points) {
    points.forEach((p, i) =>
      i
        ? ctx.lineTo(...p)
        : ctx.moveTo(...p)
    );

    ctx.closePath();
  }

  function facePoly(f) {

    return [

      [0, 0],
      [L, 0],
      [L, L],
      [0, L]

    ].map(([x, y]) => pt(f, x, y));
  }

  function line(f, a, b, w, color) {

    ctx.beginPath();

    ctx.moveTo(...pt(f, ...a));
    ctx.lineTo(...pt(f, ...b));

    ctx.lineWidth = w * C.zoom;

    ctx.strokeStyle = color;
    ctx.lineCap = 'round';

    ctx.stroke();
  }

  function disc(f, x, y, r, color) {

    if (C.discStyle !== 'classic') {
      styledDisc(f, x, y, r, color);
      return;
    }
    const segments = 32;
    if (C.discRelief) {
      const base = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
      const normal = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][f];
      const height = r * .32 * C.discRelief;
      const ring = (radius, lift) => Array.from({ length: segments }, (_, i) => {
        const a = i * TAU / segments;
        const coords = xyz(f, x + radius * Math.cos(a), y + radius * Math.sin(a));
        return project(coords.map((value, j) => value + lift * normal[j]));
      });
      const bottom = ring(r, 0);
      const top = ring(r, height);
      const inner = ring(r * .82, height * 1.24);
      ctx.save();
      ctx.translate(r * .14 * C.discRelief, r * .20 * C.discRelief);
      polygon(bottom);
      ctx.fillStyle = 'rgba(12,23,27,0.27)';
      ctx.fill();
      ctx.restore();

      // Project a low cylinder and bevel directly on the moving cube face.
      polygon(bottom);
      ctx.fillStyle = matteColor(base, -.35);
      ctx.fill();
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        polygon([bottom[i], bottom[next], top[next], top[i]]);
        ctx.fillStyle = matteColor(base, -.32 + .12 * Math.cos(i * TAU / segments + .8));
        ctx.fill();
      }
      polygon(top);
      ctx.fillStyle = matteColor(base, .27);
      ctx.fill();
      polygon(inner);
      const center = project(xyz(f, x, y).map((value, i) => value + height * 1.24 * normal[i]));
      const gradient = ctx.createLinearGradient(center[0] - r * .5, center[1] - r, center[0] + r * .5, center[1] + r);
      gradient.addColorStop(0, matteColor(base, .50));
      gradient.addColorStop(.52, matteColor(base, .14));
      gradient.addColorStop(1, matteColor(base, -.15));
      ctx.fillStyle = gradient;
      ctx.fill();
      return;
    }
    polygon(

      Array.from(
        { length: segments },
        (_, i) => pt(
          f,
          x + r * Math.cos(i * TAU / segments),
          y + r * Math.sin(i * TAU / segments)
        )
      )
    );

    ctx.fillStyle = color;
    ctx.fill();
  }

  function styledDisc(f, x, y, r, color) {
    const base = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
    const normal = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]][f];
    const facet = C.discStyle === 'facet';
    const open = C.discStyle === 'ring';
    const porcelain = C.discStyle === 'porcelain';
    const segments = facet ? 8 : 40;
    const height = r * .26 * C.discRelief;
    const hole = .54;
    const ring = (radius, lift) => Array.from({ length: segments }, (_, i) => {
      const a = i * TAU / segments + (facet ? Math.PI / 8 : 0);
      const coords = xyz(f, x + radius * Math.cos(a), y + radius * Math.sin(a));
      return project(coords.map((value, axis) => value + lift * normal[axis]));
    });
    const bottom = ring(r, 0);
    const top = ring(r, height);
    const bottomHole = open ? ring(r * hole, 0) : null;
    const topHole = open ? ring(r * hole, height) : null;
    const fillShape = (points, fill, opening) => {
      polygon(points);
      if (opening) tracePolygon(opening);
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
    };

    // Ground contact and the shallow side wall are separate from the flat upper face.
    ctx.save();
    ctx.translate(r * .11, r * .17);
    fillShape(bottom, 'rgba(18,34,37,0.30)', bottomHole);
    ctx.restore();
    fillShape(bottom, matteColor(base, -.35), bottomHole);
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const faceLight = -.25 + .18 * Math.cos(i * TAU / segments + .8);
      fillShape([bottom[i], bottom[next], top[next], top[i]], matteColor(base, faceLight));
      if (open) {
        fillShape([bottomHole[i], bottomHole[next], topHole[next], topHole[i]], matteColor(base, -.38 - faceLight * .2));
      }
    }

    const light = rotate3(normal);
    const tint = clamp(.06 + .13 * (-.56 * light[0] - .63 * light[1] + .53 * light[2]), -.1, .24);
    fillShape(top, matteColor(base, tint), topHole);

    if (open) {
      fillShape(ring(r * .99, height), matteColor(base, .34), ring(r * .87, height));
    } else if (porcelain) {
      // A pale ceramic tile with a dark, fine outline and a softly lit rim.
      fillShape(top, matteColor(base, -.28));
      fillShape(ring(r * .91, height), matteColor(base, .24));
      fillShape(ring(r * .77, height), matteColor(base, tint + .04));
    } else if (facet) {
      // Broad planar bevels echo the mineral fragments instead of a curved highlight.
      const inner = ring(r * .72, height);
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        fillShape([top[i], top[next], inner[next], inner[i]],
          matteColor(base, tint + .22 * Math.cos(i * TAU / segments + .8)));
      }
      fillShape(inner, matteColor(base, tint + .05));
    } else {
      // A nearly flat dark puck, with a single restrained rim highlight.
      fillShape(top, matteColor(base, tint + .18));
      fillShape(ring(r * .88, height), matteColor(base, tint));
    }
  }

  // =====================================
  // 繪製幾何碎片
  // =====================================

  function fragmentOffsets(p) {
    if (C.shardShape === 'paper') {
      const cos = Math.cos(p.a);
      const sin = Math.sin(p.a);
      return [[-.92, -.4], [.68, -.52], [.91, .35], [-.57, .54]].map(([x, y]) =>
        [p.r * (x * cos - y * sin), p.r * (x * sin + y * cos)]);
    }
    const bead = C.shardShape === 'beads';
    const n = bead ? 10 : C.shardShape === 'chips' ? (p.kind < 2 ? 3 : 5) : p.kind + 3;
    return Array.from({ length: n }, (_, i) => {
      const angle = p.a + i * TAU / n;
      const r = p.r * (bead ? .84 : i % 2 ? .76 : 1);
      return [Math.cos(angle) * r, Math.sin(angle) * r];
    });
  }

  function shard(f, p, x) {
    const points = fragmentOffsets(p).map(([dx, dy]) => pt(f, x + dx, p.v + dy));
    if (C.shardRelief) {
      const offset = p.r * C.shardRelief * .28;
      ctx.save();
      ctx.translate(offset * .6, offset);
      polygon(points);
      ctx.fillStyle = 'rgba(12,31,35,' + C.shardRelief * .39 + ')';
      ctx.fill();
      ctx.restore();
    }
    polygon(points);
    ctx.fillStyle = p.color;
    ctx.fill();

    ctx.strokeStyle = '#17252b45';
    ctx.lineWidth = .65;
    ctx.stroke();
    if (C.shardRelief && (p.marker || p.r > 5)) {
      polygon([points[0], points[1], pt(f, x, p.v)]);
      ctx.fillStyle = 'rgba(255,247,217,' + C.shardRelief * .46 + ')';
      ctx.fill();
    }

    if (p.kind === 3 && C.shardShape === 'mixed') {

      line(
        f,

        [x - p.r * .38, p.v],

        [x + p.r * .38, p.v],

        .7,

        '#f1e8d0aa'
      );
    }
  }

  function resumeOrbit() {
    if (auto || orbitDrag) return;
    orbitYaw = yaw;
    orbitRecovery = C.orbitResumeSeconds * .5;
    if (C.cleaningMode === 'turnover') {
      const distance = Math.abs(angleDelta(yaw, cleaner.cameraYaw));
      orbitRecovery = C.orbitResumeSeconds * mix(.5, 1, distance / Math.PI);
      // Choose the nearest equivalent angle to the moving camera's rejoin point.
      const target = cleanerRoute(elapsed + orbitRecovery).cameraYaw;
      orbitYaw = target + angleDelta(target, yaw);
    }
    orbitStart = elapsed;
    auto = true;
  }

  // =====================================
  // 主畫面渲染
  // =====================================

  let unfolded = false;
  function renderNet() {
    const size = S / 4.35, gap = size * .024;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, S, S);
    ctx.save();
    ctx.translate((S - 4 * size - 3 * gap) / 2, (S - size) / 2);
    const origins = [[1,0], [2,0], [3,0], [0,0], [1,-1], [1,1]];
    const names = ['正面', '右側', '背面', '左側', '上方', '下方'];
    const counts = [0,0,0,0,0,0];
    for (const p of P) counts[Math.floor(p.u / L)]++;
    origins.forEach(([x,y], f) => {
      ctx.save();
      ctx.translate(x * (size + gap), y * (size + gap));
      ctx.fillStyle = C.face;
      ctx.globalAlpha = f < 4 ? 1 : .35;
      ctx.fillRect(0, 0, size, size);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.scale(size/L, size/L);
      ctx.beginPath();
      ctx.rect(0, 0, L, L);
      ctx.clip();
      if (f < 4) {
        for (const p of P) {
          const local = diff(f*L, p.u);
          if (local < -p.r || local > L + p.r) continue;
          ctx.beginPath();
          for (const [dx,dy] of fragmentOffsets(p)) ctx.lineTo(local + dx, p.v + dy);
          ctx.fillStyle = p.color;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(diff(f*L, cleaner.u), cleaner.y, C.discRadius * (cleaner.displayScale ?? 1), 0, TAU);
        ctx.fillStyle = C.person;
        ctx.fill();
      }
      ctx.restore();
      ctx.font = size * .095 + 'px sans-serif';
      ctx.fillStyle = '#10292dd9';
      ctx.fillRect(0, 0, size * .54, size * .15);
      ctx.fillStyle = '#f8ead5';
      ctx.fillText(names[f] + ' ' + counts[f], size * .03, size * .109);
      ctx.restore();
    });
    ctx.restore();
  }

  function render() {

    if (auto) {
      const since = elapsed - orbitStart;
      const progress = orbitRecovery ? clamp(since / orbitRecovery, 0, 1) : 1;
      if (C.cleaningMode === 'turnover') {
        yaw = mix(orbitYaw, cleaner.cameraYaw, ease(progress));
      } else {
        // The initial speed ramp starts at rest and ends at the normal orbit speed.
        const travel = since - orbitRecovery * progress * (1 - progress / 2);
        yaw = (orbitYaw + travel * TAU / C.rotationPeriod) % TAU;
      }
    }

    if (unfolded) renderNet();
    else if (isGlobe) {
      globeRenderer.draw(ctx, C, { yaw, particles: P, cleaner, fragmentOffsets });
    } else {
      renderCube();
    }

    const counts = [0, 0, 0, 0];
    for (const p of P) counts[Math.floor(p.u / L)]++;
    let current = '';
    if (C.cleaningMode === 'alternate') {
      current = cleaner.transition ? '｜跨面行走' : cleaningFace ? '｜清理背面' : '｜清理正面';
    } else if (C.cleaningMode === 'turnover') {
      const labels = { sweep: cleaningFace ? '清理背面' : '清理正面', align: '對準清理面',
        flip: '上下翻半圈', drop: '碎片滑落', travel: '圓盤跨面', appear: '圓盤浮現' };
      current = '｜' + labels[cleaner.stage];
    } else if (cleaner.flip) current = '｜垂直翻轉';
    P5Hub.report(
      '正面 ' + counts[0] + '｜背面 ' + counts[2] +
      '｜總數 ' + P.length + current + '｜' + elapsed.toFixed(1) + ' 秒'
    );
    const { stage, stageDuration, ...cues } = scoreCues(cleaner);
    P5Hub.score(elapsed, 0, stage, stageDuration, cues);
  }

  function scoreCues(disc) {
    const stageDuration = disc.stage === 'flip' ? C.flipSeconds :
      disc.stage === 'align' ? C.alignSeconds : C.dropSeconds;
    return {
      stage: disc.stage,
      stageDuration,
      flipSeconds: C.flipSeconds,
      pushCue: disc.stage !== 'align' && disc.active && disc.strokeProgress >= SWEEP_AUDIO_POINT ?
        disc.face + ':' + disc.stroke : null,
      pushDirection: disc.dir,
      pushAccent: disc.stroke % 3 === 0,
      sweepPeriod: C.sweepTime + C.returnTime,
      pushLoad,
      falling,
      pan: clamp((disc.x / L - .5) * 1.4, -.7, .7),
      echoToFlip: disc.echoToFlip
    };
  }

  function drawSnapshot(target) {
    const preview = ctx;
    ctx = target;
    try {
      renderCube();
    } finally {
      ctx = preview;
    }
  }

  function matteColor(base, amount) {
    const target = amount < 0 ? [23, 37, 42] : [249, 244, 230];
    return `rgb(${base.map((channel, i) => Math.round(mix(channel, target[i], Math.abs(amount))))})`;
  }

  function studioGround(faces) {
    const points = faces.flatMap(face => face.poly);
    const xs = points.map(point => point[0]);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const span = right - left;
    const bottom = Math.max(...points.map(point => point[1]));
    ctx.save();
    ctx.translate((left + right) / 2 + span * .045, Math.min(S - 12, bottom + span * .045));
    ctx.scale(span * .66, span * .11);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, `rgba(5,10,13,${C.studioShadow})`);
    shadow.addColorStop(.48, `rgba(5,10,13,${C.studioShadow * .42})`);
    shadow.addColorStop(1, '#050a0d00');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function studioEdges(faces) {
    const seen = new Set();
    ctx.save();
    ctx.beginPath();
    for (const { poly } of faces) {
      for (let i = 0; i < poly.length; i++) {
        const from = poly[i];
        const to = poly[(i + 1) % poly.length];
        const key = [from.join(','), to.join(',')].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        ctx.moveTo(...from);
        ctx.lineTo(...to);
      }
    }
    ctx.lineWidth = C.studioEdge;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#182b305c';
    ctx.stroke();
    ctx.restore();
  }

  function renderCube() {
    if (frontal) yaw = 0;
    cy = Math.cos(yaw);
    sy = Math.sin(yaw);

    const tiltFactor = frontal ? 0 : revealAt == null ? 1 : ease(clamp((elapsed - revealAt) / C.alignSeconds, 0, 1));
    const tilt = tiltFactor * C.tilt * Math.PI / 180 + cleaner.flip;
    ct = Math.cos(tilt);
    st = Math.sin(tilt);
    const discRadius = C.discRadius * (cleaner.displayScale ?? 1);

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, S, S);

    // 各面的法向量
    const normals = [

      [0, 0, 1],
      [1, 0, 0],
      [0, 0, -1],
      [-1, 0, 0],
      [0, -1, 0],
      [0, 1, 0]
    ];

    // 只繪製目前可見的面
    const faces = normals

      .map((n, f) => ({
        f,
        n: rotate3(n)
      }))

      .filter(o => o.n[2] * CAMERA_DISTANCE > H)

      .sort((a, b) => a.n[2] - b.n[2])
      .map(face => ({ ...face, poly: facePoly(face.f) }));

    const studio = C.studioFinish;
    const tint = parseInt(C.face.slice(1), 16);
    const base = [tint >> 16, (tint >> 8) & 255, tint & 255];
    if (studio) {
      studioGround(faces);
      // Fill the silhouette together so the background cannot leak between faces.
      ctx.beginPath();
      for (const { poly } of faces) tracePolygon(poly);
      ctx.fillStyle = C.face;
      ctx.fill();
    } else {
      const shadow = ctx.createRadialGradient(S / 2, S * .83, 10, S / 2, S * .83, 300);
      shadow.addColorStop(0, '#0005');
      shadow.addColorStop(1, '#0000');
      ctx.fillStyle = shadow;
      ctx.fillRect(0, S * .66, S, S * .34);
    }

    for (const { f, n, poly } of faces) {
      polygon(poly);
      if (studio) {
        const light = .36 * (-.56 * n[0] - .63 * n[1] + .53 * n[2]) - .07;
        const wash = ctx.createLinearGradient(S * .16, S * .14, S * .81, S * .84);
        wash.addColorStop(0, matteColor(base, (light + .085) * C.studioLight));
        wash.addColorStop(1, matteColor(base, (light - .055) * C.studioLight));
        ctx.fillStyle = wash;
        ctx.fill();
      } else {
        ctx.fillStyle = C.face;
        ctx.fill();
        ctx.fillStyle = `rgba(22,35,40,${f === 4 ? .035 : .15 * (1 - n[2])})`;
        ctx.fill();
      }

      ctx.save();
      ctx.clip();

      // 四個相連的側面
      if (f < 4) {

        for (const p of P) {

          let x = p.u - f * L;

          // 處理立方體接縫
          if (x < -L) x += LOOP;

          if (x > LOOP - L) x -= LOOP;

          if (
            x >= -p.r &&
            x <= L + p.r
          ) {
            shard(f, p, x);
          }
        }

        const discX = diff(f * L, cleaner.u);
        if (discRadius > 0 && discX >= -discRadius && discX <= L + discRadius) {
          disc(f, discX, cleaner.y, discRadius, C.person);
        }
      }

      ctx.restore();

      if (!studio) {
        polygon(poly);
        ctx.strokeStyle = '#17252b80';
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }
    }
    if (studio && C.studioEdge > 0) studioEdges(faces);
  }

  const groups = {
    '碎片': [
      ['count', '碎片數', 100, 1400, 10],
      ['minSize', '最小半徑（px）', 2, 12, .5],
      ['maxSize', '最大半徑（px）', 3, 16, .5],
      ['frontShare', '初始正面比例（%）', 0, 100, 1],
      ...(isGlobe ? [] : [
        ['markerSize', '三枚識別礦片半徑（0 關閉）', 0, 16, .5],
        ['shardRelief', '礦片切面與接觸陰影', 0, 1, .05],
        ['discRelief', '圓盤厚度與倒角', 0, 1, .05],
        ['discStyle', '圓盤樣式', [['classic', '原有圓盤'], ['slab', '深青薄片'], ['porcelain', '暖白陶片'], ['ring', '中空環片'], ['facet', '八角礦片']]],
        ['releaseSpread', '翻面滑落時間差', 0, 1, .05]
      ]),
      ['shardShape', '碎片樣式', [['mixed', '混合幾何'], ['paper', '紙屑'], ['beads', '珠粒'], ['chips', '礦片']]],
      ['shardPalette', '碎片色盤', [['classic', '原始'], ['signal', '警示'], ['mineral', '礦物'], ['carbon', '炭灰'], ['plastic', '塑膠'], ['cobalt', '鈷藍碎瓷'], ['moonstone', '銀灰蜜金']]]
    ],
    '清理圓盤': [
      ['discRadius', '圓盤半徑（px）', 7, 45, 1],
      ['ballRadius', '推動半徑（px）', 16, 55, 1],
      ['sweepTime', '向外掃動時間（秒）', .4, 5, .05],
      ['returnTime', '返回時間（秒）', .2, 3, .05],
      ['returnContactRadius', '回程碰撞半徑（0 隨圓盤）', 0, 55, 1],
      ['returnNudge', '回程擠開強度', 0, 1, .05],
      ['sweepWidth', '推動範圍寬度（px）', 35, 180, 5],
      ['pushSpeed', '推動速度（px／秒）', 80, 800, 10],
      ['lanes', '掃動列數', 1, 8, 1],
      ...(isGlobe ? [] : [
        ['turnoverSweepTop', '04P 清掃起點（由上往下）', .28, .64, .01],
        ['turnoverSweepBottom', '04P 清掃下界（由上往下）', .67, .94, .01]
      ])
    ],
    '轉移與碰撞': [
      ['returnShare', '回流比例（%）', 0, 100, 1],
      ['returnSpeed', '回流速度（px／秒）', 0, 140, 1],
      ['transferSpeed', '側面轉移速度（px／秒）', 0, 200, 1],
      ['gravity', '外圍下沉速度（px／秒）', 0, 140, 1],
      ['collisionPasses', '碰撞修正次數', 1, 8, 1]
    ],
    '堆積': [
      ['deposition', '堆積位置', [['floor', '滑向底邊'], ['bands', '散布在表面']]],
      ['depositHeight', '堆積高度（由頂端算）', .42, .92, .01],
      ['depositSpread', '堆積高度分散', 0, .65, .01],
      ['sideRetention', '左右側面保留比例', 0, .55, .01]
    ],
    '週期': [
      ['cleaningMode', '清理方式', [['front', '固定正面'], ['alternate', '滑行換面'], ['flip', '垂直翻轉'],
        ...(isGlobe ? [] : [['turnover', '半圈翻面交班']])]],
      ['cycleSeconds', '每輪清掃（秒）', 5, 90, .5],
      ['travelSeconds', '跨面滑行（秒）', 1, 9, .1],
      ['flipSeconds', '垂直翻轉（秒）', 2, 10, .1],
      ['flipGather', '翻轉時向中段回聚', 0, 5, .1],
      ['flipRecovery', '翻後回聚維持（秒）', .5, 10, .1],
      ['alignSeconds', '翻前對準（秒）', .5, 8, .1],
      ['dropSeconds', '翻後滑落（秒）', 0, 10, .1],
      ...(isGlobe ? [] : [
        ['turnoverArrival', '半圈翻面交班效果', [['glide', '沿面滑行'], ['appear', '落點浮現']]],
        ['turnoverAppearSeconds', '圓盤長大（秒）', .2, 3, .1]
      ])
    ],
    '鏡頭': [
      ['rotationPeriod', '旋轉一圈（秒）', 6, 90, .5],
      ...(isGlobe ? [] : [['turnoverFrontSlowdown', '交班清掃面減速（%）', 0, 70, 5]]),
      ['orbitResumeSeconds', '旋轉接回最長時間（秒）', .3, 2, .05],
      ['tilt', '俯視角度（°）', -40, 15, 1],
      ['zoom', '物件鏡頭倍率', .6, 1.3, .05],
      ['autoRotate', '播放時自動旋轉']
    ],
    '配色': [
      ['bg', '背景'],
      ['face', isGlobe ? '海洋' : '立方體'],
      ['person', '清理圓盤'],
      ...(isGlobe ? [] : [
        ['markerRed', '識別礦片一'],
        ['markerGold', '識別礦片二'],
        ['markerBlue', '識別礦片三']
      ]),
      ...(isGlobe ? [['planetLand', '大陸'], ['planetHalo', '大氣光暈']] : [])
    ],
    ...(isGlobe ? {} : {
      '展品質感': [
        ['studioFinish', '展品光線與邊緣'],
        ['studioLight', '側光明暗對比', 0, 1, .05],
        ['studioShadow', '底影濃度', 0, .8, .05],
        ['studioEdge', '共用邊線寬度（px）', 0, 2, .05]
      ]
    })
  };

  function faceCamera(angle) {
    auto = false;
    if (orbitDrag) orbitDrag.resume = false;
    yaw = angle;
  }

  function viewFace(angle) {
    const inverted = C.cleaningMode === 'turnover' && Math.cos(cleaner.flip) < 0;
    faceCamera(angle + (inverted ? Math.PI : 0));
  }

  // =====================================
  // p5.js 初始化
  // =====================================

  window.setup = () => {

    const c = createCanvas(S, S);

    pixelDensity(1);
    frameRate(60);

    ctx = drawingContext;

    canvas = c.elt;
    if (isGlobe) globeRenderer = P5Hub.createGlobeRenderer(S, L);

    P5Hub.mount({
      customView: () => unfolded,
      explore(action, value) {
        if (action === 'net') unfolded = value;
        if (action === 'close') unfolded = false;
        if (action === 'read') {
          const counts = [0, 0, 0, 0];
          for (const p of P) counts[Math.floor(p.u / L)]++;
          return { counts, total: P.length, face: cleaningFace };
        }
      },
      scene: frontState,
      score: !isGlobe,
      drawSnapshot: isGlobe ? undefined : drawSnapshot,
      scoreAt: seconds => scoreCues(cleanerRoute(seconds)),
      canvas, settings: C, groups, reset,
      compareStep: seconds => { if (seconds > 0) physics(); },
      compareCapture: captureComparisonState,
      compareRestore: restoreComparisonState,
      integers: ['count', 'lanes', 'collisionPasses'],
      validate: () => { C.maxSize = Math.max(C.minSize, C.maxSize); },
      setPaused: value => { paused = value; },
      actions: [
        { id: 'front', label: '看正面', run: () => viewFace(FRONT_YAW) },
        { id: 'back', label: '看背面', run: () => viewFace(Math.PI + FRONT_YAW) },
        { id: 'auto', label: '自動旋轉', run: resumeOrbit }
      ]
    });

    if (frontal) { canvas.style.touchAction = 'pan-y'; return; }
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', event => {
      if (orbitDrag || !event.isPrimary || event.button !== 0) return;
      orbitDrag = { id: event.pointerId, x: event.clientX, resume: auto };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      if (orbitDrag?.id !== event.pointerId || orbitDrag.x === event.clientX) return;
      auto = false;
      yaw += (event.clientX - orbitDrag.x) * .009;
      orbitDrag.x = event.clientX;
    });
    const endOrbitDrag = event => {
      if (!orbitDrag || (event.type !== 'blur' && orbitDrag.id !== event.pointerId)) return;
      const resume = orbitDrag.resume;
      orbitDrag = undefined;
      if (resume) resumeOrbit();
    };
    canvas.addEventListener('pointerup', endOrbitDrag);
    canvas.addEventListener('pointercancel', endOrbitDrag);
    canvas.addEventListener('lostpointercapture', event => {
      if (orbitDrag?.id !== event.pointerId || canvas.hasPointerCapture(event.pointerId)) return;
      if (event.buttons) {
        try {
          canvas.setPointerCapture(event.pointerId);
          if (canvas.hasPointerCapture(event.pointerId)) return;
        } catch {
          // The pointer may have ended before capture loss was delivered.
        }
      }
      endOrbitDrag(event);
    });
    window.addEventListener('blur', endOrbitDrag);
  };

  // =====================================
  // 主動畫
  // =====================================

  window.draw = () => {
    const seconds = Math.min(P5Hub.frameMillis(), 50) / 1000;

    if (!paused) {

      acc += seconds;

      while (acc >= DT) {

        physics();

        acc -= DT;
      }
    }

    render();
    if (frontal && !P5Hub.story && elapsed + 1e-8 >= openingSweepSeconds() && !paused) P5Hub.frontDone();
  };

})();

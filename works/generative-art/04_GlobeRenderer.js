'use strict';

P5Hub.createGlobeRenderer = (size, sideLength) => {
  const TAU = Math.PI * 2;
  const width = 640;
  const height = 320;
  const resolution = 288;
  const center = size / 2;
  const latitudeSpan = Math.PI * .78;
  const circumference = sideLength * 4;
  const sphere = document.createElement('canvas');
  sphere.width = sphere.height = resolution;
  const texture = sphere.getContext('2d');
  const frame = texture.createImageData(resolution, resolution);
  const atlas = new Uint8ClampedArray(width * height * 3);
  const surface = [];
  let dots = [];
  let renderedYaw, renderedTilt;

  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const rgb = hex => hex.slice(1).match(/../g).map(digits => parseInt(digits, 16));

  // Orthographic unit sphere. Precompute the visible hemisphere once.
  for (let y = 0; y < resolution; y++) {
    for (let x = 0; x < resolution; x++) {
      const sx = (2 * x + 1) / resolution - 1;
      const sy = (2 * y + 1) / resolution - 1;
      const distance = sx * sx + sy * sy;
      if (distance >= 1) continue;
      const z = Math.sqrt(1 - distance);
      const lighting = .58 + .52 * Math.max(0, -.4 * sx - .45 * sy + .79 * z);
      surface.push({ x: sx, y: sy, z, lighting, index: (y * resolution + x) * 4 });
    }
  }

  function reset(seed, settings) {
    renderedYaw = renderedTilt = undefined;
    let state = seed >>> 0;
    const rand = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const phases = Array.from({ length: 4 }, () => rand() * TAU);
    dots = Array.from({ length: 170 }, () =>
      [rand() * size, rand() * size, .35 + rand() ** 4 * 1.6, .15 + rand() * .5]
    );
    const sea = rgb(settings.face);
    const land = rgb(settings.planetLand);
    const coast = rgb(settings.planetHalo);
    // Synthetic cartography, with islands, peninsulas and discontinuous polar ice.
    const masses = [
      [.08, .38, .105, .22], [.17, .29, .08, .10], [.10, .62, .056, .15],
      [.37, .52, .072, .19], [.47, .32, .145, .128], [.58, .47, .07, .15],
      [.69, .58, .105, .135], [.80, .30, .07, .13], [.91, .63, .07, .083],
      [.31, .27, .036, .052], [.28, .68, .035, .044], [.82, .63, .036, .041],
      [.72, .44, .03, .062], [.50, .73, .045, .043], [.96, .29, .05, .075]
    ];
    for (let y = 0; y < height; y++) {
      const v = y / height;
      for (let x = 0; x < width; x++) {
        const u = x / width;
        const warpedU = u + .018 * Math.sin(v * 19 + phases[0]) + .008 * Math.sin(u * TAU * 8 + v * 16);
        const warpedV = v + .03 * Math.sin(u * TAU * 3 + phases[1]) + .011 * Math.sin(u * TAU * 7 - v * 23);
        let terrain = -1;
        for (const [mx, my, rx, ry] of masses) {
          const du = ((warpedU - mx + 1.5) % 1) - .5;
          terrain = Math.max(terrain, 1 - (du / rx) ** 2 - ((warpedV - my) / ry) ** 2);
        }
        const textureNoise = Math.sin(u * TAU * 29 + v * 52 + phases[2]) * Math.cos(v * 88 - u * TAU * 13 + phases[3]);
        const shore = terrain + textureNoise * .16;
        const ice = Math.abs(v - .5) > .45 + .012 * Math.sin(u * TAU * 5 + phases[0]);
        const shoreTint = Math.max(0, 1 - Math.abs(shore) * 11) * .42;
        const grid = x % 40 === 0 || y % 32 === 0 ? .12 : 0;
        const grain = ((Math.imul(x + 1, 1103515245) ^ Math.imul(y + 1, 2654435761)) >>> 24) / 255;
        const base = shore > 0 ? land : sea;
        const light = shore > 0 ? .88 + terrain * .15 + grain * .10 : .84 + grain * .15 + v * .14;
        const offset = (y * width + x) * 3;
        for (let k = 0; k < 3; k++) {
          const colored = ice ? mix(land[k], 240, .68) : mix(base[k] * light, coast[k], shoreTint);
          atlas[offset + k] = mix(colored, 228, grid);
        }
      }
    }
  }

  function draw(ctx, settings, { yaw, particles, cleaner, fragmentOffsets }) {
    const radius = size * .335 * settings.zoom;
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const tilt = settings.tilt * Math.PI / 180 + cleaner.flip;
    const st = Math.sin(tilt);
    const ct = Math.cos(tilt);

    ctx.fillStyle = settings.bg;
    ctx.fillRect(0, 0, size, size);
    for (const [x, y, r, alpha] of dots) {
      ctx.fillStyle = 'rgba(226,235,213,' + alpha + ')';
      ctx.fillRect(x, y, r, r);
    }

    const halo = ctx.createRadialGradient(center, center, radius * .90, center, center, radius * 1.14);
    halo.addColorStop(0, settings.planetHalo + '00');
    halo.addColorStop(.44, settings.planetHalo + '65');
    halo.addColorStop(1, settings.planetHalo + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);

    if (yaw !== renderedYaw || tilt !== renderedTilt) {
      for (const p of surface) {
        // Inverse camera rotation maps a screen sample back to longitude and latitude.
        const b = ct * p.z - st * p.y;
        const localY = ct * p.y + st * p.z;
        const longitude = Math.atan2(cy * p.x - sy * b, sy * p.x + cy * b);
        const x = Math.floor(((longitude / TAU + 1.125) % 1) * width);
        const y = clamp(Math.floor((Math.asin(clamp(localY, -1, 1)) / Math.PI + .5) * height), 0, height - 1);
        const at = (y * width + x) * 3;
        frame.data[p.index] = atlas[at] * p.lighting;
        frame.data[p.index + 1] = atlas[at + 1] * p.lighting;
        frame.data[p.index + 2] = atlas[at + 2] * p.lighting;
        frame.data[p.index + 3] = 255;
      }
      texture.putImageData(frame, 0, 0);
      renderedYaw = yaw;
      renderedTilt = tilt;
    }
    ctx.drawImage(sphere, center - radius, center - radius, radius * 2, radius * 2);

    function coordinates(u, v) {
      const longitude = u / circumference * TAU - Math.PI / 4 + yaw;
      const latitude = (v / sideLength - .5) * latitudeSpan;
      const sweep = Math.cos(latitude);
      const x = Math.sin(longitude) * sweep;
      const y = Math.sin(latitude);
      const z = Math.cos(longitude) * sweep;
      return [center + x * radius, center + (ct * y - st * z) * radius, st * y + ct * z];
    }

    function mark(u, v, offsets, fill, stroke) {
      const points = offsets.map(([dx, dy]) => coordinates(u + dx, v + dy));
      ctx.beginPath();
      points.forEach(([x, y], index) => index === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = .7;
        ctx.stroke();
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, TAU);
    ctx.clip();
    for (const p of particles) {
      if (coordinates(p.u, p.v)[2] <= .015) continue;
      mark(p.u, p.v, fragmentOffsets(p), p.color, '#0c14195a');
    }
    const cleanerU = cleaner.u;
    if (coordinates(cleanerU, cleaner.y)[2] > .025) {
      const offsets = Array.from({ length: 32 }, (_, i) => {
        const a = i / 32 * TAU;
        return [Math.cos(a) * settings.discRadius, Math.sin(a) * settings.discRadius];
      });
      mark(cleanerU, cleaner.y, offsets, settings.person, '#17252bc0');
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, TAU);
    ctx.strokeStyle = settings.planetHalo + 'a0';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  return { reset, draw };
};

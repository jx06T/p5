'use strict';

(() => {
  const query = new URLSearchParams(location.search);
  const work = P5HubWorks.find(item =>
    query.has('id') ? item.id === query.get('id') : item.file.split('/').at(-1) === query.get('file')
  );
  const channel = query.get('channel');
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;
  const embedded = parent !== window;
  const stage = document.getElementById('stage');
  const overlay = document.getElementById('pan-surface');
  const loading = document.getElementById('loading');
  const storageKey = work && 'p5-hub:v1:settings:' + work.id;
  const exporting = query.get('export') === '1';
  const steppedExport = exporting && query.get('step') === '1';
  const comparing = steppedExport && query.get('compare') === '1';
  const exhibition = query.get('exhibition') === '1';
  const loopDefaults = { loopMode: 'off', loopHold: 1.2, loopFade: .65 };
  const loopFields = [
    ['loopMode', '循環模式', [['off', '關閉'], ['same', '使用相同種子'], ['new', '每輪更換種子']]],
    ['loopHold', '結束畫面停留（秒）', 0, 10, .1],
    ['loopFade', '淡回底色（秒）', .15, 4, .05]
  ];

  let sketch, defaults, fields, canvas, seed;
  let seedOverride = P5HubParseSeed(query.get('seed'));
  let paused = false;
  let presenting = false;
  let zoom = 100;
  let offsetX = 0;
  let offsetY = 0;
  let drag;
  let touchStart;
  let lastTap = 0;
  let lastReport = -Infinity;
  let loopElapsed = 0;
  let stopAtLoop = false;
  let scoreListening = false;
  let lastScore = -Infinity;
  let lastScoreStage;
  let lastPushCue;
  let lastScoreEvent;
  let previewFrozen = false;
  let frameMillis, scoreState, loopEnded;
  let renderedSeed, exhibitionFade, exhibitionTime;
  let exhibitionAutoSeed = true;
  let exhibitionSnapshotOpen = false;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function notify(kind, data = {}) {
    if (embedded) parent.postMessage({ hub: 'runner', channel, kind, ...data }, target);
  }

  function loadSettings() {
    try {
      return JSON.parse(localStorage.getItem(storageKey)) || {};
    } catch {
      return {};
    }
  }

  function saveSettings() {
    if (exporting || exhibition) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ seed, values: sketch.settings }));
    } catch {
      notify('notice', { text: '瀏覽器目前無法儲存作品設定' });
    }
  }

  function applyValues(values) {
    Object.assign(sketch.settings, P5HubResolveValues(sketch.settings, fields, values, sketch.integers ?? []));
    sketch.validate?.();
  }

  function freshSeed() {
    return Math.floor(Math.random() * 0x100000000);
  }

  function state() {
    return { values: sketch.settings, seed, seedOverride, paused };
  }

  function setPaused(value) {
    if (paused === value) return;
    paused = value;
    sketch.setPaused?.(value);
    notify('pause', { paused });
  }

  function restart(command, values, inputSeed, request) {
    const requestedSeed = P5HubParseSeed(inputSeed);
    switch (command) {
      case 'load-preset':
        Object.assign(sketch.settings, defaults);
        applyValues(values);
        seed = seedOverride ?? requestedSeed ?? seed;
        break;
      case 'defaults':
        Object.assign(sketch.settings, defaults);
        break;
      case 'apply':
        applyValues(values);
        if (requestedSeed !== undefined && requestedSeed !== seed) seed = seedOverride = requestedSeed;
        break;
      case 'new-seed': {
        const nextSeed = freshSeed();
        seed = seedOverride = nextSeed === seed ? (seed + 1) >>> 0 : nextSeed;
        break;
      }
      case 'preset-seed':
        seedOverride = undefined;
        seed = requestedSeed ?? seed;
        break;
    }
    sketch.reset(seed);
    loopElapsed = 0;
    if (request && previewFrozen) {
      frameMillis = 0;
      try { window.redraw?.(); } finally { frameMillis = undefined; }
    }
    setPaused(false);
    notify('settings', { ...state(), command, request });
    saveSettings();
  }

  function applyWithRecovery(data) {
    const previous = { values: { ...sketch.settings }, seed, seedOverride, paused };
    try {
      restart(data.command, data.values, data.seed, data.request);
    } catch (error) {
      console.error(error);
      Object.assign(sketch.settings, previous.values);
      seed = previous.seed;
      seedOverride = previous.seedOverride;
      paused = previous.paused;
      try {
        sketch.reset(seed);
        sketch.setPaused?.(paused);
        loopElapsed = 0;
      } catch (recoveryError) {
        console.error(recoveryError);
        notify('error', { text: '作品無法恢復，請重新載入。' });
      }
      notify(data.command === 'load-preset' ? 'preset-error' : 'apply-error', { request: data.request });
    }
  }

  function layout() {
    if (!canvas) return;
    const { clientWidth, clientHeight } = stage;
    const scale = Math.min(clientWidth / canvas.width, clientHeight / canvas.height) * zoom / 100;
    const width = canvas.width * scale;
    const height = canvas.height * scale;
    const maxX = Math.max(0, (width - clientWidth) / 2);
    const maxY = Math.max(0, (height - clientHeight) / 2);
    offsetX = clamp(offsetX, -maxX, maxX);
    offsetY = clamp(offsetY, -maxY, maxY);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.style.left = (clientWidth - width) / 2 + offsetX + 'px';
    canvas.style.top = (clientHeight - height) / 2 + offsetY + 'px';
  }

  function setZoom(value, resetPan = false) {
    if (Number.isFinite(value)) zoom = clamp(Math.round(value), 20, 500);
    if (resetPan) offsetX = offsetY = 0;
    layout();
  }

  function download() {
    canvas.toBlob(blob => {
      if (!blob) {
        notify('notice', { text: '無法擷取這張畫布' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = work.id + '-' + seed + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }, 'image/png');
  }

  function runCommand(data) {
    if (exporting) {
      if (data.command === 'start-export') {
        stopAtLoop = Boolean(data.stopAtLoop);
        loopElapsed = 0;
        loopEnded = false;
        scoreListening = Boolean(data.audio);
        applyValues(data.values);
        seed = P5HubParseSeed(data.seed) ?? seed;
        sketch.reset(seed);
        sketch.setPaused?.(true);
        if (steppedExport) window.noLoop();
        window.redraw?.();
        requestAnimationFrame(() => requestAnimationFrame(() => notify('export-ready')));
      } else if (data.command === 'resume-export') {
        setPaused(false);
      }
      return;
    }
    switch (data.command) {
      case 'exhibition-auto-seed':
        if (exhibition) {
          exhibitionAutoSeed = Boolean(data.enabled);

          loopElapsed = 0;
        }
        break;
      case 'score-listen':
        scoreListening = Boolean(data.enabled);
        break;
      case 'freeze-preview':
        if (data.enabled && window.isLooping?.()) {
          window.noLoop();
          previewFrozen = true;
        } else if (!data.enabled && previewFrozen) {
          previewFrozen = false;
          window.loop();
        }
        break;
      case 'pause':
        setPaused(!paused);
        break;
      case 'screenshot':
        download();
        break;
      case 'load-preset':
      case 'apply':
        applyWithRecovery(data);
        break;
      case 'new-seed':
      case 'preset-seed':
      case 'defaults':
        restart(data.command, data.values, data.seed);
        break;
      case 'seek':
        if (Number.isFinite(data.value)) sketch.seek?.(clamp(data.value, 0, 1));
        break;
      default:
        sketch.actions?.find(action => action.id === data.command)?.run();
    }
  }

  window.P5Hub = {
    variant: work?.variant,
    exhibition,
    frontOnly: exhibition && query.get('front') === '1',
    story: steppedExport && query.has('story'),
    get finishingExport() { return exporting && stopAtLoop; },
    scene(action, value) {
      if (this.story) return sketch.scene?.(action, value);
    },
    explore(action, value) {
      if (!exhibition || exporting || exhibitionSnapshotOpen) return;
      return sketch?.explore?.(action, value);
    },
    exhibitionSnapshot() {
      if (!exhibition || !canvas || renderedSeed === undefined) return null;
      exhibitionSnapshotOpen = true;
      return {
        canvas, seed: renderedSeed,
        release() {
          exhibitionSnapshotOpen = false;
        },
        paint(ink, x, y, width, height) {
          ink.save();
          try {
            ink.imageSmoothingQuality = 'high';
            if (sketch.customView?.() || !sketch.drawSnapshot || renderedSeed !== seed) {
              ink.drawImage(canvas, x, y, width, height);
              return;
            }
            ink.translate(x, y);
            const scale = width / canvas.width;
            ink.scale(scale, scale);
            sketch.drawSnapshot(ink, scale);
            if (exhibitionFade) {
              ink.globalAlpha = exhibitionFade.alpha;
              ink.fillStyle = exhibitionFade.color;
              ink.fillRect(0, 0, canvas.width, canvas.height);
            }
          } finally {
            ink.restore();
          }
        }
      };
    },
    mount(options) {
      sketch = options;
      const groups = { ...sketch.groups };
      if (sketch.loop) {
        Object.assign(sketch.settings, loopDefaults);
        groups['循環播放'] = loopFields;
      }
      if (sketch.score) {
        sketch.settings.soundtrack = false;
        sketch.settings.liveScore = 0;
        groups['配樂'] = [['soundtrack', '包含作品配樂'], ['liveScore', '畫面連動聲部', 0, 1, .05]];
      }
      defaults = { ...sketch.settings };
      fields = Object.entries(groups).flatMap(([group, specs]) =>
        specs.map(([id, label, min, max, step]) => {
          if (Array.isArray(min)) return { id, label, group, type: 'select', options: min };
          const type = typeof defaults[id] === 'boolean' ? 'checkbox' :
            typeof defaults[id] === 'string' ? 'color' : 'number';
          return { id, label, group, type, min, max, step };
        })
      );
      const presetId = query.get('preset');
      const builtIn = window.P5ArtStyles?.[work.id]?.find(preset => preset.id === presetId);
      const saved = comparing ? {} : builtIn ?? loadSettings();
      seed = seedOverride ?? P5HubParseSeed(saved.seed) ?? freshSeed();
      applyValues(saved.values);
      if (exhibition && sketch.loop) {
        sketch.settings.loopMode = 'new';
      }
      sketch.reset(seed);
      canvas = sketch.canvas;
      canvas.classList.add('hub-canvas');
      if (exhibition && !exporting) canvas.style.touchAction = 'pan-y';
      stage.prepend(canvas);
      loading.hidden = true;
      layout();
      if (exporting) setPaused(true);
      if (this.story) { window.noLoop(); setPaused(false); }
      if (comparing) window.noLoop();
      notify('ready', {
        ...state(), fields, defaults, integers: sketch.integers ?? [], presetId: builtIn?.id,
        width: canvas.width, height: canvas.height,
        actions: sketch.actions?.map(({ id, label, hidden }) => ({ id, label, hidden })) ?? [],
        seek: Boolean(sketch.seek)
      });
      if (!builtIn && seedOverride === undefined) saveSettings();
    },
    frontDone() { notify('front-done'); setPaused(true); },
    pause: setPaused,
    frameMillis: () => frameMillis ?? window.deltaTime,
    cycle(complete, seconds, background) {
      const { loopMode, loopHold, loopFade } = sketch.settings;
      if (this.story || comparing) { loopEnded = complete; return; }
      if (!stopAtLoop && (loopMode === 'off' || exhibition && !exhibitionAutoSeed)) return;
      if (!complete) {
        loopElapsed = 0;
        return;
      }
      if (!paused) loopElapsed += seconds;
      if (stopAtLoop && !paused && loopElapsed >= loopHold) {
        loopEnded = true;
        setPaused(true);
        notify('export-finished');
        return;
      }
      const fade = clamp((loopElapsed - loopHold) / loopFade, 0, 1);
      if (fade > 0) {
        const context = canvas.getContext('2d');
        context.save();
        context.globalAlpha = fade * fade * (3 - 2 * fade);
        if (exhibition) exhibitionFade = { color: background, alpha: context.globalAlpha };
        context.fillStyle = background;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.restore();
      }
      if (loopElapsed < loopHold + loopFade + .25) return;
      loopElapsed = 0;
      if (loopMode === 'new') seed = seedOverride = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      sketch.reset(seed);
      if (loopMode === 'new' && !exporting) {
        notify('settings', { ...state(), command: 'loop-seed' });
        saveSettings();
      }
    },
    settingsChanged(patch) {
      notify('settings', { ...state(), patch });
      saveSettings();
    },
    score(time, progress, stage, stageDuration, cues = {}) {
      if (exhibition) exhibitionTime = time;
      const { pushCue } = cues;
      const liveScore = sketch.settings.liveScore;
      if (steppedExport) {
        scoreState = { time, progress, stage, stageDuration, seed, paused, liveScore, ...cues };
        return;
      }
      if (!scoreListening || !sketch.settings.soundtrack) return;
      const now = performance.now();
      if (stage === lastScoreStage && pushCue === lastPushCue &&
          (!liveScore || lastScoreEvent === cues.event) && now - lastScore < 45) return;
      lastScoreEvent = cues.event;
      lastScoreStage = stage;
      lastPushCue = pushCue;
      lastScore = now;
      notify('score', { time, progress, stage, stageDuration, seed, paused, liveScore, ...cues });
    },
    report(text, progress) {
      if (exhibition) {
        renderedSeed = seed;
        exhibitionFade = undefined;
      }
      if (!embedded || performance.now() - lastReport < 100) return;
      lastReport = performance.now();
      notify('status', { text, progress, time: exhibitionTime });
    }
  };

  if (steppedExport) {
    window.P5HubScoreAt = time => {
      if (!sketch?.scoreAt || !Number.isFinite(time) || time < 0) {
        throw new Error('Invalid time or sketch for soundtrack sampling');
      }
      return { time, progress: 0, seed, paused: false, ...sketch.scoreAt(time) };
    };
    window.P5HubRenderFrame = milliseconds => {
      if (!canvas || !Number.isFinite(milliseconds) || milliseconds < 0 || milliseconds > 50) {
        throw new Error('Invalid frame step');
      }
      frameMillis = milliseconds;
      try {
        window.draw();
        return { score: scoreState, done: loopEnded === true };
      } finally {
        frameMillis = undefined;
      }
    };
  }

  if (comparing) {
    // Each preview advances on the same deterministic clock. Resetting or
    // seeking here never persists any settings or changes the Studio sketch.
    let comparisonFrame = 0;
    let comparisonSettings;
    let comparisonSeed;
    const checkpoints = new Map();
    const fps = 60;

    function resetComparison() {
      Object.assign(sketch.settings, defaults);
      applyValues(comparisonSettings);
      seed = comparisonSeed;
      sketch.reset(seed);
      loopElapsed = 0;
      loopEnded = false;
      comparisonFrame = 0;
      setPaused(false);
      window.noLoop();
      sketch.compareStep?.(0);
    }

    window.P5HubComparison = {
      reset(values, value) {
        if (!canvas || !(sketch.compareSeek || sketch.compareStep)) {
          throw new Error('This sketch has no comparison timeline');
        }
        comparisonSeed = P5HubParseSeed(value);
        if (comparisonSeed === undefined) throw new Error('Invalid comparison seed');
        comparisonSettings = { ...values };
        checkpoints.clear();
        resetComparison();
        if (sketch.compareCapture) checkpoints.set(0, sketch.compareCapture());
      },
      advance(seconds, budget = 8) {
        if (!Number.isFinite(seconds) || seconds < 0 || !comparisonSettings) {
          throw new Error('Invalid comparison time');
        }
        if (sketch.compareSeek) {
          sketch.compareSeek(seconds);
          return { done: true, time: seconds };
        }
        const targetFrame = Math.round(seconds * fps);
        if (sketch.compareRestore) {
          let nearest = 0;
          for (const frame of checkpoints.keys()) {
            if (frame <= targetFrame && frame > nearest) nearest = frame;
          }
          if (targetFrame < comparisonFrame || nearest > comparisonFrame) {
            sketch.compareRestore(checkpoints.get(nearest));
            comparisonFrame = nearest;
          }
        } else if (targetFrame < comparisonFrame) resetComparison();
        // Yield between short batches when a user scrubs a stateful animation.
        const deadline = performance.now() + clamp(budget, 4, 40);
        let steps = 0;
        while (comparisonFrame < targetFrame && (steps === 0 || performance.now() < deadline) && steps < 120) {
          sketch.compareStep(1 / fps);
          comparisonFrame++;
          if (sketch.compareCapture && comparisonFrame % (2 * fps) === 0 && !checkpoints.has(comparisonFrame)) {
            checkpoints.set(comparisonFrame, sketch.compareCapture());
          }
          steps++;
        }
        return { done: comparisonFrame === targetFrame, time: comparisonFrame / fps };
      },
      draw() {
        return window.P5HubRenderFrame(0);
      }
    };
  }

  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== origin ||
        event.data?.hub !== 'shell' || event.data.channel !== channel) return;
    const data = event.data;
    if (data.kind === 'preview') {
      presenting = Boolean(data.presenting);
      overlay.hidden = !data.pan || presenting;
      if (overlay.hidden) drag = undefined;
      setZoom(data.zoom, data.resetPan);
    } else if (data.kind === 'command' && canvas) {
      runCommand(data);
    }
  });

  window.addEventListener('keydown', event => {
    const command = P5HubKey(event);
    if (!command || !canvas) return;
    event.preventDefault();
    if (embedded) notify('shortcut', { command });
    else if (command === 'fit') setZoom(100, true);
    else if (command === 'zoom-in' || command === 'zoom-out') {
      setZoom(zoom + (command === 'zoom-in' ? 10 : -10));
    } else runCommand({ command });
  });

  stage.addEventListener('wheel', event => {
    event.preventDefault();
    if (presenting || !canvas || !event.deltaY) return;
    setZoom(zoom + (event.deltaY < 0 ? 10 : -10));
    notify('zoom', { value: zoom });
  }, { passive: false });

  overlay.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    event.stopPropagation();
    overlay.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  overlay.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    event.stopPropagation();
    offsetX += event.clientX - drag.x;
    offsetY += event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    layout();
  });
  overlay.addEventListener('lostpointercapture', () => { drag = undefined; });
  overlay.addEventListener('pointerup', event => event.stopPropagation());

  stage.addEventListener('pointerdown', event => {
    if (presenting && event.pointerType === 'touch' && event.isPrimary) {
      touchStart = { x: event.clientX, y: event.clientY, time: performance.now() };
    }
  });
  stage.addEventListener('pointerup', event => {
    if (!presenting || event.pointerType !== 'touch' || !touchStart) return;
    const now = performance.now();
    const start = touchStart;
    const tap = now - start.time < 350 &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) < 15;
    touchStart = undefined;
    if (exhibition && !exporting && canvas.style.touchAction !== 'none' && Math.abs(event.clientX - start.x) > 54 &&
        Math.abs(event.clientY - start.y) < Math.abs(event.clientX - start.x) * .6) {
      notify('shortcut', { command: event.clientX < start.x ? 'step-forward' : 'step-back' });
      lastTap = 0;
      return;
    }
    if (!tap) return;
    if (lastTap && now - lastTap < 420) notify('shortcut', { command: 'escape' });
    lastTap = now;
  });

  new ResizeObserver(layout).observe(stage);

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => reject(new Error(src));
      document.head.append(script);
    });
  }

  window.addEventListener('load', async () => {
    try {
      if (!work) {
        loading.textContent = '找不到指定的作品';
        notify('error', { text: loading.textContent });
        return;
      }
      document.title = work.title;
      await loadScript('libraries/p5.min.js');
      if (work.sound) await loadScript('libraries/p5.sound.min.js');
      for (const dependency of work.dependencies ?? []) await loadScript(dependency);
      await loadScript(work.file);
      if (exhibition && embedded && !exporting) {
        let lastMove = 0;
        const wake = () => {
          if (performance.now() - lastMove < 160) return;
          lastMove = performance.now();
          notify('activity');
        };
        window.addEventListener('pointermove', wake);
        window.addEventListener('pointerdown', wake);
      }
      if (exhibition) {
        const draw = window.draw;
        window.draw = () => {
          if (!exhibitionSnapshotOpen) draw();
        };
      }
      new window.p5();
      setTimeout(() => {
        if (!canvas) {
          loading.textContent = '作品未能初始化畫布';
          notify('error', { text: loading.textContent });
        }
      }, 5000);
    } catch (error) {
      console.error(error);
      loading.textContent = '載入作品時發生錯誤';
      notify('error', { text: loading.textContent });
    }
  }, { once: true });
})();

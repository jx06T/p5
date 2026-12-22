'use strict';

// A comparison owns its own isolated, stepped sketch instances and clock.
window.P5HubCompare = stage => {
  const $ = id => stage.querySelector('#' + id);
  const rail = $('compare-preview-rail');
  const empty = $('compare-preview-empty');
  const panel = $('compare-animations');
  const status = $('compare-preview-status');
  const seek = $('compare-progress');
  const position = $('compare-position');
  const seedInput = $('compare-seed');
  const clock = $('compare-clock');
  const spanInput = $('compare-span');
  const play = $('compare-play');
  const maxCards = 4;
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const cards = new Map();
  let session, entries = [], page = 0, frame = 0, frameIsTimeout = false;
  let seed, playing, committed, goal, needsDraw, lastTick, suspended = false, selectedKey = 'current';

  function schedule() {
    if (!session || !entries.length || stage.hidden || suspended || document.hidden || frame) return;
    frameIsTimeout = !playing && needsDraw;
    frame = frameIsTimeout ? setTimeout(() => tick(performance.now()), 0) : requestAnimationFrame(tick);
  }

  function reflectPlaying() {
    play.textContent = playing ? '暫停' : '播放';
    play.setAttribute('aria-pressed', Boolean(playing));
    session?.playingChanged?.(Boolean(playing));
  }

  function durationFor(entry) {
    const duration = entry?.values.duration;
    return Number.isFinite(duration) && duration > 0 ? duration : undefined;
  }

  function timelineLength() {
    return clock.value === 'progress' ? durationFor(entries[0]) ?? session?.duration ?? 95 :
      Math.min(180, Math.max(1, Number(spanInput.value) || 95));
  }

  function secondsAt(entry, progress) {
    return progress * (clock.value === 'progress' ? durationFor(entry) ?? timelineLength() : timelineLength());
  }

  function reflectPosition(progress) {
    seek.value = Math.round(progress * 1000);
    position.textContent = clock.value === 'progress' ? (progress * 100).toFixed(1) + '%' :
      (progress * timelineLength()).toFixed(1) + ' 秒';
  }

  function setTarget(progress) {
    goal = Math.min(1, Math.max(0, progress));
    needsDraw = true;
    lastTick = undefined;
    reflectPosition(goal);
    status.textContent = entries.length ? '正在同步到 ' + (goal * 100).toFixed(1) + '%…' : '';
    schedule();
  }

  function removeCard(card) {
    clearTimeout(card.timeout);
    card.element.remove();
  }

  function errorCard(card, message) {
    clearTimeout(card.timeout);
    card.failed = true;
    card.loading.hidden = false;
    card.loading.textContent = message;
    card.iframe.remove();
    needsDraw = true;
    schedule();
  }

  function initializeCard(card) {
    if (!card.ready || card.failed) return true;
    try {
      card.api.reset(card.entry.values, seed);
      card.loading.textContent = '正在同步…';
      card.loading.hidden = false;
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  }

  function makeCard(entry) {
    const element = document.createElement('figure');
    element.className = 'compare-preview-card';
    element.dataset.key = entry.key;
    element.toggleAttribute('data-current', entry.key === 'current');
    element.tabIndex = 0;
    element.setAttribute('role', 'button');
    element.setAttribute('aria-label', '編輯 ' + entry.name);
    element.addEventListener('click', () => select(entry.key));
    element.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      event.stopPropagation();
      select(entry.key);
    });
    const image = document.createElement('div');
    image.className = 'compare-preview-image';
    const iframe = document.createElement('iframe');
    iframe.title = entry.name + '的同步動畫';
    iframe.tabIndex = -1;
    const loading = document.createElement('div');
    loading.className = 'compare-preview-loading';
    loading.textContent = '載入動畫中…';
    const caption = document.createElement('figcaption');
    const label = document.createElement('strong');
    label.textContent = entry.name;
    const time = document.createElement('span');
    time.className = 'compare-preview-time';
    time.textContent = '—';
    caption.append(label, time);
    image.append(iframe, loading);
    element.append(image, caption);
    const channel = 'compare-' + crypto.getRandomValues(new Uint32Array(2)).join('-');
    const card = { entry, element, iframe, loading, time, channel, signature: JSON.stringify(entry.values) };
    cards.set(entry.key, card);
    const query = new URLSearchParams({ id: session.id, seed, channel, export: '1', step: '1', compare: '1' });
    iframe.src = 'template.html?' + query;
    card.timeout = setTimeout(() => {
      if (!card.ready && cards.get(entry.key) === card) errorCard(card, '動畫載入逾時');
    }, 25000);
    return card;
  }

  function reconcile() {
    if (!session) return;
    const current = entries.find(entry => entry.key === 'current');
    const others = entries.filter(entry => entry.key !== 'current');
    const pageSize = maxCards - Number(Boolean(current));
    const pageCount = Math.max(1, Math.ceil(others.length / pageSize));
    page = Math.min(pageCount - 1, Math.max(0, page));
    const displayed = others.slice(page * pageSize, (page + 1) * pageSize);
    if (current) displayed.unshift(current);
    empty.hidden = Boolean(displayed.length);
    rail.hidden = !displayed.length;
    play.disabled = $('compare-restart').disabled = seek.disabled = !displayed.length;
    rail.dataset.count = displayed.length;
    rail.style.setProperty('--compare-columns', displayed.length <= 1 ? 1 : 2);
    rail.style.setProperty('--compare-rows', Math.max(1, Math.ceil(displayed.length / 2)));
    const keys = new Set(displayed.map(entry => entry.key));
    let changed = false;
    for (const [key, card] of cards) {
      if (!keys.has(key)) {
        removeCard(card);
        cards.delete(key);
        changed = true;
      }
    }
    displayed.forEach((entry, index) => {
      let card = cards.get(entry.key);
      if (!card) {
        card = makeCard(entry);
        changed = true;
      } else if (card.failed || card.signature !== JSON.stringify(entry.values)) {
        card.entry = entry;
        card.signature = JSON.stringify(entry.values);
        if (card.failed || !initializeCard(card)) {
          removeCard(card);
          card = makeCard(entry);
        }
        changed = true;
      }
      if (rail.children[index] !== card.element) {
        // Reparenting a live iframe can reload its document. Mount a new
        // runner when a card moves, so the comparison never uses an old API.
        if (card.element.parentNode === rail) {
          removeCard(card);
          card = makeCard(entry);
          changed = true;
        }
        rail.insertBefore(card.element, rail.children[index] ?? null);
      }
    });
    $('compare-preview-pages').hidden = pageCount <= 1;
    $('compare-preview-page').textContent = (page + 1) + ' / ' + pageCount;
    $('compare-preview-prev').disabled = page === 0;
    $('compare-preview-next').disabled = page === pageCount - 1;
    if (!keys.has(selectedKey)) {
      if (displayed.length) select(displayed[0].key);
      else selectedKey = undefined;
    }
    else reflectSelection();
    if (!displayed.length) status.textContent = '';
    if (changed) {
      needsDraw = true;
      lastTick = undefined;
      schedule();
    }
  }

  function tick(now) {
    frame = 0;
    if (!session || !entries.length || stage.hidden || suspended || document.hidden) return;
    const visible = [...cards.values()];
    if (visible.some(card => !card.ready && !card.failed)) {
      status.textContent = '正在載入動畫，載入完成後會同步播放。';
      lastTick = undefined;
      return;
    }
    if (playing && !needsDraw) {
      if (lastTick !== undefined && now - lastTick < 1000 / 30) {
        schedule();
        return;
      }
      const seconds = lastTick === undefined ? 1 / 30 : Math.min(.1, (now - lastTick) / 1000);
      lastTick = now;
      goal = Math.min(1, committed + seconds / timelineLength());
      needsDraw = true;
    }
    if (needsDraw) {
      let caughtUp = true;
      let synchronized = 1;
      const budget = playing ? 8 : 40 / Math.max(1, visible.length);
      for (const card of visible) {
        if (card.failed) continue;
        try {
          const target = secondsAt(card.entry, goal);
          const result = card.api.advance(target, budget);
          if (!result.done) {
            caughtUp = false;
            synchronized = Math.min(synchronized, target > 0 ? result.time / target : 1);
          }
        } catch (error) {
          console.error(error);
          errorCard(card, '動畫同步失敗');
        }
      }
      if (!caughtUp) {
        status.textContent = '正在同步到 ' + (goal * 100).toFixed(1) + '% · 已計算 ' + Math.round(synchronized * 100) + '%';
        lastTick = undefined;
        schedule();
        return;
      }
      // All simulations reach the requested position before any canvas is drawn.
      for (const card of visible) {
        if (card.failed) continue;
        try {
          const result = card.api.draw();
          const seconds = result.score?.time ?? secondsAt(card.entry, goal);
          const length = durationFor(card.entry);
          card.time.textContent = seconds.toFixed(2) + ' 秒' + (length ? ' / ' + length + ' 秒' : '');
          card.loading.hidden = true;
        } catch (error) {
          console.error(error);
          errorCard(card, '動畫繪製失敗');
        }
      }
      committed = goal;
      reflectPosition(committed);
      needsDraw = false;
    }
    status.textContent = visible.some(card => card.failed) ? '部分預覽未能載入，可修改設定、換種子或重新勾選預設再試。' :
      (entries.length > maxCards ? '每頁 4 個動畫，切換頁面會保留共同進度。' :
        '所有動畫共用種子與進度，預覽為靜音。表格保留各預設的原始種子。');
    if (committed >= 1 && playing) {
      playing = false;
      reflectPlaying();
    }
    if (playing || needsDraw) schedule();
  }

  function changeSeed(value) {
    const parsed = P5HubParseSeed(value);
    if (parsed === undefined) {
      seedInput.value = seed;
      return;
    }
    seed = parsed;
    seedInput.value = String(seed);
    session?.seedChanged?.(seed);
    for (const card of [...cards.values()]) {
      if (card.failed || !initializeCard(card)) {
        removeCard(card);
        makeCard(card.entry);
      }
    }
    reconcile();
    setTarget(goal);
  }

  function reflectSelection() {
    for (const card of cards.values()) card.element.setAttribute('aria-pressed', card.entry.key === selectedKey);
  }

  function select(key) {
    if (!session || !cards.has(key)) return;
    selectedKey = key;
    reflectSelection();
    session.selected?.(key);
  }

  function suspend(value, message = '影片錄製期間暫停比較預覽。') {
    suspended = Boolean(value);
    if (suspended) {
      if (frameIsTimeout) clearTimeout(frame);
      else cancelAnimationFrame(frame);
      frame = 0;
      status.textContent = message;
    } else {
      lastTick = undefined;
      needsDraw = true;
      schedule();
    }
  }

  function screenshot() {
    const card = cards.get(selectedKey);
    const canvas = card?.iframe.contentDocument?.querySelector('.hub-canvas');
    if (!canvas || !card.ready || card.failed) return;
    const filename = session.id + '-' + seed + '.png';
    canvas.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    }, 'image/png');
  }

  function close() {
    if (frameIsTimeout) clearTimeout(frame);
    else cancelAnimationFrame(frame);
    frame = 0;
    for (const card of cards.values()) removeCard(card);
    cards.clear();
    session = undefined;
    entries = [];
    suspended = false;
    panel.hidden = true;
  }

  window.addEventListener('message', event => {
    const data = event.data;
    if (!session || event.origin !== origin || data?.hub !== 'runner') return;
    const card = [...cards.values()].find(item => item.channel === data.channel && item.iframe.contentWindow === event.source);
    if (!card || card.failed) return;
    if (data.kind === 'ready') {
      clearTimeout(card.timeout);
      card.api = card.iframe.contentWindow.P5HubComparison;
      card.ready = true;
      if (!initializeCard(card)) errorCard(card, '動畫無法載入');
      needsDraw = true;
      schedule();
    } else if (data.kind === 'error') {
      errorCard(card, data.text || '動畫無法載入');
    }
  });

  seedInput.addEventListener('change', () => changeSeed(seedInput.value));
  $('compare-random').onclick = () => changeSeed(crypto.getRandomValues(new Uint32Array(1))[0]);
  seek.addEventListener('input', () => {
    playing = false;
    reflectPlaying();
    setTarget(seek.valueAsNumber / 1000);
  });
  function togglePlay() {
    if (!session || !entries.length || suspended) return;
    if (goal >= 1 && !playing) setTarget(0);
    playing = !playing;
    lastTick = undefined;
    reflectPlaying();
    schedule();
  }
  play.onclick = togglePlay;
  $('compare-restart').onclick = () => {
    playing = true;
    reflectPlaying();
    setTarget(0);
  };
  clock.onchange = () => {
    $('compare-span-wrap').hidden = clock.value !== 'time';
    setTarget(goal);
  };
  spanInput.onchange = () => {
    spanInput.value = Math.round(Math.min(180, Math.max(1, Number(spanInput.value) || 95)));
    setTarget(goal);
  };
  $('compare-preview-prev').onclick = () => { page--; reconcile(); };
  $('compare-preview-next').onclick = () => { page++; reconcile(); };
  document.addEventListener('visibilitychange', () => {
    lastTick = undefined;
    if (!document.hidden) schedule();
  });

  return {
    open(options) {
      close();
      $('compare-preview-unavailable').hidden = options.supported;
      if (!options.supported) return;
      session = options;
      entries = options.entries;
      seed = options.seed;
      seedInput.value = String(seed);
      selectedKey = entries[0]?.key;
      page = 0;
      committed = goal = 0;
      const finite = Number.isFinite(options.duration) && options.duration > 0;
      clock.value = finite ? 'progress' : 'time';
      clock.disabled = !finite;
      const durations = entries.map(durationFor).filter(Number.isFinite);
      spanInput.value = finite ? Math.min(180, Math.ceil(Math.max(options.duration, ...durations) + (options.id === 'shape-of-popularity' ? 10 : 3))) : 95;
      $('compare-span-wrap').hidden = finite;
      panel.hidden = false;
      status.textContent = '正在載入動畫…';
      playing = true;
      needsDraw = true;
      lastTick = undefined;
      reflectPlaying();
      reflectPosition(0);
      reconcile();
    },
    update(nextEntries) {
      if (!session) return;
      entries = nextEntries;
      reconcile();
    },
    select,
    changeSeed,
    togglePlay,
    screenshot,
    suspend,
    getSeed: () => seed,
    close
  };
};

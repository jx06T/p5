'use strict';

(() => {
  const initial = new URLSearchParams(location.search);
  const $ = id => document.getElementById(id);
  const viewer = $('viewer');
  const workSelect = $('work');
  const form = $('settings');
  const fields = $('fields');
  const category = $('category');
  const presetForm = $('presets');
  const presetToggle = $('preset-toggle');
  const presetName = $('preset-name');
  const presetList = $('preset-list');
  const presetFeedback = $('preset-feedback');
  const presetSave = $('preset-save');
  const presetCopy = $('preset-copy');
  const presetExport = $('preset-export');

  let work;
  let channel;
  let meta;
  let draft;
  let viewPresets = false;
  let presetGroups = [];
  let presetPage = 0;
  let activePreset;
  let seedOverride;
  let loadingPreset;
  let queuedPreset;
  let presetFrame = 0;
  let pages = [];
  let page = 0;
  let pageSize = 0;
  let zoom = 100;
  let pan = false;
  let audioContext, score, scoreLoading;
  let scoreWanted = false;
  let recording = false;
  let presenting = initial.get('present') === '1';
  let panelOpen = matchMedia('(min-width: 701px) and (min-height: 320px)').matches;
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;

  function send(kind, payload) {
    viewer.contentWindow.postMessage({ hub: 'shell', channel, kind, ...payload }, target);
  }

  function command(id, payload = {}) {
    if (meta) send('command', { command: id, ...payload });
  }

  function syncScore() {
    const available = Boolean(meta?.values.soundtrack);
    const playing = available && scoreWanted && !recording;
    $('soundtrack').hidden = !available;
    $('soundtrack').setAttribute('aria-pressed', playing);
    if (!playing) {
      scoreLoading = undefined;
      score?.close();
      score = undefined;
      command('score-listen', { enabled: false });
      return;
    }
    if (score || scoreLoading) return;
    const id = work.id;
    const request = scoreLoading = P5HubScore.prepare(audioContext, id);
    request.catch(error => {
      if (request === scoreLoading) $('notice').textContent = '配樂檔未能載入，暫以即時音色播放。';
      console.error(error);
      return null;
    }).then(reference => {
      if (request !== scoreLoading) return;
      scoreLoading = undefined;
      score = P5HubScore.create(audioContext, audioContext.destination, id, .68, reference);
      command('score-listen', { enabled: Boolean(score) });
    });
  }

  function syncPreview(resetPan = false) {
    $('zoom').value = zoom;
    $('pan').setAttribute('aria-pressed', pan);
    send('preview', { zoom, pan, presenting, resetPan });
  }

  function setZoom(input, resetPan = false) {
    zoom = Number.isFinite(input) ? Math.max(20, Math.min(500, Math.round(input))) : zoom;
    syncPreview(resetPan);
    try {
      localStorage.setItem('p5-hub:v1:zoom:' + work.id, String(zoom));
    } catch {
      // Preview still works in sessions where storage is unavailable.
    }
  }

  function showPanel() {
    $('panel').hidden = !panelOpen || presenting;
    $('parameters').setAttribute('aria-expanded', panelOpen && !presenting);
  }

  function showPresets(visible) {
    presetToggle.hidden = !meta?.fields.length;
    presetToggle.textContent = visible ? '返回參數' : '參數預設';
    presetToggle.setAttribute('aria-expanded', visible);
    presetForm.hidden = !visible;
    form.hidden = visible || !meta?.fields.length;
  }

  function presetPrefix() {
    return 'p5-hub:v1:presets:' + work.id + ':';
  }

  function builtInPresets() {
    return window.P5ArtStyles?.[work.id] ?? [];
  }

  function findBuiltInPreset(id) {
    return builtInPresets().find(preset => preset.id === id?.toUpperCase());
  }

  function updateLocation() {
    const current = new URL(location.href);
    current.searchParams.set('work', work.id);
    if (activePreset?.id) current.searchParams.set('preset', activePreset.id);
    else current.searchParams.delete('preset');
    if (seedOverride !== undefined) current.searchParams.set('seed', seedOverride);
    else current.searchParams.delete('seed');
    if (presenting) current.searchParams.set('present', '1');
    else current.searchParams.delete('present');
    if (current.href === location.href) return;
    try {
      history.replaceState(history.state, '', current.href);
    } catch {
      // A local file URL may disallow history updates.
    }
  }

  function syncPresetButtons() {
    const pending = queuedPreset ?? loadingPreset;
    presetSave.disabled = presetCopy.disabled = Boolean(pending);
    for (const button of presetList.querySelectorAll('button')) {
      const key = button.dataset.preset;
      button.setAttribute('aria-pressed', activePreset?.key === key);
      button.toggleAttribute('data-pending', pending?.key === key);
    }
  }

  function announcePreset() {
    const pending = queuedPreset ?? loadingPreset;
    presetFeedback.textContent = pending ? '正在套用「' + pending.name + '」…' :
      activePreset?.description || (activePreset ? '已套用「' + activePreset.name + '」。' : '點選預設即可重播。');
  }

  function showPresetPage(change = 0, reveal = '') {
    if (!presetList.clientHeight) return;
    const focused = presetList.contains(document.activeElement) ? document.activeElement.dataset.preset : '';
    const layout = getComputedStyle(presetList);
    const rowHeight = parseFloat(layout.getPropertyValue('--option-height'));
    const rowGap = parseFloat(layout.getPropertyValue('--option-gap'));
    const heading = parseFloat(layout.getPropertyValue('--heading-height'));
    const sectionGap = parseFloat(layout.getPropertyValue('--section-gap'));
    const height = presetList.clientHeight;
    const pages = [[]];
    let used = 0;
    for (const { label, presets } of presetGroups) {
      for (let i = 0; i < presets.length; i += 2) {
        let page = pages.at(-1);
        const row = presets.slice(i, i + 2);
        const sameGroup = page.at(-1)?.label === label;
        const extra = sameGroup ? rowGap : heading + (page.length ? sectionGap : 0);
        if (used && used + rowHeight + extra > height) {
          page = [];
          pages.push(page);
          used = 0;
        }
        const last = page.at(-1);
        if (last?.label === label) {
          last.presets.push(...row);
          used += rowHeight + rowGap;
        } else {
          used += rowHeight + heading + (page.length ? sectionGap : 0);
          page.push({ label, presets: row });
        }
      }
    }
    if (reveal) {
      const index = pages.findIndex(page => page.some(group => group.presets.some(preset => preset.key === reveal)));
      if (index >= 0) presetPage = index;
    }
    presetPage = Math.min(pages.length - 1, Math.max(0, presetPage + change));
    const displayed = pages[presetPage].map(({ label, presets }) => {
      const group = document.createElement('section');
      group.className = 'preset-group';
      group.setAttribute('aria-label', label);
      const title = document.createElement('h2');
      title.textContent = label;
      const buttons = document.createElement('div');
      buttons.className = 'preset-buttons';
      for (const preset of presets) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'preset-option';
        button.textContent = preset.name;
        button.title = preset.description ? preset.name + ' — ' + preset.description : preset.name;
        button.dataset.preset = preset.key;
        button.addEventListener('click', () => loadPreset(preset));
        buttons.append(button);
      }
      group.append(title, buttons);
      return group;
    });
    if (!displayed.length) {
      const empty = document.createElement('p');
      empty.className = 'preset-empty';
      empty.textContent = '尚未儲存參數預設。';
      displayed.push(empty);
    }
    presetList.replaceChildren(...displayed);
    $('preset-pages').hidden = pages.length <= 1;
    $('preset-page-number').textContent = (presetPage + 1) + ' / ' + pages.length;
    $('preset-prev').disabled = presetPage === 0;
    $('preset-next').disabled = presetPage === pages.length - 1;
    syncPresetButtons();
    if (focused) [...presetList.querySelectorAll('button')].find(button => button.dataset.preset === focused)?.focus({ preventScroll: true });
  }

  function refreshPresets(reveal) {
    const prefix = presetPrefix();
    let names = [];
    try {
      names = Object.keys(localStorage)
        .filter(key => key.startsWith(prefix))
        .map(key => key.slice(prefix.length))
        .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
    } catch {
      presetFeedback.textContent = '目前無法讀取瀏覽器中的參數預設。';
    }
    presetGroups = [
      { label: '內建風格', presets: builtInPresets() },
      { label: '我的預設', presets: names.map(name => ({ name, key: 'saved:' + name })) }
    ];
    showPresetPage(0, reveal);
  }

  function schedulePreset() {
    if (!queuedPreset || loadingPreset || presetFrame) return;
    // Merge quick selections before rebuilding. Only one restart is sent at a time.
    presetFrame = requestAnimationFrame(() => {
      presetFrame = 0;
      loadingPreset = queuedPreset;
      queuedPreset = undefined;
      command('load-preset', { values: loadingPreset.values, seed: loadingPreset.seed });
    });
  }

  function readPresetDraft() {
    if (!meta || loadingPreset || queuedPreset) return;
    const seedInput = $('seed');
    if (!seedInput.validity.valid) {
      presetFeedback.textContent = '種子需為 0 至 4294967295 的整數，請返回參數修正。';
      return;
    }
    return {
      name: presetName.value.trim().normalize('NFC'),
      seed: seedInput.value ? seedInput.valueAsNumber : meta.seed,
      values: draft
    };
  }

  function savePreset(event) {
    event.preventDefault();
    const settings = readPresetDraft();
    if (!settings) return;
    const { name, seed, values } = settings;
    if (!name) {
      presetFeedback.textContent = '請輸入預設名稱。';
      return;
    }
    const key = presetPrefix() + name;
    try {
      if (localStorage.getItem(key) !== null) {
        presetFeedback.textContent = '已有同名的參數預設，請換個名稱。';
        return;
      }
      localStorage.setItem(key, JSON.stringify({ values, seed }));
    } catch {
      presetFeedback.textContent = '儲存失敗，瀏覽器目前無法寫入參數預設。';
      return;
    }
    presetName.value = '';
    presetFeedback.textContent = '已儲存「' + name + '」。';
    refreshPresets('saved:' + name);
  }

  async function copyPreset() {
    const settings = readPresetDraft();
    if (!settings) return;
    const { name, seed, values } = settings;
    const text = JSON.stringify({
      format: 'p5-hub-preset',
      version: 1,
      work: work.id,
      name: name || (activePreset?.key.startsWith('saved:') ? activePreset.name : '自訂預設'),
      seed,
      values
    }, null, 2);
    const requestedChannel = channel;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      if (requestedChannel !== channel) return;
      const field = $('preset-export-text');
      field.value = text;
      presetExport.showModal();
      field.focus();
      field.select();
      return;
    }
    if (requestedChannel === channel) presetFeedback.textContent = '已複製預設文字。';
  }

  function loadPreset(preset) {
    if (!meta) return;
    if (!queuedPreset && loadingPreset?.key === preset.key) return;
    let saved = preset;
    if (preset.key.startsWith('saved:')) {
      try {
        saved = JSON.parse(localStorage.getItem(presetPrefix() + preset.name));
      } catch {
        presetFeedback.textContent = '無法讀取這組參數預設。';
        return;
      }
    }
    if (!saved?.values || !Number.isInteger(saved.seed)) {
      presetFeedback.textContent = '找不到可載入的設定。';
      return;
    }
    queuedPreset = { ...preset, values: saved.values, seed: saved.seed };
    announcePreset();
    syncPresetButtons();
    schedulePreset();
  }

  function setPresentation(value) {
    presenting = value;
    if (presenting) pan = false;
    document.body.classList.toggle('presenting', presenting);
    showPanel();
    syncPreview();
    updateLocation();
    if (presenting) viewer.focus();
    else $('present').focus();
  }

  function updatePause(value) {
    $('pause').textContent = value ? '繼續' : '暫停';
    $('pause').setAttribute('aria-pressed', value);
  }

  function selectWork(id, presetId, requestedSeed) {
    score?.close();
    score = scoreLoading = undefined;
    work = P5HubWorks.find(item => item.id === id) ?? P5HubWorks[0];
    activePreset = findBuiltInPreset(presetId);
    seedOverride = P5HubParseSeed(requestedSeed);
    workSelect.value = work.id;
    channel = String(performance.now());
    meta = draft = undefined;
    pan = false;
    zoom = 100;
    try {
      const saved = Number(localStorage.getItem('p5-hub:v1:zoom:' + work.id));
      if (saved >= 20 && saved <= 500) zoom = saved;
    } catch {
      // Use fit-to-window when there is no stored preference.
    }
    $('pause').disabled = $('screenshot').disabled = true;
    $('video').disabled = true;
    $('soundtrack').hidden = true;
    $('work-title').textContent = work.title;
    $('status').textContent = '載入作品中…';
    $('notice').textContent = '';
    $('actions').replaceChildren();
    $('progress-wrap').hidden = true;
    presetName.value = '';
    presetFeedback.textContent = '';
    loadingPreset = queuedPreset = undefined;
    presetGroups = [];
    presetPage = 0;
    cancelAnimationFrame(presetFrame);
    presetFrame = 0;
    showPresets(false);
    updatePause(false);
    viewer.title = work.title + '｜作品預覽';
    const previewParams = new URLSearchParams({ id: work.id, channel });
    if (activePreset) previewParams.set('preset', activePreset.id);
    if (seedOverride !== undefined) previewParams.set('seed', seedOverride);
    viewer.src = 'template.html?' + previewParams;
    updateLocation();
  }

  function showFields() {
    const group = category.value;
    pages = [];
    const inGroup = meta.fields.filter(field => field.group === group);
    for (let i = 0; i < inGroup.length; i += pageSize) pages.push(inGroup.slice(i, i + pageSize));
    page = Math.min(page, pages.length - 1);
    fields.replaceChildren();
    $('page').textContent = (page + 1) + ' / ' + pages.length;
    $('prev').disabled = page <= 0;
    $('next').disabled = page >= pages.length - 1;
    for (const spec of pages[page]) {
      const row = document.createElement('label');
      row.className = 'field';
      const label = document.createElement('span');
      label.textContent = spec.label;
      const input = document.createElement(spec.type === 'select' ? 'select' : 'input');
      input.name = spec.id;
      if (spec.type === 'select') {
        input.append(...spec.options.map(([value, text]) => new Option(text, value)));
      } else input.type = spec.type;
      if (spec.type === 'checkbox') input.checked = draft[spec.id];
      else input.value = draft[spec.id];
      if (spec.type === 'number') {
        input.min = spec.min;
        input.max = spec.max;
        input.step = spec.step;
        input.title = spec.min + '–' + spec.max;
      }
      input.addEventListener('input', () => {
        if (spec.type === 'number') {
          if (Number.isFinite(input.valueAsNumber)) draft[spec.id] = input.valueAsNumber;
        } else {
          draft[spec.id] = spec.type === 'checkbox' ? input.checked : input.value;
        }
      });
      row.append(label, input);
      fields.append(row);
    }
  }

  function sizeFields() {
    if (!meta || !fields.clientHeight) return;
    const row = matchMedia('(max-height: 440px)').matches ? 31 : 36;
    const size = Math.max(1, Math.floor(fields.clientHeight / row));
    if (size === pageSize) return;
    const firstVisible = page * pageSize;
    pageSize = size;
    page = Math.floor(firstVisible / pageSize);
    showFields();
  }

  function setupControls(data) {
    meta = data;
    draft = { ...data.values };
    activePreset = findBuiltInPreset(data.presetId);
    seedOverride = data.seedOverride;
    updateLocation();
    $('pause').disabled = $('screenshot').disabled = false;
    $('video').disabled = false;
    syncScore();
    updatePause(data.paused);
    $('screenshot').title = 'S · PNG ' + data.width + ' × ' + data.height;
    $('status').textContent = data.width + ' × ' + data.height;
    $('progress-wrap').hidden = !data.seek;
    $('progress').value = 0;
    $('seed').value = data.seed;
    $('preset-seed').hidden = !activePreset || seedOverride === undefined;
    const groups = [...new Set(data.fields.map(field => field.group))];
    category.replaceChildren(...groups.map(group => new Option(group, group)));
    page = 0;
    pageSize = 1;
    showPresets(viewPresets && Boolean(groups.length));
    if (!presetForm.hidden) {
      announcePreset();
      refreshPresets(activePreset?.key);
    } else if (groups.length) showFields();
    for (const action of data.actions) {
      if (action.hidden) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => command(action.id));
      $('actions').append(button);
    }
    syncPreview(true);
  }

  function shortcut(id) {
    switch (id) {
      case 'present':
        setPresentation(!presenting);
        break;
      case 'escape':
        if (presenting) setPresentation(false);
        break;
      case 'zoom-in':
      case 'zoom-out':
        setZoom(zoom + (id === 'zoom-in' ? 10 : -10));
        break;
      case 'fit':
        setZoom(100, true);
        break;
      default:
        command(id);
    }
  }

  for (const name of new Set(P5HubWorks.map(item => item.group))) {
    const group = document.createElement('optgroup');
    group.label = name;
    for (const item of P5HubWorks.filter(item => item.group === name)) {
      group.append(new Option(item.title, item.id));
    }
    workSelect.append(group);
  }

  window.addEventListener('message', event => {
    if (event.source !== viewer.contentWindow || event.origin !== origin ||
        event.data?.hub !== 'runner' || event.data.channel !== channel) return;
    const data = event.data;
    switch (data.kind) {
      case 'ready':
        setupControls(data);
        break;
      case 'settings': {
        if (data.command === 'loop-seed') {
          if ($('seed').value === String(meta.seed)) $('seed').value = data.seed;
          meta.seed = data.seed;
          seedOverride = data.seedOverride;
          $('preset-seed').hidden = !activePreset || seedOverride === undefined;
          updateLocation();
          break;
        }
        const modified = Object.entries(data.values).some(([key, value]) => value !== meta.values[key]);
        meta.seed = data.seed;
        meta.values = data.values;
        syncScore();
        seedOverride = data.seedOverride;
        if (data.patch) {
          for (const id of data.patch) draft[id] = data.values[id];
        } else {
          if (data.command !== 'new-seed' && data.command !== 'preset-seed') draft = { ...data.values };
          $('seed').value = data.seed;
          $('notice').textContent = '';
        }
        updatePause(data.paused);
        if (data.command === 'load-preset' && loadingPreset) {
          activePreset = loadingPreset;
          loadingPreset = undefined;
          announcePreset();
          syncPresetButtons();
          schedulePreset();
        } else if (modified) {
          activePreset = undefined;
          announcePreset();
          syncPresetButtons();
        }
        $('preset-seed').hidden = !activePreset || seedOverride === undefined;
        updateLocation();
        if (!form.hidden) showFields();
        break;
      }
      case 'preset-error':
        loadingPreset = undefined;
        presetFeedback.textContent = '這組參數預設無法套用。';
        syncPresetButtons();
        schedulePreset();
        break;
      case 'pause':
        if (data.paused) score?.mute();
        updatePause(data.paused);
        break;
      case 'score':
        score?.update(data);
        break;
      case 'status':
        $('status').textContent = data.text;
        if (Number.isFinite(data.progress)) $('progress').value = Math.round(data.progress * 1000);
        break;
      case 'zoom':
        setZoom(data.value);
        break;
      case 'notice':
        $('notice').textContent = data.text;
        break;
      case 'error':
        $('status').textContent = data.text;
        break;
      case 'shortcut':
        shortcut(data.command);
        break;
    }
  });

  workSelect.addEventListener('change', () => selectWork(workSelect.value));
  $('pause').addEventListener('click', () => command('pause'));
  $('screenshot').addEventListener('click', () => command('screenshot'));
  $('video').addEventListener('click', () => P5HubVideo.open({
    id: work.id, seed: meta.seed, values: { ...meta.values }, width: meta.width, height: meta.height,
    recordingChanged(value) {
      recording = value;
      command('freeze-preview', { enabled: value });
      syncScore();
    }
  }));
  $('soundtrack').addEventListener('click', async () => {
    try {
      if (!scoreWanted) {
        audioContext ??= P5HubScore.context();
        await audioContext.resume();
      }
      scoreWanted = !scoreWanted;
      syncScore();
    } catch {
      $('notice').textContent = '瀏覽器未能啟用配樂。';
    }
  });
  $('present').addEventListener('click', () => setPresentation(true));
  $('parameters').addEventListener('click', () => { panelOpen = !panelOpen; showPanel(); });
  $('fit').addEventListener('click', () => shortcut('fit'));
  $('pan').addEventListener('click', () => { pan = !pan; syncPreview(); if (pan) viewer.focus(); });
  $('zoom-in').addEventListener('click', () => shortcut('zoom-in'));
  $('zoom-out').addEventListener('click', () => shortcut('zoom-out'));
  $('zoom').addEventListener('change', () => setZoom($('zoom').valueAsNumber));
  category.addEventListener('change', () => { page = 0; showFields(); });
  $('prev').addEventListener('click', () => { page--; showFields(); });
  $('next').addEventListener('click', () => { page++; showFields(); });
  $('progress').addEventListener('input', () => command('seek', { value: $('progress').valueAsNumber / 1000 }));
  $('new-seed').addEventListener('click', () => command('new-seed'));
  $('preset-seed').addEventListener('click', () => {
    if (activePreset && !loadingPreset && !queuedPreset) command('preset-seed', { seed: activePreset.seed });
  });
  $('defaults').addEventListener('click', () => command('defaults'));
  presetToggle.addEventListener('click', () => {
    viewPresets = presetForm.hidden;
    showPresets(viewPresets);
    if (viewPresets) {
      announcePreset();
      refreshPresets(activePreset?.key);
    } else showFields();
  });
  presetForm.addEventListener('submit', savePreset);
  presetCopy.addEventListener('click', copyPreset);
  $('preset-prev').addEventListener('click', () => showPresetPage(-1));
  $('preset-next').addEventListener('click', () => showPresetPage(1));
  window.addEventListener('storage', event => {
    if (!presetForm.hidden && (!event.key || event.key.startsWith(presetPrefix()))) refreshPresets();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    command('apply', { values: draft, seed: $('seed').valueAsNumber });
  });

  window.addEventListener('keydown', event => {
    if (presetExport.open || $('video-export').open) return;
    const id = P5HubKey(event);
    if (!id) return;
    event.preventDefault();
    shortcut(id);
  });

  new ResizeObserver(sizeFields).observe(fields);
  new ResizeObserver(() => {
    const focused = document.activeElement;
    showPresetPage(0, presetList.contains(focused) ? focused.dataset.preset : '');
  }).observe(presetList);
  selectWork(initial.get('work'), initial.get('preset'), initial.get('seed'));
  if (presenting) setPresentation(true);
  else showPanel();
})();

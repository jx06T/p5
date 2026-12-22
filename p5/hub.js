'use strict';

(() => {
  const initial = new URLSearchParams(location.search);
  const $ = id => document.getElementById(id);
  const viewer = $('viewer');
  const workSelect = $('work');
  const form = $('settings');
  const fields = $('fields');
  const category = $('category');
  const presetContent = $('presets');
  const presetToggle = $('preset-toggle');
  const presetList = $('preset-list');
  const presetFeedback = $('preset-feedback');
  const presetCopy = $('preset-copy');
  const presetExport = $('preset-export');
  const saveDialog = $('save-preset-dialog');
  const compareStage = $('compare-stage');
  const comparisonView = P5HubCompare(compareStage);
  const compareSelection = new Set();
  const compareEditors = new Map();

  let work;
  let channel;
  let meta;
  let draft;
  let referenceValues;
  let comparing = false, comparisonKey = 'current', comparisonSeed, mainSeedText;
  let hasOpenedComparison = false;
  let comparisonApply;
  let videoOpen = false;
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
    const playing = available && scoreWanted && !recording && !comparing;
    $('soundtrack').hidden = !available || comparing;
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
    $('preset-panel').hidden = !viewPresets || presenting || !meta?.fields.length;
    $('parameters').setAttribute('aria-expanded', panelOpen && !presenting);
    presetToggle.setAttribute('aria-expanded', !$('preset-panel').hidden);
    $('video-export').hidden = !videoOpen || presenting;
    $('video').setAttribute('aria-expanded', !$('video-export').hidden);
  }

  function showPresets(visible) {
    viewPresets = visible;
    presetToggle.hidden = !meta?.fields.length;
    presetContent.hidden = !visible;
    form.hidden = !meta?.fields.length;
    showPanel();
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

  function reflectPresetSeed() {
    $('preset-seed').hidden = comparing || !activePreset || activePreset.key === 'defaults' || seedOverride === undefined;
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
    const disabled = Boolean(pending || comparisonApply) || !meta?.fields.length;
    presetCopy.disabled = $('save-current').disabled = $('compare-toggle').disabled = $('preset-compare').disabled = disabled;
    $('apply-settings').disabled = disabled || (comparing && !compareSelection.has(comparisonKey));
    $('compare-use-current').disabled = disabled;
    for (const button of presetList.querySelectorAll('button')) {
      const key = button.dataset.preset;
      button.setAttribute('aria-pressed', comparing ? compareSelection.has(key) : activePreset?.key === key);
      button.toggleAttribute('data-inspecting', comparing && comparisonKey === key);
      button.toggleAttribute('data-pending', pending?.key === key);
    }
  }

  function announcePreset() {
    if (comparing) {
      presetFeedback.textContent = '勾選要比較的版本。重新勾選預設可載入原設定。';
      $('compare-count').textContent = '已選 ' + compareSelection.size + ' 組';
      return;
    }
    const pending = queuedPreset ?? loadingPreset;
    presetFeedback.textContent = pending ? '正在套用「' + pending.name + '」…' :
      activePreset?.description || (activePreset ? '已套用「' + activePreset.name + '」。' : '點選預設即可載入並重播。');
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
    const visibleGroups = comparing ? [
      { label: '目前設定', presets: [{ key: 'current', name: '目前編輯值' }] },
      ...presetGroups.filter(group => group.presets.length)
    ] : pages[presetPage];
    const displayed = visibleGroups.map(({ label, presets }) => {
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
        button.addEventListener('click', () => {
          if (comparing) toggleComparisonPreset(preset);
          else loadPreset(preset);
        });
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
    $('preset-pages').hidden = comparing || pages.length <= 1;
    $('preset-page-number').textContent = (presetPage + 1) + ' / ' + pages.length;
    $('preset-prev').disabled = presetPage === 0;
    $('preset-next').disabled = presetPage === pages.length - 1;
    syncPresetButtons();
    if (focused) [...presetList.querySelectorAll('button')].find(button => button.dataset.preset === focused)?.focus({ preventScroll: true });
    if (comparing && reveal) {
      [...presetList.querySelectorAll('button')].find(button => button.dataset.preset === reveal)?.scrollIntoView({ block: 'nearest' });
    }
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
      { label: '原始設定', presets: [{ name: '作品原始設定', key: 'defaults', values: meta.defaults }] },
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
    if (!meta || !draft || loadingPreset || queuedPreset || comparisonApply) return;
    const seedInput = $('seed');
    const seed = seedInput.value === '' ? (comparing ? comparisonSeed : meta.seed) : P5HubParseSeed(seedInput.valueAsNumber);
    if (!seedInput.validity.valid || seed === undefined) {
      $('notice').textContent = '種子需為 0 至 4294967295 的整數。';
      return;
    }
    return {
      seed,
      values: P5HubResolveValues(meta.defaults, meta.fields, draft, meta.integers)
    };
  }

  function updateDraftStatus() {
    if (!meta || !draft || !referenceValues) return;
    const differences = meta.fields.filter(field => draft[field.id] !== referenceValues[field.id]).length;
    const editor = comparing ? compareEditors.get(comparisonKey) : undefined;
    const applied = editor?.values ?? meta.values;
    const pending = meta.fields.some(field => draft[field.id] !== applied[field.id]);
    const status = differences ? '尚未儲存 · ' + differences + ' 項修改' : '參數無未儲存的變更';
    $('draft-status').textContent = status + (pending ? '　·　尚未套用到預覽' : '') + (differences && !comparing ? '。可先比較再儲存。' : '');
    $('draft-status').toggleAttribute('data-modified', differences > 0);
    $('save-current').toggleAttribute('data-modified', differences > 0);
    $('apply-settings').toggleAttribute('data-modified', pending);
    if (editor) {
      editor.draft = draft;
      editor.reference = referenceValues;
    }
  }

  function storePreset(name) {
    const settings = readPresetDraft();
    if (!settings) return '請確認種子及參數已載入。';
    const { seed, values } = settings;
    name = name.trim().normalize('NFC');
    if (!name) return '請輸入預設名稱。';
    const key = presetPrefix() + name;
    try {
      if (localStorage.getItem(key) !== null) {
        return '已有同名的參數預設，請換個名稱。';
      }
      localStorage.setItem(key, JSON.stringify({ values, seed }));
    } catch {
      return '儲存失敗，瀏覽器目前無法寫入參數預設。';
    }
    draft = { ...values };
    referenceValues = { ...values };
    if (!comparing && !activePreset && seed === meta.seed && meta.fields.every(field => meta.values[field.id] === values[field.id])) {
      activePreset = { name, key: 'saved:' + name, seed, values };
      updateLocation();
      reflectPresetSeed();
    }
    showFields();
    updateDraftStatus();
    showPresets(true);
    refreshPresets('saved:' + name);
    if (comparing) renderComparison();
    presetFeedback.textContent = '已儲存「' + name + '」。';
    $('notice').textContent = '已儲存「' + name + '」。';
    return '';
  }

  function resolvePreset(preset) {
    if (preset.key === 'defaults') return { ...preset, seed: meta.seed, values: meta.defaults };
    if (!preset.key.startsWith('saved:')) return preset;
    try {
      const saved = JSON.parse(localStorage.getItem(presetPrefix() + preset.name));
      if (saved?.values && P5HubParseSeed(saved.seed) !== undefined) return { ...preset, ...saved };
    } catch {}
    return undefined;
  }

  function matchingSavedPreset(values, seed) {
    const matches = presetGroups.flatMap(group => group.presets)
      .filter(preset => preset.key.startsWith('saved:'))
      .map(resolvePreset).filter(Boolean)
      .filter(preset => {
        const normalized = P5HubResolveValues(meta.defaults, meta.fields, preset.values, meta.integers);
        return meta.fields.every(field => values[field.id] === normalized[field.id]);
      });
    return matches.find(preset => preset.seed === seed) ?? matches[0];
  }

  function refreshCompareSelection() {
    const available = new Set(['current', ...presetGroups.flatMap(group => group.presets.map(preset => preset.key))]);
    for (const key of compareSelection) {
      if (!available.has(key)) compareSelection.delete(key);
    }
    announcePreset();
    syncPresetButtons();
  }

  function comparisonCell(value, field) {
    const cell = document.createElement('td');
    if (field.type === 'color' && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      const swatch = document.createElement('span');
      swatch.className = 'color-chip';
      swatch.style.backgroundColor = value;
      cell.append(swatch);
    }
    const label = field.type === 'checkbox' ? (value ? '開啟' : '關閉') :
      field.type === 'select' ? field.options.find(([key]) => key === value)?.[1] ?? value : value;
    cell.append(document.createTextNode(label ?? '—'));
    return cell;
  }

  function comparisonEntries() {
    const selected = presetGroups.flatMap(group => group.presets)
      .filter(preset => compareSelection.has(preset.key))
      .map(resolvePreset).filter(Boolean);
    for (const preset of selected) {
      if (!compareEditors.has(preset.key)) {
        const values = P5HubResolveValues(meta.defaults, meta.fields, preset.values, meta.integers);
        compareEditors.set(preset.key, { ...preset, values, draft: { ...values }, reference: { ...values } });
      }
    }
    const entries = selected.map(preset => compareEditors.get(preset.key));
    if (compareSelection.has('current')) entries.unshift(compareEditors.get('current'));
    return entries;
  }

  function renderComparison() {
    if (!meta || !draft || !comparing) return;
    const entries = comparisonEntries();
    comparisonView.update(entries);
    if (!entries.some(entry => entry.key === comparisonKey)) selectComparison(entries[0]?.key ?? 'current', false);
    refreshCompareSelection();
    const wrapper = compareStage.querySelector('.compare-table-wrap');
    wrapper.replaceChildren();
    if (!entries.length) {
      $('compare-summary').textContent = '勾選要比較的版本。';
      return;
    }
    const table = document.createElement('table');
    table.className = 'compare-table';
    const header = table.createTHead().insertRow();
    for (const name of ['參數', ...entries.map(preset => preset.name)]) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = name;
      header.append(th);
    }
    const body = table.createTBody();
    const differencesOnly = $('compare-differences').checked;
    const rows = [
      { id: 'seed', label: '原始種子', type: 'number', group: '生成起點' },
      ...meta.fields
    ];
    let changedCount = 0, shownGroup = '';
    for (const field of rows) {
      const isSeed = field.id === 'seed' && field.group === '生成起點';
      const values = entries.map(preset => isSeed ? preset.seed : preset.values[field.id]);
      const current = values[0];
      const differences = values.map((value, index) => index > 0 && value !== undefined &&
        (field.type === 'color' ? String(value).toLowerCase() !== String(current).toLowerCase() : value !== current));
      if (differences.some(Boolean)) changedCount++;
      else if (differencesOnly) continue;
      if (shownGroup !== field.group) {
        shownGroup = field.group;
        const groupRow = body.insertRow();
        groupRow.className = 'compare-group';
        const heading = document.createElement('th');
        heading.colSpan = entries.length + 1;
        heading.textContent = shownGroup;
        groupRow.append(heading);
      }
      const row = body.insertRow();
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = field.label;
      row.append(heading);
      values.forEach((value, index) => {
        const cell = comparisonCell(value, field);
        cell.classList.toggle('different', differences[index]);
        row.append(cell);
      });
    }
    $('compare-summary').textContent = entries.length === 1 ? '已選 1 組版本。勾選另一組即可比較差異。' +
      (differencesOnly ? '可取消「僅顯示差異」查看參數。' : '') :
      '已選 ' + entries.length + ' 組版本 · ' + changedCount + ' 項與「' + entries[0].name + '」不同' +
      (changedCount === 0 && differencesOnly ? '。可取消「僅顯示差異」查看全部參數。' : '');
    wrapper.append(table);
  }

  function openComparison() {
    if (comparing) { closeComparison(); return; }
    if (!meta || !draft || loadingPreset || queuedPreset || recording) return;
    mainSeedText = $('seed').value;
    comparisonSeed = P5HubParseSeed(mainSeedText) ?? meta.seed;
    compareEditors.clear();
    compareEditors.set('current', {
      key: 'current', name: '目前編輯值', seed: comparisonSeed,
      draft, reference: referenceValues,
      values: P5HubResolveValues(meta.defaults, meta.fields, draft, meta.integers)
    });
    comparing = true;
    comparisonKey = 'current';
    document.body.classList.add('comparing');
    compareStage.hidden = false;
    viewer.hidden = true;
    $('preview-tools').hidden = true;
    $('compare-selection-tools').hidden = false;
    $('compare-editor').hidden = false;
    $('compare-toggle').hidden = true;
    $('preset-compare').textContent = '退出比較';
    $('preset-compare').setAttribute('aria-pressed', 'true');
    $('compare-table-panel').hidden = work.group === '生成藝術';
    $('compare-table-toggle').setAttribute('aria-expanded', !$('compare-table-panel').hidden);
    $('compare-table-toggle').textContent = $('compare-table-panel').hidden ? '差異表' : '收起差異表';
    if (!hasOpenedComparison) {
      compareSelection.add('current');
      compareSelection.add(activePreset?.key ?? 'defaults');
      hasOpenedComparison = true;
    }
    showPresets(true);
    refreshPresets(activePreset?.key);
    command('freeze-preview', { enabled: true });
    syncScore();
    const entries = comparisonEntries();
    selectComparison(entries[0]?.key ?? 'current', false);
    comparisonView.open({
      id: work.id,
      supported: work.group === '生成藝術',
      width: meta.width,
      height: meta.height,
      seed: comparisonSeed,
      duration: compareEditors.get('current').values.duration,
      entries,
      selected: selectComparison,
      seedChanged(value) {
        comparisonSeed = value;
        $('seed').value = value;
        refreshVideoSource();
      },
      playingChanged(value) { updatePause(!value); }
    });
    renderComparison();
  }

  function selectComparison(key, reveal = true) {
    if (!comparing || !compareEditors.has(key)) return;
    const previous = compareEditors.get(comparisonKey);
    if (previous) {
      previous.draft = draft;
      previous.reference = referenceValues;
    }
    const editor = compareEditors.get(key);
    comparisonKey = key;
    draft = editor.draft;
    referenceValues = editor.reference;
    $('seed').value = comparisonSeed;
    $('preset-seed').hidden = true;
    $('compare-editor-name').textContent = editor.name;
    $('status').textContent = '同步比較';
    $('apply-settings').textContent = '更新比較預覽';
    if (reveal) panelOpen = true;
    showPanel();
    if (reveal) $('panel').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (meta.fields.length) showFields();
    updateDraftStatus();
    syncPresetButtons();
    refreshVideoSource();
  }

  function toggleComparisonPreset(preset) {
    if (preset.key !== 'current' && !resolvePreset(preset)) return;
    if (compareSelection.has(preset.key)) {
      compareSelection.delete(preset.key);
      if (preset.key !== 'current') compareEditors.delete(preset.key);
    }
    else compareSelection.add(preset.key);
    renderComparison();
    if (work.group !== '生成藝術' && compareSelection.has(preset.key)) selectComparison(preset.key);
  }

  function closeComparison() {
    if (!comparing || comparisonApply) return;
    const editor = compareEditors.get(comparisonKey);
    if (editor) {
      editor.draft = draft;
      editor.reference = referenceValues;
    }
    const current = compareEditors.get('current');
    draft = current.draft;
    referenceValues = current.reference;
    comparing = false;
    compareEditors.clear();
    comparisonView.close();
    compareStage.hidden = true;
    viewer.hidden = false;
    $('preview-tools').hidden = false;
    $('compare-selection-tools').hidden = true;
    $('compare-editor').hidden = true;
    $('compare-toggle').hidden = false;
    $('preset-compare').textContent = '比較';
    $('preset-compare').setAttribute('aria-pressed', 'false');
    $('apply-settings').textContent = '套用／重播';
    $('apply-settings').removeAttribute('data-modified');
    $('seed').value = mainSeedText;
    reflectPresetSeed();
    $('status').textContent = meta?.width + ' × ' + meta?.height;
    updatePause(meta?.paused);
    if (!recording) command('freeze-preview', { enabled: false });
    document.body.classList.remove('comparing');
    announcePreset();
    refreshPresets(activePreset?.key);
    if (meta?.fields.length) showFields();
    updateDraftStatus();
    syncScore();
    refreshVideoSource();
  }

  async function copyPreset() {
    const settings = readPresetDraft();
    if (!settings) return;
    const { seed, values } = settings;
    const selected = comparing ? compareEditors.get(comparisonKey) : activePreset;
    const text = JSON.stringify({
      format: 'p5-hub-preset',
      version: 1,
      work: work.id,
      name: selected?.key.startsWith('saved:') ? selected.name : '自訂預設',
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
    if (requestedChannel === channel) $('notice').textContent = '已複製預設文字。';
  }

  function loadPreset(preset) {
    if (!meta || comparisonApply || recording) return;
    if (!queuedPreset && loadingPreset?.key === preset.key) return;
    const saved = resolvePreset(preset);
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
    if (recording || comparisonApply) return;
    if (value && comparing) closeComparison();
    presenting = value;
    if (presenting) pan = false;
    document.body.classList.toggle('presenting', presenting);
    $('exit-present').hidden = !presenting;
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
    if (recording || comparisonApply) return;
    if (comparing) closeComparison();
    score?.close();
    score = scoreLoading = undefined;
    work = P5HubWorks.find(item => item.id === id) ?? P5HubWorks[0];
    activePreset = findBuiltInPreset(presetId);
    seedOverride = P5HubParseSeed(requestedSeed);
    workSelect.value = work.id;
    channel = String(performance.now());
    meta = draft = referenceValues = undefined;
    compareSelection.clear();
    hasOpenedComparison = false;
    if (saveDialog.open) saveDialog.close();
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
    $('video-start').disabled = $('video-batch').disabled = true;
    $('soundtrack').hidden = true;
    $('work-title').textContent = work.title;
    $('status').textContent = '載入作品中…';
    $('notice').textContent = '';
    $('actions').replaceChildren();
    $('progress-wrap').hidden = true;
    presetFeedback.textContent = '';
    loadingPreset = queuedPreset = undefined;
    presetGroups = [];
    presetPage = 0;
    cancelAnimationFrame(presetFrame);
    presetFrame = 0;
    showPresets(viewPresets);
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
        updateDraftStatus();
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
    referenceValues = { ...(activePreset ? data.values : data.defaults) };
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
    reflectPresetSeed();
    const groups = [...new Set(data.fields.map(field => field.group))];
    category.replaceChildren(...groups.map(group => new Option(group, group)));
    page = 0;
    pageSize = 1;
    showPresets(viewPresets && Boolean(groups.length));
    refreshPresets(activePreset?.key);
    if (!activePreset) {
      activePreset = matchingSavedPreset(data.values, data.seed);
      if (activePreset) {
        referenceValues = { ...data.values };
        reflectPresetSeed();
        showPresetPage(0, activePreset.key);
      }
    }
    announcePreset();
    if (groups.length) showFields();
    syncPresetButtons();
    updateDraftStatus();
    for (const action of data.actions) {
      if (action.hidden) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => command(action.id));
      $('actions').append(button);
    }
    syncPreview(true);
    refreshVideoSource();
  }

  function shortcut(id) {
    if (recording || comparisonApply) return;
    if (comparing) {
      if (id === 'escape') closeComparison();
      else if (id === 'present') setPresentation(true);
      else if (id === 'pause') comparisonView.togglePlay();
      else if (id === 'screenshot') comparisonView.screenshot();
      else if (id === 'new-seed') setComparisonSeed(crypto.getRandomValues(new Uint32Array(1))[0]);
      return;
    }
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
          if (comparing) {
            if (mainSeedText === String(meta.seed)) mainSeedText = String(data.seed);
          } else if ($('seed').value === String(meta.seed)) $('seed').value = data.seed;
          meta.seed = data.seed;
          seedOverride = data.seedOverride;
          reflectPresetSeed();
          updateLocation();
          refreshVideoSource();
          break;
        }
        const modified = Object.entries(data.values).some(([key, value]) => value !== meta.values[key]);
        meta.seed = data.seed;
        meta.values = data.values;
        meta.paused = data.paused;
        syncScore();
        seedOverride = data.seedOverride;
        if (comparing) {
          if (data.command === 'apply' && comparisonApply && data.request === comparisonApply.request) {
            const transfer = comparisonApply;
            comparisonApply = undefined;
            setComparisonTransferPending(false);
            const current = compareEditors.get('current');
            draft = current.draft = { ...data.values };
            referenceValues = current.reference = transfer.reference;
            mainSeedText = String(data.seed);
            activePreset = transfer.preset;
            closeComparison();
            updateLocation();
            $('notice').textContent = '已套用選取的設定。';
            break;
          }
          if (modified) activePreset = undefined;
          mainSeedText = String(data.seed);
          updateLocation();
          break;
        }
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
          referenceValues = { ...data.values };
          loadingPreset = undefined;
          announcePreset();
          syncPresetButtons();
          schedulePreset();
        } else if (modified) {
          activePreset = matchingSavedPreset(data.values, data.seed);
          if (activePreset) referenceValues = { ...data.values };
          announcePreset();
          syncPresetButtons();
        }
        if (data.command === 'defaults') referenceValues = { ...meta.defaults };
        reflectPresetSeed();
        updateLocation();
        if (!form.hidden) showFields();
        updateDraftStatus();
        refreshVideoSource();
        break;
      }
      case 'preset-error':
        loadingPreset = undefined;
        presetFeedback.textContent = '這組參數預設無法套用。';
        $('notice').textContent = '這組參數預設無法套用。';
        syncPresetButtons();
        schedulePreset();
        break;
      case 'apply-error':
        if (comparisonApply) {
          if (data.request !== comparisonApply.request) break;
          comparisonApply = undefined;
          setComparisonTransferPending(false);
        }
        $('notice').textContent = '參數套用失敗，請調整設定後再試一次。';
        break;
      case 'pause':
        meta.paused = data.paused;
        if (data.paused) score?.mute();
        if (!comparing) updatePause(data.paused);
        break;
      case 'score':
        if (!comparing) score?.update(data);
        break;
      case 'status':
        if (comparing) break;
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

  function setComparisonSeed(value) {
    const seed = P5HubParseSeed(value);
    if (seed === undefined) {
      $('seed').value = comparisonSeed;
      return;
    }
    comparisonSeed = seed;
    $('seed').value = seed;
    comparisonView.changeSeed(seed);
    refreshVideoSource();
  }

  function lockStudio(value) {
    workSelect.disabled = value;
    for (const id of ['pause', 'screenshot', 'present', 'parameters', 'preset-toggle', 'video']) {
      $(id).disabled = value;
    }
    $('panel').inert = $('preset-panel').inert = compareStage.inert = value;
  }

  function setComparisonTransferPending(value) {
    lockStudio(value);
    comparisonView.suspend(value, '正在將設定套用至主預覽…');
    syncPresetButtons();
  }

  function applyComparisonToCurrent() {
    if (!comparing || recording || comparisonApply) return;
    const settings = readPresetDraft();
    if (!settings) return;
    const editor = compareEditors.get(comparisonKey);
    const originalPreset = presetGroups.flatMap(group => group.presets).find(preset => preset.key === comparisonKey);
    const source = comparisonKey === 'current' ? activePreset : originalPreset && resolvePreset(originalPreset);
    const original = source && P5HubResolveValues(meta.defaults, meta.fields, source.values, meta.integers);
    const preset = original && meta.fields.every(field => settings.values[field.id] === original[field.id]) ? source : matchingSavedPreset(settings.values, settings.seed);
    const request = crypto.getRandomValues(new Uint32Array(2)).join('-');
    comparisonApply = { request, preset, reference: { ...(preset ? settings.values : editor.reference) } };
    setComparisonTransferPending(true);
    command('apply', { ...settings, request });
  }

  function recordingChanged(value) {
    recording = value;
    lockStudio(value);
    if (comparing) comparisonView.suspend(value);
    command('freeze-preview', { enabled: value || comparing });
    syncScore();
  }

  function videoSnapshot() {
    if (!meta) return undefined;
    const editor = comparing ? compareEditors.get(comparisonKey) : undefined;
    return {
      id: work.id,
      name: editor?.name ?? activePreset?.name ?? work.title,
      seed: comparing ? comparisonSeed : meta.seed,
      values: { ...(editor?.values ?? meta.values) },
      width: meta.width,
      height: meta.height,
      canFinish: ['shape-of-popularity', 'scale-of-time', 'one-centimeter'].includes(work.id),
      recordingChanged
    };
  }

  function refreshVideoSource() {
    if (videoOpen && meta && !recording) P5HubVideo.update(videoSnapshot());
  }

  function toggleVideoPanel() {
    if (recording || !meta) return;
    videoOpen = !videoOpen;
    if (videoOpen) P5HubVideo.open(videoSnapshot());
    showPanel();
    if (videoOpen) $('video-export').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  workSelect.addEventListener('change', () => selectWork(workSelect.value));
  $('pause').addEventListener('click', () => shortcut('pause'));
  $('screenshot').addEventListener('click', () => shortcut('screenshot'));
  $('video').addEventListener('click', toggleVideoPanel);
  $('video-close').addEventListener('click', toggleVideoPanel);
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
  $('exit-present').addEventListener('click', () => setPresentation(false));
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
  $('new-seed').addEventListener('click', () => shortcut('new-seed'));
  $('seed').addEventListener('change', () => {
    if (comparing) setComparisonSeed($('seed').value);
  });
  $('preset-seed').addEventListener('click', () => {
    if (activePreset && !loadingPreset && !queuedPreset) command('preset-seed', { seed: activePreset.seed });
  });
  presetToggle.addEventListener('click', () => {
    showPresets(!viewPresets);
    if (viewPresets) {
      announcePreset();
      refreshPresets(activePreset?.key);
    }
  });
  $('preset-close').addEventListener('click', () => showPresets(false));
  $('compare-toggle').addEventListener('click', openComparison);
  $('preset-compare').addEventListener('click', openComparison);
  $('compare-close').addEventListener('click', closeComparison);
  $('compare-table-toggle').addEventListener('click', () => {
    const section = $('compare-table-panel');
    section.hidden = !section.hidden;
    $('compare-table-toggle').setAttribute('aria-expanded', !section.hidden);
    $('compare-table-toggle').textContent = section.hidden ? '差異表' : '收起差異表';
  });
  $('compare-differences').addEventListener('change', renderComparison);
  $('compare-clear').addEventListener('click', () => {
    compareSelection.clear();
    for (const key of compareEditors.keys()) {
      if (key !== 'current') compareEditors.delete(key);
    }
    renderComparison();
  });
  $('compare-use-current').addEventListener('click', applyComparisonToCurrent);
  $('save-current').addEventListener('click', () => {
    if (!meta || loadingPreset || queuedPreset || comparisonApply) return;
    $('save-current-name').value = '';
    $('save-current-feedback').textContent = '';
    saveDialog.showModal();
    $('save-current-name').focus();
  });
  $('save-current-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('save-current-name').value.trim().normalize('NFC');
    const error = storePreset(name);
    if (error) $('save-current-feedback').textContent = error;
    else {
      saveDialog.close();
      const key = 'saved:' + name;
      const savedChannel = channel;
      requestAnimationFrame(() => {
        if (channel !== savedChannel) return;
        showPresetPage(0, key);
        const saved = [...presetList.querySelectorAll('button')].find(button => button.dataset.preset === key);
        saved?.focus({ preventScroll: true });
        saved?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
    }
  });
  $('save-current-cancel').addEventListener('click', () => saveDialog.close());
  presetCopy.addEventListener('click', copyPreset);
  $('preset-prev').addEventListener('click', () => showPresetPage(-1));
  $('preset-next').addEventListener('click', () => showPresetPage(1));
  window.addEventListener('storage', event => {
    if (meta && (!event.key || event.key.startsWith(presetPrefix()))) {
      refreshPresets();
      if (comparing) renderComparison();
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (recording || comparisonApply || loadingPreset || queuedPreset) return;
    const settings = readPresetDraft();
    if (!settings) return;
    if (comparing) {
      if (!compareSelection.has(comparisonKey)) return;
      const editor = compareEditors.get(comparisonKey);
      editor.values = settings.values;
      editor.draft = draft = { ...editor.values };
      showFields();
      updateDraftStatus();
      renderComparison();
      refreshVideoSource();
      return;
    }
    command('apply', settings);
  });

  window.addEventListener('keydown', event => {
    if (presetExport.open || saveDialog.open || recording) return;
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
  const initialWork = initial.get('work') ?? 'one-centimeter';
  let initialPreset = initial.get('preset');
  if (!initial.has('work') && !initial.has('preset')) {
    try {
      if (!localStorage.getItem('p5-hub:v1:settings:' + initialWork)) {
        initialPreset = P5HubExhibitionBatch.find(clip => clip.id === initialWork)?.preset;
      }
    } catch {
      initialPreset = P5HubExhibitionBatch.find(clip => clip.id === initialWork)?.preset;
    }
  }
  selectWork(initialWork, initialPreset, initial.get('seed'));
  if (presenting) setPresentation(true);
  else showPanel();
})();

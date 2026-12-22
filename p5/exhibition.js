'use strict';

(() => {
  const works = [
    {
      id: 'shape-of-popularity',
      english: 'Popular shape',
      chinese: '流行的形狀',
      issue: '科技教育',
      image: '01-popular-shape.webp',
      concept: '作品透過不斷生成、複製及覆蓋的圖案，呈現創作從多元走向同質化的過程，呼應流行文化中的盲目模仿，以及生成式 AI 反覆使用既有資料可能造成的資訊退化。當創作的數量不斷增加，獨特性卻逐漸消失，產出是否仍然等同於創造？'
    },
    {
      id: 'scale-of-time',
      english: 'Scale of time',
      chinese: '時間的尺度',
      issue: '生命教育',
      image: '02-scale-of-time.webp',
      concept: '以年輪象徵人生，透過逐漸縮小的年輪間距與加快的生長速度，呈現人對時間的主觀感受。即使客觀時間均勻流逝，不同生命階段所感受到的時間長度卻可能截然不同，藉此引發觀者對時間與生命的思考。'
    },
    {
      id: 'one-centimeter',
      english: 'one more centimeter',
      chinese: '一公分的海平',
      issue: '環境教育',
      image: '03-one-more-centimeter.webp',
      concept: '以不斷縮小的抽象色塊象徵海平面上升所造成的陸地消失，並保留每次退縮的輪廓。隨著時間推移，畫面的紋理愈加豐富，實際存在的陸地卻愈來愈少，藉此呈現那些容易被忽略，卻持續累積的環境變化。'
    },
    {
      id: 'nowhere-away',
      english: 'Nowhere away',
      chinese: '無處可藏',
      issue: '環境教育',
      image: '04-nowhere-away.webp',
      concept: '透過立方體上的清理者，將碎片不斷推向其他表面。當正面逐漸恢復整潔，背面卻累積了大量碎片。藉由空間轉換與碎片守恆，反思人們是否真正解決了環境問題，抑或只是將問題轉移至看不見的地方。'
    }
  ];

  for (const work of works) {
    work.preset = P5HubExhibitionBatch.find(clip => clip.id === work.id).preset;
  }
  const element = id => document.getElementById(id);
  const viewer = element('viewer');
  const detail = element('detail');
  const statement = element('statement');
  const detailGrid = detail.querySelector('.detail-grid');
  const statementContent = element('statement-content');
  const statementMore = element('statement-more');
  const statementExpand = element('statement-expand');
  const statementDismiss = element('statement-dismiss');
  const mobileLayout = matchMedia('(max-width: 860px)');
  const landscapeSheet = matchMedia('(max-width: 860px) and (min-width: 550px) and (orientation: landscape) and (max-height: 500px)');
  new ResizeObserver(([entry]) => {
    if (mobileLayout.matches && !fullscreen) return;
    const height = entry.target.getBoundingClientRect().height;
    if (height > 0) statement.style.setProperty('--statement-height', height + 'px');
  }).observe(viewer.closest('.screen'));
  const statementButton = element('statement-toggle');
  const fullscreenButton = element('fullscreen');
  const pauseButton = element('pause');
  const soundButton = element('sound');
  const reseedButton = element('reseed');
  const autoSeedButton = element('auto-seed');
  const captureButton = element('capture');
  const soundStatus = element('sound-status');
  const shareDialog = element('share-dialog');
  const shareImage = element('share-image');
  const shareStatus = element('share-status');
  const shareDownload = element('share-download');
  const shareCreate8K = element('share-create-8k');
  const shareDownload8K = element('share-download-8k');
  const shareNative = element('share-native');
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;
  const galleryTitle = document.title;
  const base = document.querySelector('base');
  base.href = document.baseURI;
  const root = new URL('../', base.href);
  const slugs = ['popular-shape','scale-of-time','one-more-centimeter','nowhere-away'];
  const experience = element('experience');
  const enter = element('enter');
  let session;
  const savedKey = 'exhibition:saved:v1';
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
  let favorites = [];
  try {
    favorites = JSON.parse(get(savedKey) || '[]').filter(item =>
      works.some(w => w.id === item?.id) && P5HubParseSeed(item.seed) !== undefined &&
      typeof item.image === 'string' && item.image.startsWith('data:image/'));
  } catch {}
  let idle, outputGain;
  const volume = element('volume');
  volume.value = get('exhibition:volume') ?? 68;
  let active, currentPreset, currentSeed, channel, ready, paused, audioContext, soundRequest, score;
  let wantsSound = get('exhibition:sound') !== 'off';
  let autoSeed = true;
  let fullscreen = false;
  let nativeFullscreen = false;
  let statementOpen = false;
  let mobileStatementOpen = false;
  let shareSnapshot, screenshotFile;
  let encodingScreenshot = false;

  function artworkUrl(work, seed, preset) {
    if (!work) return root.href;
    const url = new URL('work/' + slugs[works.indexOf(work)] + '/', root);
    url.searchParams.set('preset', preset ?? work.preset);
    if (seed !== undefined) url.searchParams.set('seed', seed);
    return url.href;
  }

  function artworkImage(work, preset = work.preset) {
    return 'exhibition-images/' + preset + '.webp';
  }

  function versionName(work, preset) {
    return P5HubExhibitionBatch.find(clip => clip.id === work.id && clip.preset === preset)?.versionName ?? preset;
  }

  function recordSeed(value) {
    const seed = P5HubParseSeed(value);
    if (!active || seed === undefined) return;
    currentSeed = seed;
    element('seed').textContent = versionName(active, currentPreset) + '　SEED ' + seed;
    reflectHeart();
    const url = new URL(location.href);
    if (url.searchParams.get('seed') === String(seed) && url.searchParams.get('preset') === currentPreset) return;
    url.searchParams.set('preset', currentPreset);
    url.searchParams.set('seed', seed);
    history.replaceState(history.state, '', url);
  }

  function send(message) {
    if (ready) viewer.contentWindow.postMessage({ hub: 'shell', channel, ...message }, target);
  }

  function command(name, extra = {}) {
    send({ kind: 'command', command: name, ...extra });
  }

  function labelControl(button, label) {
    button.querySelector('.control-label').textContent = label;
    button.title = label;
  }

  function reflectPause(value) {
    paused = Boolean(value);
    labelControl(pauseButton, paused ? '繼續' : '暫停');
    pauseButton.setAttribute('aria-pressed', paused);
  }

  function reflectSound() {
    soundButton.setAttribute('aria-pressed', Boolean(score));
    labelControl(soundButton, score ? '關閉聲音' : soundRequest ? '載入配樂…' : '開啟聲音');
  }

  function stopScore() {
    soundRequest = undefined;
    const old = score;
    if (old) {
      outputGain.gain.setTargetAtTime(0, audioContext.currentTime, .095);
      const gain = outputGain;
      setTimeout(() => { old.close(); gain.disconnect(); }, 540);
    }
    score = outputGain = undefined;
    command('score-listen', { enabled: false });
    reflectSound();
  }

  function connectScore() {
    if (!active || !ready || !wantsSound || audioContext?.state !== 'running' || score || soundRequest) return;
    soundStatus.hidden = true;
    const request = soundRequest = P5HubScore.prepare(audioContext, active.id);
    reflectSound();
    request.then(reference => {
      if (request !== soundRequest) return;
      soundRequest = undefined;
      outputGain = audioContext.createGain();
      outputGain.connect(audioContext.destination);
      outputGain.gain.value = 0;
      outputGain.gain.setTargetAtTime(volume.value / 100, audioContext.currentTime, .12);
      score = P5HubScore.create(audioContext, outputGain, active.id, 1, reference);
      command('score-listen', { enabled: Boolean(score) });
      reflectSound();
    }).catch(() => {
      if (request !== soundRequest) return;
      soundRequest = undefined;
      soundStatus.textContent = '配樂載入失敗，可以再試一次。';
      soundStatus.hidden = false;
      reflectSound();
    });
  }

  async function enableSound() {
    wantsSound = true;
    put('exhibition:sound','on');
    soundStatus.hidden = true;
    const requestedWork = active;
    try {
      audioContext ??= P5HubScore.context();
      await audioContext.resume();
      if (requestedWork === active) connectScore();
    } catch {
      if (requestedWork !== active) return;
      soundStatus.textContent = '瀏覽器未能啟用聲音。';
      soundStatus.hidden = false;
    }
  }

  function measureMobileStatement() {
    if (!active || fullscreen || !mobileLayout.matches || !detailGrid.clientHeight) return;
    const concept = element('concept');
    const conceptStyle = getComputedStyle(concept);
    const contentStyle = getComputedStyle(statementContent);
    const statementStyle = getComputedStyle(statement);
    const lineBottom = concept.getBoundingClientRect().top - statementContent.getBoundingClientRect().top +
      statementContent.scrollTop + parseFloat(conceptStyle.lineHeight);
    const naturalHeight = Math.ceil(lineBottom + parseFloat(getComputedStyle(concept.parentElement).paddingBottom) +
      parseFloat(contentStyle.paddingBottom) + statementExpand.offsetHeight +
      parseFloat(statementStyle.borderTopWidth) + parseFloat(statementStyle.borderBottomWidth));
    const beside = landscapeSheet.matches;
    const available = detailGrid.clientHeight - (beside ? 0 : parseFloat(getComputedStyle(detailGrid).rowGap) || 0);
    const minArtwork = Math.min(110, Math.max(48, available * .18));
    const largest = Math.max(1, beside ? available : available - minArtwork);
    const collapsed = Math.min(naturalHeight, largest);
    const expanded = beside ? largest : Math.min(largest, Math.max(collapsed, Math.round(available * .76)));
    for (const [name, height] of [['--sheet-collapsed', collapsed], ['--sheet-expanded', expanded]]) {
      const value = height + 'px';
      if (detail.style.getPropertyValue(name) !== value) detail.style.setProperty(name, value);
    }
  }

  function syncStatementDismiss() {
    statementDismiss.hidden = !active || !mobileLayout.matches || !(fullscreen ? statementOpen : mobileStatementOpen);
  }

  function setMobileStatement(open) {
    const enabled = Boolean(active && mobileLayout.matches && !fullscreen);
    mobileStatementOpen = enabled && open;
    if (!mobileStatementOpen) statementContent.scrollTop = 0;
    statementMore.hidden = enabled && !mobileStatementOpen;
    statementExpand.hidden = !enabled;
    statementExpand.setAttribute('aria-expanded', mobileStatementOpen);
    statementExpand.querySelector('span').textContent = mobileStatementOpen ? '收起作品說明' : '展開作品說明';
    detail.classList.toggle('statement-expanded', mobileStatementOpen);
    syncStatementDismiss();
    if (enabled) measureMobileStatement();
    detail.classList.toggle('mobile-sheet-ready', enabled);
  }

  function showStatement(open) {
    statementOpen = fullscreen && open;
    wake();
    statement.hidden = fullscreen && !statementOpen;
    statementButton.setAttribute('aria-expanded', statementOpen);
    labelControl(statementButton, statementOpen ? '收起說明' : '展開說明');
    detail.classList.toggle('has-statement', statementOpen);
    syncStatementDismiss();
  }

  function setFullscreen(value) {
    fullscreen = value;
    wake();
    detail.classList.toggle('is-fullscreen', value);
    fullscreenButton.setAttribute('aria-pressed', value);
    labelControl(fullscreenButton, value ? '退出全螢幕' : '全螢幕');
    statementButton.hidden = !value;
    showStatement(false);
    detail.classList.remove('mobile-sheet-ready');
    setMobileStatement(false);
  }

  function exitFullscreen() {
    setFullscreen(false);
    if (document.fullscreenElement === detail) document.exitFullscreen().catch(() => {});
  }

  function toggleFullscreen() {
    if (fullscreen) {
      exitFullscreen();
      return;
    }
    setFullscreen(true);
    if (detail.requestFullscreen) detail.requestFullscreen().catch(() => {});
  }

  function clearScreenshot() {
    shareSnapshot?.release();
    shareSnapshot = screenshotFile = undefined;
    for (const link of [shareDownload, shareDownload8K]) {
      if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
      link.removeAttribute('href');
      link.hidden = true;
    }
    shareImage.width = 0;
    shareImage.hidden = shareCreate8K.hidden = shareNative.hidden = true;
  }

  function paintShare(output, work, snapshot, width, preview = false) {
    const scale = width / 3840;
    const plain = element('format').value === 'plain';
    const social = element('format').value === 'social';
    const margin = plain ? 0 : 120, top = plain ? 0 : social ? 600 : 360, artworkWidth = 3840 - 2 * margin;
    const artworkHeight = Math.round(snapshot.canvas.height / snapshot.canvas.width * artworkWidth);
    output.width = width;
    output.height = social ? width * 1.25 : Math.round((top + artworkHeight + margin) * scale);
    const ink = output.getContext('2d', { alpha: false });
    ink.scale(scale, scale);
    ink.fillStyle = '#171819';
    ink.fillRect(0, 0, output.width / scale, output.height / scale);
    ink.fillStyle = '#f4f1ea';
    ink.font = '128px Georgia, serif';
    ink.fillText(work.english, margin, 162, 3300);
    ink.fillStyle = '#dedad0';
    ink.font = '80px "Microsoft JhengHei", "PingFang TC", sans-serif';
    ink.fillText(work.chinese, margin, 274);
    ink.fillStyle = '#f9dcb9';
    ink.textAlign = 'right';
    ink.font = '72px ui-monospace, monospace';
    ink.fillText('Seed ' + snapshot.seed, output.width / scale - margin, 274);
    if (social) {
      ink.textAlign = 'left';
      ink.fillText('慣性　/　' + versionName(work, currentPreset), margin, 4480);
      ink.font = '56px ui-monospace, monospace';
      ink.fillText(artworkUrl(work, snapshot.seed, currentPreset), margin, 4620, 3600);
    }
    ink.imageSmoothingQuality = 'high';
    if (preview) {
      ink.drawImage(snapshot.canvas, margin, top, artworkWidth, artworkHeight);
    } else {
      ink.resetTransform();
      snapshot.paint(ink, margin * scale, top * scale, artworkWidth * scale, artworkHeight * scale);
    }
  }

  async function prepareShare(width) {
    if (!shareSnapshot || !shareDialog.open || encodingScreenshot) return;
    const snapshot = shareSnapshot;
    const work = active;
    const large = width === 7680;
    const link = large ? shareDownload8K : shareDownload;
    element('format').disabled = true;
    encodingScreenshot = captureButton.disabled = shareCreate8K.disabled = true;
    shareStatus.textContent = large ? '正在產生 8K PNG…' : '正在產生 4K PNG…';
    const output = document.createElement('canvas');
    try {
      // Show the preview or progress message before the synchronous redraw.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (shareSnapshot !== snapshot || !shareDialog.open) return;
      paintShare(output, work, snapshot, width);
      const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
      if (shareSnapshot !== snapshot || !shareDialog.open) return;
      if (!blob) throw new Error('PNG encoding failed');
      const filename = work.id + '-' + snapshot.seed + '-' + width + '.png';
      screenshotFile = new File([blob], filename, { type: 'image/png' });
      link.href = URL.createObjectURL(screenshotFile);
      link.download = filename;
      link.hidden = false;
      if (large) shareCreate8K.hidden = true;
      shareNative.hidden = !navigator.canShare?.({ files: [screenshotFile] });
      shareStatus.textContent = width + ' × ' + output.height + ' PNG · Seed ' + snapshot.seed;
    } catch {
      if (shareSnapshot === snapshot && shareDialog.open) {
        shareStatus.textContent = large && !shareDownload.hidden
          ? '8K 圖片未能產生，仍可下載 4K PNG。'
          : '圖片未能產生，請關閉後再試一次。';
      }
    } finally {
      output.width = 0;
      element('format').disabled = false;
      encodingScreenshot = shareCreate8K.disabled = false;
      captureButton.disabled = !ready;
    }
  }

  function allow8K() {
    return !matchMedia('(max-width: 700px), (pointer: coarse)').matches && (navigator.deviceMemory ?? 8) >= 4;
  }

  function capture() {
    if (!ready || !active || encodingScreenshot || shareDialog.open) return;
    clearScreenshot();
    shareSnapshot = viewer.contentWindow.P5Hub.exhibitionSnapshot();
    const canUse8K = allow8K();
    element('format').value = 'card';
    element('copy').textContent = '複製作品連結';
    shareDialog.showModal();
    try {
      if (!shareSnapshot) throw new Error('Artwork has not rendered');
      score?.mute();
      paintShare(shareImage, active, shareSnapshot, 960, true);
      shareImage.setAttribute('aria-label', active.chinese + '的截圖預覽，種子 ' + shareSnapshot.seed);
      shareImage.hidden = false;
      shareCreate8K.hidden = !canUse8K;
      prepareShare(3840);
    } catch {
      clearScreenshot();
      shareStatus.textContent = '截圖未能產生，請等作品載入後再試一次。';
    }
  }

  function show(work, focus = false, requestedSeed, requestedPreset) {
    const final = work && P5HubVideoBatch.find(item => item.id === work.id);
    const seed = P5HubParseSeed(requestedSeed) ?? final?.seed;
    const versions = [P5HubExhibitionBatch, P5HubRevisedExhibitionBatch, P5HubPreviousExhibitionBatch, P5HubVideoBatch];
    const preset = work && (versions.map(batch => batch.find(c => c.id === work.id).preset)
      .find(id => id === requestedPreset) ?? work.preset);
    if (work && work === active && seed === currentSeed && preset === currentPreset) {
      recordSeed(seed);
      return;
    }
    const previous = active;
    session?.close();
    enter.disabled = element('heart').disabled = true;
    document.querySelectorAll('.statement details').forEach(d => d.open = false);
    document.querySelectorAll('.card video').forEach(v => {
      v.pause();
      v.hidden = true;
      v.closest('.card').classList.remove('is-playing');
    });
    if (shareDialog.open) shareDialog.close();
    wake();
    clearScreenshot();
    if (fullscreen && !work) exitFullscreen();
    else if (fullscreen) showStatement(false);
    stopScore();
    ready = false;
    active = work;
    if (work) stopGalleryMotion();
    currentPreset = preset;
    currentSeed = work ? seed : undefined;
    element('gallery').hidden = Boolean(work);
    detail.hidden = !work;
    document.body.classList.toggle('viewing', Boolean(work));
    reflectPause(false);
    pauseButton.disabled = soundButton.disabled = reseedButton.disabled = captureButton.disabled = true;
    autoSeedButton.hidden = true;
    if (!work) {
      setMobileStatement(false);
      viewer.contentWindow.location.replace('about:blank');
      document.title = galleryTitle;
      document.body.style.removeProperty('--art-background');
      resumeGallery(previous);
      if (focus && previous) document.getElementById('card-' + previous.id).focus();
      return;
    }

    channel = String(performance.now());
    const query = new URLSearchParams({
      id: work.id, preset, seed, channel, exhibition: '1'
    });
    const image = preset === final.preset ? 'exhibition-images/' + work.image : artworkImage(work, preset);
    const i = works.indexOf(work);
    element('number').textContent = '0' + (i + 1) + '　/　04';
    element('seed').textContent = versionName(work, preset) + '　SEED ' + seed;
    for (const [id, offset] of [['prev',3],['next',1]]) {
      const other = works[(i + offset) % 4];
      element(id).href = artworkUrl(other);
      element(id).onclick = e => follow(e, other);
    }
    const research = element('research');
    research.innerHTML = InertiaScenes.notes[i];
    for (const link of research.querySelectorAll('a[href]')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    statement.scrollTop = 0;
    statementContent.scrollTop = 0;
    document.title = work.chinese + ' · ' + galleryTitle;
    document.body.style.setProperty('--art-background', 'url("' + image + '")');
    element('work-english').textContent = work.english;
    element('work-title').textContent = work.chinese;
    element('theme').textContent = '融入議題｜' + work.issue;
    element('concept').textContent = work.concept;
    detail.classList.remove('mobile-sheet-ready');
    setMobileStatement(false);
    element('loading').textContent = '作品載入中…';
    element('loading').hidden = false;
    soundStatus.hidden = true;
    viewer.title = work.chinese + '的作品動畫';
    viewer.contentWindow.location.replace(new URL('template.html?' + query, base.href));
    window.scrollTo(0, 0);
    if (focus) element('work-title').focus({ preventScroll: true });
  }

  function showLocation(focus = false) {
    const query = new URLSearchParams(location.search);
    const path = location.pathname.replace(/index\.html$/, '');
    const index = slugs.findIndex(slug => path === new URL('work/' + slug + '/', root).pathname);
    show(works[index], focus, query.get('seed'), query.get('preset'));
  }

  function navigate(work) {
    history.pushState(null, '', artworkUrl(work));
    showLocation(true);
  }

  function follow(event, work) {
    if (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(work);
    if (work && wantsSound) enableSound();
  }

  function card(work, preview = true) {
    const link = document.createElement('a');
    link.id = 'card-' + work.id;
    link.className = 'card';
    link.href = artworkUrl(work);
    link.addEventListener('click', event => follow(event, work));
    const photo = document.createElement('img');
    photo.src = artworkImage(work);
    photo.width = photo.height = 768;
    photo.alt = '';
    const caption = document.createElement('div');
    caption.className = 'card-caption';
    const english = document.createElement('span');
    english.className = 'card-english';
    english.lang = 'en';
    english.textContent = work.english;
    const chinese = document.createElement('span');
    chinese.className = 'card-chinese';
    chinese.textContent = work.chinese;
    caption.dataset.no = '0' + (works.indexOf(work) + 1);
    caption.append(chinese, english);
    link.append(photo);
    if (preview) {
      const video = document.createElement('video');
      video.muted = video.loop = video.playsInline = true;
      video.setAttribute('aria-hidden','true');
      video.preload = 'none';
      link.append(video);
    }
    link.append(caption);
    return link;
  }

  const rail = element('works');
  const track = element('works-track');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const copies = 2;
  const autoDelay = 8500;
  const interactionDelay = 6000;
  let galleryIndex = 0;
  let galleryPlaying = !motion.matches;
  let galleryTimer, wheelTimer, galleryFrame = 0;
  let stride = 0, firstCenter = 0;
  let position = 0, destination = 0, lastGalleryFrame;
  let wheelActive = false, wheelStart = 0, drag;
  let lastManualInput = -Infinity, suppressClickUntil = 0;
  let autoMoving = false, previewCard, previewRequest = 0;
  const galleryCards = [];
  const railCards = [];
  const dots = [];
  const wrapIndex = index => ((index % works.length) + works.length) % works.length;

  function stopGalleryPreview() {
    previewRequest++;
    if (!previewCard) return;
    previewCard.querySelector('video').pause();
    previewCard.classList.remove('is-playing');
    previewCard = undefined;
  }

  function paintGallery() {
    if (!stride) return;
    const wrapped = wrapIndex(position);
    // The repeated sets look identical on both sides of the seam. Only the
    // visual position wraps, so fast input never runs out of scrollable space.
    track.style.transform = 'translateX(' + (rail.clientWidth / 2 - firstCenter - wrapped * stride) + 'px)';
    const nextIndex = wrapIndex(Math.round(wrapped));
    if (galleryIndex !== nextIndex || dots[nextIndex].getAttribute('aria-current') !== 'true') {
      galleryIndex = nextIndex;
      for (const card of railCards) card.classList.toggle('is-current', Number(card.dataset.index) === nextIndex);
      dots.forEach((dot, index) => dot.setAttribute('aria-current', index === nextIndex ? 'true' : 'false'));
    }
  }

  function measureGallery() {
    if (!rail.clientWidth || !galleryCards.length) return;
    const first = galleryCards[0].getBoundingClientRect();
    const repeated = railCards[(copies + 1) * works.length].getBoundingClientRect();
    stride = (repeated.left - first.left) / works.length;
    firstCenter = first.left - track.getBoundingClientRect().left + first.width / 2;
    paintGallery();
  }

  function movingGallery() {
    return wheelActive || Boolean(drag) || Math.abs(destination - position) > .002;
  }

  function reflectGallery() {
    const button = element('gallery-auto');
    const label = galleryPlaying ? '暫停自動播放' : '繼續自動播放';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', galleryPlaying);
    if (!galleryPlaying || active || document.hidden || element('shelf').open || movingGallery()) {
      stopGalleryPreview();
      return;
    }
    const selected = galleryCards[galleryIndex];
    if (!selected || selected === previewCard) return;
    stopGalleryPreview();
    previewCard = selected;
    const request = ++previewRequest;
    const video = selected.querySelector('video');
    video.hidden = false;
    video.src ||= 'exhibition-images/' + works[galleryIndex].preset + '.mp4';
    video.play().then(() => {
      if (request === previewRequest && previewCard === selected) selected.classList.add('is-playing');
      else if (previewCard !== selected) video.pause();
    }).catch(() => {});
  }

  function scheduleGallery() {
    clearTimeout(galleryTimer);
    if (!galleryPlaying || active || document.hidden || element('shelf').open || movingGallery()) return;
    const delay = Math.max(autoDelay, lastManualInput + interactionDelay - performance.now());
    galleryTimer = setTimeout(() => {
      if (movingGallery() || performance.now() - lastManualInput < interactionDelay || !galleryPlaying) {
        scheduleGallery();
        return;
      }
      moveGallery(1, true);
    }, delay);
  }

  function stopGalleryMotion() {
    clearTimeout(galleryTimer);
    clearTimeout(wheelTimer);
    cancelAnimationFrame(galleryFrame);
    galleryFrame = 0;
    lastGalleryFrame = undefined;
    wheelActive = autoMoving = false;
    drag = undefined;
    destination = position;
    rail.classList.remove('is-moving', 'is-dragging');
    stopGalleryPreview();
  }

  function finishGalleryMotion() {
    if (wheelActive || drag) return;
    position = destination = wrapIndex(Math.round(destination));
    autoMoving = false;
    rail.classList.remove('is-moving');
    paintGallery();
    reflectGallery();
    scheduleGallery();
  }

  function animateGallery(now) {
    galleryFrame = 0;
    if (active || document.hidden || drag) return;
    const elapsed = Math.min(50, now - (lastGalleryFrame ?? now - 16.7));
    lastGalleryFrame = now;
    const timeConstant = wheelActive ? 24 : 76;
    position += (destination - position) * (1 - Math.exp(-elapsed / timeConstant));
    if (Math.abs(destination - position) < .002) {
      position = destination;
      lastGalleryFrame = undefined;
      paintGallery();
      finishGalleryMotion();
      return;
    }
    paintGallery();
    galleryFrame = requestAnimationFrame(animateGallery);
  }

  function startGalleryMotion(smooth = true) {
    clearTimeout(galleryTimer);
    stopGalleryPreview();
    rail.classList.add('is-moving');
    if (!smooth || motion.matches) {
      cancelAnimationFrame(galleryFrame);
      galleryFrame = 0;
      position = destination;
      paintGallery();
      finishGalleryMotion();
    } else if (!galleryFrame) {
      lastGalleryFrame = undefined;
      galleryFrame = requestAnimationFrame(animateGallery);
    }
  }

  function centerGallery(index, smooth = true) {
    if (active || !galleryCards.length) return;
    const current = Math.round(position);
    let difference = wrapIndex(index) - wrapIndex(current);
    if (difference > works.length / 2) difference -= works.length;
    if (difference < -works.length / 2) difference += works.length;
    stopGalleryMotion();
    lastManualInput = performance.now();
    destination = current + difference;
    startGalleryMotion(smooth);
  }

  function moveGallery(direction, automatic = false) {
    if (active || element('shelf').open) return;
    const current = Math.round(destination);
    stopGalleryMotion();
    if (!automatic) lastManualInput = performance.now();
    autoMoving = automatic;
    destination = current + direction;
    startGalleryMotion();
  }

  function resumeGallery(previous) {
    measureGallery();
    centerGallery(previous ? works.indexOf(previous) : galleryIndex, false);
  }

  function attachGallery() {
    function appendTile(index, clone = false) {
      const tile = card(works[index], !clone);
      tile.dataset.index = index;
      if (clone) {
        tile.removeAttribute('id');
        tile.setAttribute('aria-hidden', 'true');
        tile.tabIndex = -1;
      } else {
        galleryCards.push(tile);
        tile.addEventListener('focus', () => {
          if (tile.matches(':focus-visible')) centerGallery(index, false);
        });
      }
      railCards.push(tile);
      track.append(tile);
    }
    for (let i = 0; i < copies * works.length; i++) appendTile(i % works.length, true);
    works.forEach((work, index) => {
      appendTile(index);
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', work.chinese);
      dot.textContent = String(index + 1).padStart(2, '0');
      dot.onclick = () => centerGallery(index);
      dots.push(dot);
      element('gallery-pagination').append(dot);
    });
    for (let i = 0; i < copies * works.length; i++) appendTile(i % works.length, true);
    element('gallery').addEventListener('wheel', event => {
      if (active || element('shelf').open || event.ctrlKey || event.metaKey ||
          event.target.closest('dialog') || !stride || drag) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      if (!wheelActive) {
        stopGalleryMotion();
        wheelStart = destination;
        wheelActive = true;
      }
      lastManualInput = performance.now();
      destination += delta * (event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? rail.clientWidth : 1) / stride;
      startGalleryMotion();
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        wheelActive = false;
        const travel = destination - wheelStart;
        const nearest = Math.round(destination);
        destination = nearest === Math.round(wheelStart) && Math.abs(travel) > .12 ?
          nearest + Math.sign(travel) : nearest;
        startGalleryMotion();
      }, 160);
    }, { passive: false });

    rail.addEventListener('dragstart', event => event.preventDefault());
    rail.addEventListener('pointerdown', event => {
      if (active || !event.isPrimary || event.button !== 0 || !stride) return;
      stopGalleryMotion();
      suppressClickUntil = 0;
      lastManualInput = performance.now();
      drag = { id: event.pointerId, x: event.clientX, startX: event.clientX,
        startY: event.clientY, origin: position, time: event.timeStamp, velocity: 0, moved: false };
    });
    rail.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved) {
        if (Math.abs(event.clientX - drag.startX) < 5) return;
        if (Math.abs(event.clientY - drag.startY) > Math.abs(event.clientX - drag.startX)) return;
        drag.moved = true;
        rail.classList.add('is-dragging', 'is-moving');
        rail.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
      const change = (drag.x - event.clientX) / stride;
      const elapsed = Math.max(1, event.timeStamp - drag.time);
      drag.velocity = .35 * drag.velocity + .65 * change / elapsed;
      drag.x = event.clientX;
      drag.time = event.timeStamp;
      lastManualInput = performance.now();
      position = destination += change;
      paintGallery();
    });
    function finishDrag(event) {
      if (drag?.id !== event.pointerId) return;
      const finished = drag;
      drag = undefined;
      rail.classList.remove('is-dragging');
      lastManualInput = performance.now();
      const travel = position - finished.origin;
      const velocity = event.timeStamp - finished.time < 100 && event.type !== 'pointercancel' ? finished.velocity : 0;
      const momentum = Math.max(-3, Math.min(3, velocity * 150));
      destination = Math.round(position + momentum);
      if (finished.moved) {
        suppressClickUntil = performance.now() + 400;
        if (destination === Math.round(finished.origin) && Math.abs(travel) > .12) destination += Math.sign(travel);
      }
      startGalleryMotion();
    }
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    rail.addEventListener('lostpointercapture', event => {
      // Touch initially captures to the image. Transferring capture to the
      // rail must not end the gesture when that image loses capture.
      if (event.target === rail) finishDrag(event);
    });
    rail.addEventListener('click', event => {
      if (performance.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    element('gallery-prev').onclick = () => moveGallery(-1);
    element('gallery-next').onclick = () => moveGallery(1);
    element('gallery-auto').onclick = () => {
      galleryPlaying = !galleryPlaying;
      lastManualInput = performance.now();
      if (!galleryPlaying && autoMoving) {
        stopGalleryMotion();
        destination = Math.round(position);
        startGalleryMotion();
      }
      reflectGallery();
      scheduleGallery();
    };
    motion.addEventListener('change', event => {
      if (event.matches) {
        galleryPlaying = false;
        if (!drag) centerGallery(galleryIndex, false);
      }
      reflectGallery();
      scheduleGallery();
    });
    document.addEventListener('visibilitychange', () => {
      if (active) return;
      if (document.hidden) stopGalleryMotion();
      else centerGallery(galleryIndex, false);
    });
    element('shelf').addEventListener('close', () => centerGallery(galleryIndex, false));
    new ResizeObserver(() => {
      if (!active && rail.clientWidth) measureGallery();
    }).observe(rail);
  }

  function shortcut(key) {
    if (session) return;
    if (key === 'step-back' || key === 'step-forward') {
      element(key === 'step-back' ? 'prev' : 'next').click();
      return;
    }
    if (key === 'pause') togglePlayback();
    if (key === 'new-seed') command(key);
    if (key === 'escape' && active) {
      if (fullscreen) exitFullscreen();
      else if (mobileStatementOpen) setMobileStatement(false);
      else navigate();
    }
  }

  function wake() {
    detail.classList.remove('idle');
    clearTimeout(idle);
    if (fullscreen) idle = setTimeout(() => {
      if (!statementOpen && !shareDialog.open) detail.classList.add('idle');
    }, 3000);
  }
  for (const type of ['pointerdown','pointermove','keydown']) document.addEventListener(type, wake);
  document.addEventListener('visibilitychange', () => {
    if (!session) command('freeze-preview', { enabled: document.hidden });
    if (document.hidden) score?.mute();
  });
  volume.oninput = () => {
    put('exhibition:volume', volume.value);
    outputGain?.gain.setTargetAtTime(volume.value / 100, audioContext.currentTime, .04);
  };

  function syncLoop() {
    command('exhibition-auto-seed', { enabled: autoSeed });
  }
  function togglePlayback() {
    command('pause');
  }

  enter.onclick = () => {
    if (!ready || session) return;
    command('freeze-preview', { enabled: true });
    score?.mute();
    if (wantsSound) {
      audioContext ??= P5HubScore.context();
      audioContext.resume().catch(() => {});
    }
    session = InertiaPlayer(experience, {
      work: active, index: works.indexOf(active), preset: currentPreset, seed: currentSeed,
      context: audioContext, sound: wantsSound, volume: volume.value / 100,
      onClose() {
        session = undefined;
        command('freeze-preview', { enabled: document.hidden });
        (statementMore.hidden ? statementExpand : enter).focus({ preventScroll: true });
        wake();
      }
    });
  };

  let swipe;
  const area = element('detail');
  area.addEventListener('touchstart', e => {
    swipe = !session && !shareDialog.open && !e.target.closest('input,button,a,dialog,.statement') && e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  area.addEventListener('touchend', e => {
    if (!swipe || session) return;
    const dx = e.changedTouches[0].clientX - swipe.clientX;
    const dy = e.changedTouches[0].clientY - swipe.clientY;
    swipe = null;
    if (Math.abs(dx) > 54 && Math.abs(dy) < Math.abs(dx) * .6) shortcut(dx < 0 ? 'step-forward' : 'step-back');
  });
  area.addEventListener('touchcancel', () => { swipe = null; }, { passive: true });

  function favoriteIndex() {
    return favorites.findIndex(f => f.id === active?.id && f.preset === currentPreset && f.seed === currentSeed);
  }
  function reflectHeart() {
    const saved = favoriteIndex() >= 0;
    element('heart').textContent = saved ? '♥ 已收藏' : '♡ 收藏';
    element('heart').setAttribute('aria-pressed', saved);
    element('saved-count').textContent = favorites.length || '';
  }
  function persist(list) {
    if (!put(savedKey, JSON.stringify(list))) {
      alert('無法儲存，請檢查瀏覽器的儲存空間與權限。');
      return;
    }
    favorites = list;
    reflectHeart();
  }
  element('heart').onclick = () => {
    const i = favoriteIndex();
    if (i >= 0) return persist(favorites.filter((_, j) => i !== j));
    const canvas = viewer.contentDocument.querySelector('canvas');
    const thumb = document.createElement('canvas');
    thumb.width = thumb.height = 196;
    thumb.getContext('2d').drawImage(canvas, 0, 0, 196, 196);
    persist([{ id: active.id, preset: currentPreset, seed: currentSeed, image: thumb.toDataURL('image/webp', .79) }, ...favorites]);
  };
  function renderShelf() {
    const list = element('saved');
    list.replaceChildren();
    if (!favorites.length) list.textContent = '尚無收藏。進入作品後按 ♡ 收藏種子。';
    for (const item of favorites) {
      const work = works.find(w => w.id === item.id);
      const entry = document.createElement('div');
      const img = document.createElement('img');
      img.src = item.image;
      img.alt = work.chinese;
      const a = document.createElement('a');
      a.href = artworkUrl(work, item.seed, item.preset);
      a.append(img, work.chinese, document.createElement('br'), versionName(work, item.preset) + ' · ' + item.seed);
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        element('shelf').close();
        history.pushState(null, '', a.href);
        showLocation(true);
        if (wantsSound) enableSound();
      };
      const remove = document.createElement('button');
      remove.textContent = '移除';
      remove.onclick = () => { persist(favorites.filter(f => f !== item)); renderShelf(); };
      entry.append(a, remove);
      list.append(entry);
    }
  }
  element('collection').onclick = () => {
    stopGalleryMotion();
    renderShelf();
    element('shelf').showModal();
    reflectGallery();
    scheduleGallery();
  };
  reflectHeart();
  element('format').onchange = () => {
    for (const link of [shareDownload, shareDownload8K]) {
      if (link.href) URL.revokeObjectURL(link.href);
      link.removeAttribute('href');
      link.hidden = true;
    }
    shareNative.hidden = true;
    shareCreate8K.hidden = !allow8K();
    paintShare(shareImage, active, shareSnapshot, 960, true);
    prepareShare(3840);
  };
  element('copy').onclick = async () => {
    const url = artworkUrl(active, shareSnapshot.seed, currentPreset);
    try {
      await navigator.clipboard.writeText(url);
      element('copy').textContent = '已複製連結';
    } catch { prompt('作品連結', url); }
  };

  attachGallery();
  element('back').addEventListener('click', event => follow(event));
  pauseButton.addEventListener('click', togglePlayback);
  reseedButton.addEventListener('click', () => command('new-seed'));
  autoSeedButton.addEventListener('click', () => {
    autoSeed = !autoSeed;
    autoSeedButton.setAttribute('aria-pressed', autoSeed);
    syncLoop();
  });
  captureButton.addEventListener('click', capture);
  shareCreate8K.addEventListener('click', () => prepareShare(7680));
  shareDialog.addEventListener('close', () => {
    if (!shareDialog.open) clearScreenshot();
    wake();
  });
  shareNative.addEventListener('click', async () => {
    if (!screenshotFile) return;
    try {
      await navigator.share({ files: [screenshotFile] });
    } catch (error) {
      if (error.name !== 'AbortError') shareStatus.textContent = '無法開啟分享，可下載 PNG。';
    }
  });
  fullscreenButton.addEventListener('click', toggleFullscreen);
  statementButton.addEventListener('click', () => showStatement(!statementOpen));
  statementExpand.addEventListener('click', () => setMobileStatement(!mobileStatementOpen));
  statementContent.addEventListener('click', event => {
    if (!statementExpand.hidden && !mobileStatementOpen && !event.target.closest('button,a,input,summary,label,select,textarea')) {
      setMobileStatement(true);
    }
  });
  statementDismiss.addEventListener('click', () => {
    if (fullscreen) {
      showStatement(false);
      statementButton.focus({ preventScroll: true });
    } else {
      setMobileStatement(false);
      statementExpand.focus({ preventScroll: true });
    }
  });
  mobileLayout.addEventListener('change', () => {
    detail.classList.remove('mobile-sheet-ready');
    setMobileStatement(false);
  });
  const statementSizer = new ResizeObserver(measureMobileStatement);
  for (const target of [detailGrid, statementContent, statementExpand, element('concept')]) statementSizer.observe(target);
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === detail) {
      nativeFullscreen = true;
      if (!fullscreen) exitFullscreen();
    } else if (nativeFullscreen) {
      nativeFullscreen = false;
      setFullscreen(false);
    }
  });
  soundButton.addEventListener('click', () => {
    if (score || soundRequest) {
      wantsSound = false;
      put('exhibition:sound','off');
      stopScore();
    } else {
      enableSound();
    }
  });

  window.addEventListener('message', event => {
    const data = event.data;
    if (!active || event.source !== viewer.contentWindow || event.origin !== origin ||
        data?.hub !== 'runner' || data.channel !== channel) return;
    switch (data.kind) {
      case 'ready':
        ready = true;
        enter.disabled = element('heart').disabled = false;
        if (document.hidden) command('freeze-preview', { enabled: true });
        recordSeed(data.seed);
        pauseButton.disabled = soundButton.disabled = reseedButton.disabled = false;
        captureButton.disabled = encodingScreenshot;
        autoSeedButton.hidden = data.values.loopMode !== 'new';
        autoSeedButton.setAttribute('aria-pressed', autoSeed);
        syncLoop();
        reflectPause(data.paused);
        element('loading').hidden = true;
        send({ kind: 'preview', zoom: 100, presenting: true });
        connectScore();
        break;
      case 'activity': wake(); break;
      case 'settings':
        if (data.command === 'new-seed' || data.command === 'loop-seed') recordSeed(data.seed);
        break;
      case 'pause':
        reflectPause(data.paused);
        if (paused) score?.mute();
        break;
      case 'score':
        if (!document.hidden && !shareSnapshot && !session) score?.update(data);
        break;
      case 'shortcut':
        if (!shareDialog.open) shortcut(data.command);
        break;
      case 'error':
        element('loading').textContent = data.text;
        break;
    }
  });

  window.addEventListener('keydown', event => {
    if (session || shareDialog.open || element('shelf').open) return;
    const key = P5HubKey(event);
    if (!active && (key === 'step-back' || key === 'step-forward')) {
      event.preventDefault();
      moveGallery(key === 'step-back' ? -1 : 1);
      return;
    }
    if (active && (key === 'step-back' || key === 'step-forward' || key === 'pause' || key === 'new-seed' || key === 'escape')) {
      event.preventDefault();
      shortcut(key);
    }
  });
  window.addEventListener('popstate', () => showLocation(true));
  showLocation();
})();

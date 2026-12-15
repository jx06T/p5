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

  const element = id => document.getElementById(id);
  const viewer = element('viewer');
  const detail = element('detail');
  const statement = element('statement');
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
  let active, currentSeed, channel, ready, paused, audioContext, soundRequest, score;
  let wantsSound = true;
  let autoSeed = true;
  let fullscreen = false;
  let nativeFullscreen = false;
  let statementOpen = false;
  let shareSnapshot, screenshotFile;
  let encodingScreenshot = false;

  function artworkUrl(work) {
    return work ? '?work=' + encodeURIComponent(work.id) : 'exhibition.html';
  }

  function artworkImage(work) {
    return 'exhibition-images/' + work.image;
  }

  function recordSeed(value) {
    const seed = P5HubParseSeed(value);
    if (!active || seed === undefined) return;
    currentSeed = seed;
    const url = new URL(location.href);
    if (url.searchParams.get('seed') === String(seed)) return;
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
    score?.close();
    score = undefined;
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
      score = P5HubScore.create(audioContext, audioContext.destination, active.id, .68, reference);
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

  function showStatement(open) {
    statementOpen = fullscreen && open;
    statement.hidden = fullscreen && !statementOpen;
    statementButton.setAttribute('aria-expanded', statementOpen);
    labelControl(statementButton, statementOpen ? '收起說明' : '展開說明');
    detail.classList.toggle('has-statement', statementOpen);
  }

  function setFullscreen(value) {
    fullscreen = value;
    detail.classList.toggle('is-fullscreen', value);
    fullscreenButton.setAttribute('aria-pressed', value);
    labelControl(fullscreenButton, value ? '退出全螢幕' : '全螢幕');
    statementButton.hidden = !value;
    showStatement(false);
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
    const margin = 120, top = 360, artworkWidth = 3600;
    const artworkHeight = Math.round(snapshot.canvas.height / snapshot.canvas.width * artworkWidth);
    output.width = width;
    output.height = Math.round((top + artworkHeight + margin) * scale);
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
      encodingScreenshot = shareCreate8K.disabled = false;
      captureButton.disabled = !ready;
    }
  }

  function capture() {
    if (!ready || !active || encodingScreenshot || shareDialog.open) return;
    clearScreenshot();
    shareSnapshot = viewer.contentWindow.P5Hub.exhibitionSnapshot();
    const canUse8K = !matchMedia('(max-width: 700px), (pointer: coarse)').matches &&
      (navigator.deviceMemory ?? 8) >= 4;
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

  function show(work, focus = false, requestedSeed) {
    const final = work && P5HubVideoBatch.find(item => item.id === work.id);
    const seed = P5HubParseSeed(requestedSeed) ?? final?.seed;
    if (work && work === active && seed === currentSeed) {
      recordSeed(seed);
      return;
    }
    const previous = active;
    if (shareDialog.open) shareDialog.close();
    clearScreenshot();
    if (fullscreen) exitFullscreen();
    stopScore();
    ready = false;
    active = work;
    currentSeed = work ? seed : undefined;
    element('gallery').hidden = Boolean(work);
    detail.hidden = !work;
    document.body.classList.toggle('viewing', Boolean(work));
    reflectPause(false);
    pauseButton.disabled = soundButton.disabled = reseedButton.disabled = captureButton.disabled = true;
    autoSeedButton.hidden = true;
    if (!work) {
      viewer.removeAttribute('src');
      document.title = galleryTitle;
      document.body.style.removeProperty('--art-background');
      if (focus && previous) document.getElementById('card-' + previous.id).focus();
      return;
    }

    channel = String(performance.now());
    const query = new URLSearchParams({
      id: work.id, preset: final.preset, seed, channel, exhibition: '1'
    });
    const image = artworkImage(work);
    document.title = work.chinese + ' · ' + galleryTitle;
    document.body.style.setProperty('--art-background', 'url("' + image + '")');
    element('work-english').textContent = work.english;
    element('work-title').textContent = work.chinese;
    element('theme').textContent = '融入議題｜' + work.issue;
    element('concept').textContent = work.concept;
    element('loading').textContent = '作品載入中…';
    element('loading').hidden = false;
    soundStatus.hidden = true;
    viewer.title = work.chinese + '的作品動畫';
    viewer.src = 'template.html?' + query;
    window.scrollTo(0, 0);
    if (focus) element('work-title').focus({ preventScroll: true });
  }

  function showLocation(focus = false) {
    const query = new URLSearchParams(location.search);
    show(works.find(work => work.id === query.get('work')), focus, query.get('seed'));
  }

  function navigate(work) {
    history.pushState(null, '', artworkUrl(work));
    show(work, true);
  }

  function follow(event, work) {
    if (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(work);
    if (work && wantsSound) enableSound();
  }

  function card(work) {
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
    caption.className = 'card-caption glass';
    const english = document.createElement('span');
    english.className = 'card-english';
    english.lang = 'en';
    english.textContent = work.english;
    const chinese = document.createElement('span');
    chinese.className = 'card-chinese';
    chinese.textContent = work.chinese;
    caption.append(english, chinese);
    link.append(photo, caption);
    return link;
  }

  function shortcut(key) {
    if (key === 'pause' || key === 'new-seed') command(key);
    if (key === 'escape' && active) {
      if (fullscreen) exitFullscreen();
      else navigate();
    }
  }

  element('works').append(...works.map(card));
  element('back').addEventListener('click', event => follow(event));
  pauseButton.addEventListener('click', () => command('pause'));
  reseedButton.addEventListener('click', () => command('new-seed'));
  autoSeedButton.addEventListener('click', () => {
    autoSeed = !autoSeed;
    autoSeedButton.setAttribute('aria-pressed', autoSeed);
    command('exhibition-auto-seed', { enabled: autoSeed });
  });
  captureButton.addEventListener('click', capture);
  shareCreate8K.addEventListener('click', () => prepareShare(7680));
  shareDialog.addEventListener('close', () => {
    if (!shareDialog.open) clearScreenshot();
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
        recordSeed(data.seed);
        pauseButton.disabled = soundButton.disabled = reseedButton.disabled = false;
        captureButton.disabled = encodingScreenshot;
        autoSeedButton.hidden = data.values.loopMode !== 'new';
        autoSeedButton.setAttribute('aria-pressed', autoSeed);
        command('exhibition-auto-seed', { enabled: autoSeed });
        reflectPause(data.paused);
        element('loading').hidden = true;
        send({ kind: 'preview', zoom: 100, presenting: true });
        connectScore();
        break;
      case 'settings':
        if (data.command === 'new-seed' || data.command === 'loop-seed') recordSeed(data.seed);
        break;
      case 'pause':
        reflectPause(data.paused);
        if (paused) score?.mute();
        break;
      case 'score':
        if (!shareSnapshot) score?.update(data);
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
    if (shareDialog.open) return;
    const key = P5HubKey(event);
    if (active && (key === 'pause' || key === 'new-seed' || key === 'escape')) {
      event.preventDefault();
      shortcut(key);
    }
  });
  window.addEventListener('popstate', () => showLocation(true));
  showLocation();
})();

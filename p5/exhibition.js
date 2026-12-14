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
  const soundStatus = element('sound-status');
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;
  const galleryTitle = document.title;
  let active, channel, ready, paused, audioContext, soundRequest, score;
  let wantsSound = true;
  let fullscreen = false;
  let nativeFullscreen = false;
  let statementOpen = false;

  function artworkUrl(work) {
    return work ? '?work=' + encodeURIComponent(work.id) : 'exhibition.html';
  }

  function artworkImage(work) {
    return 'exhibition-images/' + work.image;
  }

  function send(message) {
    if (ready) viewer.contentWindow.postMessage({ hub: 'shell', channel, ...message }, target);
  }

  function command(name, extra = {}) {
    send({ kind: 'command', command: name, ...extra });
  }

  function reflectPause(value) {
    paused = Boolean(value);
    pauseButton.textContent = paused ? '繼續' : '暫停';
    pauseButton.setAttribute('aria-pressed', paused);
  }

  function reflectSound() {
    soundButton.setAttribute('aria-pressed', Boolean(score));
    soundButton.textContent = score ? '關閉聲音' : soundRequest ? '載入配樂…' : '開啟聲音';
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
    statementButton.textContent = statementOpen ? '收起說明' : '展開說明';
    detail.classList.toggle('has-statement', statementOpen);
  }

  function setFullscreen(value) {
    fullscreen = value;
    detail.classList.toggle('is-fullscreen', value);
    fullscreenButton.setAttribute('aria-pressed', value);
    fullscreenButton.textContent = value ? '退出全螢幕' : '全螢幕';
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

  function show(work, focus = false) {
    if (work === active && work) return;
    const previous = active;
    if (fullscreen) exitFullscreen();
    stopScore();
    ready = false;
    active = work;
    element('gallery').hidden = Boolean(work);
    detail.hidden = !work;
    document.body.classList.toggle('viewing', Boolean(work));
    reflectPause(false);
    pauseButton.disabled = soundButton.disabled = true;
    if (!work) {
      viewer.removeAttribute('src');
      document.title = galleryTitle;
      document.body.style.removeProperty('--art-background');
      if (focus && previous) document.getElementById('card-' + previous.id).focus();
      return;
    }

    const final = P5HubVideoBatch.find(item => item.id === work.id);
    channel = String(performance.now());
    const query = new URLSearchParams({
      id: work.id, preset: final.preset, seed: final.seed, channel, exhibition: '1'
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

  function resolveWork() {
    const id = new URLSearchParams(location.search).get('work');
    return works.find(work => work.id === id);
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
    if (key === 'pause') command('pause');
    if (key === 'escape' && active) {
      if (fullscreen) exitFullscreen();
      else navigate();
    }
  }

  element('works').append(...works.map(card));
  element('back').addEventListener('click', event => follow(event));
  pauseButton.addEventListener('click', () => command('pause'));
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
        pauseButton.disabled = soundButton.disabled = false;
        reflectPause(data.paused);
        element('loading').hidden = true;
        send({ kind: 'preview', zoom: 100, presenting: true });
        connectScore();
        break;
      case 'pause':
        reflectPause(data.paused);
        if (paused) score?.mute();
        break;
      case 'score':
        score?.update(data);
        break;
      case 'shortcut':
        shortcut(data.command);
        break;
      case 'error':
        element('loading').textContent = data.text;
        break;
    }
  });

  window.addEventListener('keydown', event => {
    const key = P5HubKey(event);
    if (active && (key === 'pause' || key === 'escape')) {
      event.preventDefault();
      shortcut(key);
    }
  });
  window.addEventListener('popstate', () => show(resolveWork(), true));
  show(resolveWork());
})();

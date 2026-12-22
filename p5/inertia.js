'use strict';

// The original viewer stays mounted and frozen while this dialog owns a stepped sketch.
window.InertiaPlayer = (dialog, options) => {
  const { work, index, preset, seed, onClose } = options;
  const rows = options.rows || InertiaScenes.load(index);
  const channel = crypto.getRandomValues(new Uint32Array(2)).join('-');
  const query = new URLSearchParams({ id:work.id, preset, seed, channel,
    exhibition:1, step:1, export:1, story:1, front:1 });
  dialog.className = '';
  dialog.dataset.scene = 'loading';
  dialog.innerHTML = `
    <iframe tabindex="-1" title="沉浸生成畫面"></iframe>
    <div class="veil"></div>
    <div class="frame" aria-live="polite"><p>載入作品中…</p></div>
    <header><button data-exit>←　返回作品</button><div>
      <button data-audio></button><button data-play>暫停</button>
    </div></header>
    <footer><button data-next hidden>點擊畫面繼續</button></footer>`;
  const $ = selector => dialog.querySelector(selector);
  const viewer = $('iframe'), frame = $('.frame'), next = $('[data-next]');
  const sound = $('[data-audio]'), play = $('[data-play]');
  const events = new AbortController();
  const listen = (target,type,fn) => target.addEventListener(type,fn,{signal:events.signal});
  let w, values, row, base, pos, time, elapsed, state, completedAt, ready, pending, lock, answer;
  let point, skipped = false, markTime, marked, seenPhoto, firstPrint, surfTime = 0;
  let playing = true, last, animation, closed = false, audible = options.sound;
  let context = options.context, score, gain, loading, audibleFrame;
  const scene = (action,value) => w.P5Hub.scene(action,value);
  const positionTime = position => values.duration * (.29 + .54 * (1 - (1 - position) ** 1.8));
  const run = dt => {
    state = w.P5HubRenderFrame(dt * 1000);
    time = state.score.time;
    return state;
  };
  const stopMusic = () => { score?.mute(); audibleFrame = false; };
  function music(data) {
    if (!score || !audible || !data) return;
    if (!audibleFrame && data.stage === 'flip') score.update({...data,stage:'quiet'});
    score.update(data);
    audibleFrame = true;
  }
  function setLevel() {
    if (!gain) return;
    gain.gain.setTargetAtTime((row?.volume ?? 1) * options.volume, context.currentTime, .09);
  }
  async function enable() {
    sound.textContent = audible ? '靜音' : '開啟聲音';
    if (!audible) { stopMusic(); return; }
    if (score || loading) return;
    loading = true;
    try {
      context ??= P5HubScore.context();
      await context.resume();
      const ref = await P5HubScore.prepare(context,work.id);
      if (closed) return;
      gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      score = P5HubScore.create(context,gain,work.id,1,ref);
      setLevel();
    } catch {
      audible = false;
      sound.textContent = '重試聲音';
    } finally { loading = false; }
  }
  function close() {
    if (closed) return;
    closed = true;
    events.abort();
    cancelAnimationFrame(animation);
    score?.close();
    gain?.disconnect();
    dialog.close();
    dialog.replaceChildren();
    onClose();
  }
  function toggle() {
    playing = !playing;
    play.textContent = playing ? '暫停' : '繼續播放';
    if (!playing) stopMusic();
    if (row) next.disabled = !playing;
    dialog.classList.toggle('stopped', !playing);
    last = performance.now();
  }
  function button(label, fn, parent=frame) {
    const el = document.createElement('button');
    el.textContent = label;
    el.onclick = fn;
    parent.append(el);
    return el;
  }
  function text(str, tag='p') {
    const el = document.createElement(tag);
    el.textContent = str;
    frame.append(el);
    return el;
  }
  function positionLine() {
    const scale = document.createElement('div');
    scale.className = 'journey';
    scale.innerHTML = '<input type="range" min="0" max="1000" step="1" aria-label="你在旅途中的位置" aria-describedby="journey-hint" aria-valuetext="尚未選擇"><div><span>剛出發</span><span>走了很遠</span></div><p id="journey-hint">點擊或拖曳圓點，選擇你的位置</p>';
    frame.append(scale);
    const input = scale.firstChild;
    function choose() {
      if (pending || !playing) return;
      point = Number(input.value)/1000;
      input.setAttribute('aria-valuetext', point < .33 ? '靠近剛出發' : point > .67 ? '靠近走了很遠' : '旅途中段');
      scale.classList.add('chosen');
      $('#journey-hint').textContent = '可再次拖曳調整位置';
    }
    input.oninput = input.onpointerup = choose;
    button('略過', () => {
      if (!canAct()) return;
      skipped = true;
      point = undefined;
      advance(true);
    }).className = 'skip';
  }
  function compare() {
    const tau = values.compression;
    const span = t => Math.log1p(10 / (t + tau));
    const chart = document.createElement('div');
    chart.className = 'decades';
    for (const t of [10,40]) {
      const bar = document.createElement('div');
      bar.textContent = t + '～' + (t+10) + ' 年';
      bar.style.setProperty('--span', span(t)/span(10)*100+'%');
      chart.append(bar);
    }
    frame.append(chart);
  }
  function coastPhotos() {
    const photo = document.createElement('div');
    photo.className = 'coast';
    const images = [row.media, row.second].map((url,i) => {
      const image = new Image();
      image.alt = i ? '2024 年的沿岸濕地' : '1985 年的沿岸濕地';
      image.src = url;
      photo.append(image);
      return image;
    });
    frame.append(photo);
    const date = text('1985.08.31　·　Landsat 5');
    let recent = false;
    const change = button('看 2024　→', () => {
      if (!canAct()) return;
      recent = !recent;
      photo.classList.toggle('recent',recent);
      date.textContent = recent ? '2024.10.21　·　Landsat 9' : '1985.08.31　·　Landsat 5';
      change.textContent = recent ? '←　回看 1985' : '看 2024　→';
      seenPhoto = true;
      lock = Math.max(.4,row.fade);
    });
    change.disabled = true;
    Promise.all(images.map(img=>img.decode())).then(()=>change.disabled=false).catch(()=>{
      date.textContent = '影像載入失敗，請檢查來源或重新載入。';
      change.hidden = true;
      seenPhoto = true;
    });
  }
  function show(i) {
    if (!rows[i]) return close();
    row = rows[pos=i];
    base = InertiaScenes.defaults[index].find(r => r.id === row.id);
    const id = row.id;
    if (id === 'bridge' && row.trigger === 'auto' && !row.text && !row.media && !row.source && options.single !== id) return show(i+1);
    elapsed = 0;
    completedAt = pending = undefined;
    lock = .36;
    ready = false;
    next.hidden = true;
    dialog.classList.remove('ready-to-advance');
    dialog.dataset.scene = id;
    dialog.style.setProperty('--in',row.fade+'s');
    dialog.style.setProperty('--out',row.out+'s');
    frame.replaceChildren();
    frame.className = 'frame';
    void frame.offsetWidth;
    frame.classList.add('appearing');
    setLevel();
    let caption = row.text;
    if (id === 'reveal') caption = answer ? row.text : row.alt;
    if (id === 'count') {
      const data = scene('state');
      if (!data.conserved) return fail('碎片核對失敗，請返回作品重試。');
      caption = caption.replaceAll('{before}',data.before).replaceAll('{after}',data.after)
        .replaceAll('{difference}',data.before - data.after);
    }
    if (index !== 2 || !['shore','bridge','submerge','reflection','end'].includes(id)) stopMusic();
    if (id === 'rise' && gain) {
      gain.gain.setValueAtTime(0,context.currentTime);
      gain.gain.linearRampToValueAtTime(row.volume * options.volume,context.currentTime + Math.max(.1,row.fade));
    }
    if (id === 'rest' && skipped) caption = row.alt || '回頭看，時間過得快嗎？';
    if (id === 'grow') markTime = positionTime(point ?? .46);
    if (id === 'intervene') {
      firstPrint = document.createElement('canvas');
      const canvas = w.document.querySelector('canvas');
      firstPrint.width = canvas.width;
      firstPrint.height = canvas.height;
      firstPrint.getContext('2d').drawImage(canvas,0,0);
    }
    if (id === 'end' && firstPrint && row.dissolve !== false) {
      firstPrint.className = 'origin-print';
      frame.append(firstPrint);
    }
    if (caption && ['intervene','rise','count'].includes(id)) {
      const lines = caption.split('\n');
      const highlight = id === 'rise' ? 0 : lines.length - 1;
      lines.forEach((line,i) => text(line,i === highlight ? 'h2':'p'));
    } else if (caption) text(id === 'compare' ? caption.split('\n')[0] : caption,'h2');
    if (id === 'position') positionLine();
    if (id === 'compare') {
      scene('compare');
      run(0);
      compare();
      const question = caption.split('\n').slice(1).join('\n');
      if (question) text(question).className = 'compare-question';
    }
    if (id === 'shore') coastPhotos();
    if (id === 'judge') {
      stopMusic();
      const choices = document.createElement('div');
      frame.append(choices);
      for (const yes of [true,false]) button(yes?'是':'否', () => {
        if (!canAct() || !scene('state').clean) return;
        answer = yes;
        advance(true);
      },choices);
    }
    if (row.media && id !== 'shore' && !(index === 3 && ['clean','open','judge','reveal'].includes(id))) {
      const image = document.createElement('img');
      image.src = row.media;
      image.alt = row.source;
      frame.prepend(image);
    }
    if (row.source) text(row.source,'small');
    next.textContent = '點擊畫面繼續';
    if (options.single === id) next.textContent = '點擊畫面結束試映';
    else if (id === 'end') next.textContent = '點擊畫面回到作品';
    dialog.classList.remove('leaving');
    if (dialog.open) {
      dialog.focus({preventScroll:true});
      if (id === 'position') $('.journey input').focus({preventScroll:true});
    }
  }
  function canAct() {
    return row && playing && !document.hidden && !pending && lock <= 0 && !closed;
  }
  function advance(special=false) {
    if (!canAct() || (!special && !ready)) return;
    if (row.id === 'position' && !skipped && point === undefined) return;
    if (row.id === 'judge' && answer === undefined) return;
    if (row.id === 'reveal' && !scene('state').settled) return;
    if (row.id === 'end' || row.id === options.single) return close();
    next.hidden = true;
    dialog.classList.remove('ready-to-advance');
    pending = elapsed + Math.max(.05,row.out);
    dialog.classList.add('leaving');
  }
  function tick(dt) {
    elapsed += dt;
    lock -= dt;
    if (pending) {
      if (elapsed >= pending) show(pos+1);
      return;
    }
    let done = true;
    if (index === 2 && ['rise','shore','bridge','reflection','end'].includes(row.id)) {
      surfTime = (surfTime + dt) % 15;
      music({ ...state.score, time:surfTime, progress:surfTime / values.duration, stage:'', liveScore:0 });
    }
    switch(row.id) {
      case 'create':
        if (scene('state').prints < (row.prints || 12)) music(run(dt).score);
        done = scene('state').prints >= (row.prints || 12);
        if (done) stopMusic();
        break;
      case 'position': done = point !== undefined; break;
      case 'grow':
        if (time < markTime) music(run(Math.min(dt,markTime-time)).score);
        done = time >= markTime - .00001;
        if (done && !marked) {
          if (!skipped) { scene('mark'); run(0); }
          marked = true;
          stopMusic();
        }
        break;
      case 'forward':
        if (elapsed < 1.5) return;
        frame.classList.add('vanish');
        // fall through to the shared end-of-drawing gate
      case 'submerge':
      case 'copy':
        if (!state.done) music(run(dt).score);
        done = state.done;
        if (done && index !== 2) stopMusic();
        if (index === 2) surfTime = time % 15;
        break;
      case 'shore': done = seenPhoto; break;
      case 'clean':
        if (!scene('state').clean) music(run(dt).score);
        done = scene('state').clean;
        if (done) stopMusic();
        break;
      case 'reveal':
        done = false;
        if (elapsed >= (row.wait === 'event' ? .36 : row.delay)) {
          frame.classList.add('vanish');
          const continuous = row.trigger === 'live' && (!options.single || options.single === 'end');
          if (continuous) dialog.dataset.scene = 'live';
          let current = scene('reveal');
          if (!(continuous ? current.complete : current.settled)) {
            music(run(dt).score);
            current = scene('state');
          }
          done = continuous ? current.complete : current.settled;
          if (done && continuous) {
            if (!current.conserved) return fail('碎片核對失敗，請返回作品重試。');
            return show(rows.findIndex(item => item.id === 'end'));
          }
          if (done) stopMusic();
        }
        break;
      case 'judge':
        for (const choice of frame.querySelectorAll('button')) {
          choice.disabled = lock > 0 || (row.wait !== 'event' && elapsed < row.delay);
        }
        return;
    }
    if (!done) return;
    completedAt ??= elapsed;
    const dwell = ['complete','marker','cleared','prints'].includes(base.gate) ? elapsed - completedAt : elapsed;
    const minimum = row.wait === 'event' ? 0 : row.delay;
    if (dwell < minimum || lock > 0) return;
    ready = true;
    if (row.id !== options.single && (row.trigger === 'auto' ||
        (options.single && index === 3 && row.id !== 'judge')) && row.id !== 'end') advance();
    else {
      next.hidden = false;
      dialog.classList.add('ready-to-advance');
    }
  }
  function fail(message) {
    playing = false;
    stopMusic();
    dialog.dataset.scene = 'error';
    frame.replaceChildren();
    text(message);
    next.hidden = play.hidden = true;
    dialog.classList.remove('ready-to-advance');
  }
  function loop(now) {
    const dt = Math.max(0, Math.min(.05,(now-last)/1000));
    last = now;
    if (playing && !document.hidden && row) {
      try { tick(dt); } catch(error) { console.error(error); fail('畫面無法繼續，請返回作品重試。'); }
    }
    if (!closed) animation = requestAnimationFrame(loop);
  }
  $('[data-exit]').onclick = close;
  play.onclick = toggle;
  sound.onclick = () => { audible = !audible; enable(); };
  next.onclick = () => advance();
  listen(dialog,'click',e=>{
    if (!e.target.closest('button,input,select,textarea,a,label,.journey')) advance();
  });
  listen(dialog,'cancel', e=>{e.preventDefault();close();});
  listen(document,'visibilitychange', () => {
    last = performance.now();
    if (document.hidden) stopMusic();
  });
  listen(dialog,'keydown', e=>{
    if (e.target.matches('input,select,textarea')) {
      if (e.key === 'Enter' && !e.repeat) advance();
      return;
    }
    if (e.repeat) { e.preventDefault(); return; }
    if (e.key === 'ArrowRight' || (e.key === 'Enter' && !e.target.closest('button'))) {
      e.preventDefault();
      advance();
    }
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); toggle(); }
  });
  // Studio uses the same state machine. Prepare only the frames needed by a
  // selected scene. The cube always goes through its live question and answer.
  function start() {
    const target = options.single;
    const at = id => rows.findIndex(r=>r.id === id);
    const first = options.short || (index===3 && target && target!=='open') ? at('clean') : target ? at(target) : 0;
    const until = index === 0 && ['intervene','copy'].includes(target) ?
      () => scene('state').prints >= (rows[at('create')].prints || 12) :
      index === 1 && ['rest','forward'].includes(target) ? () => time >= positionTime(.46) :
      target === 'compare' || (['reflection','end'].includes(target) && index !== 3) ? () => state.done : () => true;
    function prepare() {
      if (closed) return;
      if (playing && !document.hidden) {
        const deadline = performance.now() + 22;
        while (!until() && performance.now() < deadline) {
          run(.05);
          if (time > 120) return fail('無法準備指定畫面。');
        }
      }
      if (!until()) { animation = requestAnimationFrame(prepare); return; }
      if (index===1 && ['rest','forward'].includes(target)) { scene('mark'); run(0); }
      show(first);
      last = performance.now();
      animation = requestAnimationFrame(loop);
    }
    prepare();
  }
  listen(window,'message',event=>{
    const d = event.data;
    if (event.source !== viewer.contentWindow || d?.channel !== channel || d.hub !== 'runner') return;
    if (d.kind === 'error') return fail(d.text);
    if (d.kind !== 'ready') return;
    w = viewer.contentWindow;
    values = d.values;
    run(0);
    start();
  });
  dialog.showModal();
  dialog.focus();
  viewer.src = 'template.html?' + query;
  enable();
  return { close };
};

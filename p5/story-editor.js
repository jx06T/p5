'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const labels = { create:'創造',intervene:'介入',copy:'複製',end:'收尾',position:'定位',grow:'生長',rest:'停留',
    forward:'繼續往前',compare:'比較',scale:'尺度',rise:'觀測',shore:'影像',bridge:'轉入生成',submerge:'消失',reflection:'反思',
    open:'開場',clean:'清理',judge:'判斷',reveal:'揭露',count:'揭露後' };
  const gates = { read:'字卡出現',prints:'構圖落下',complete:'生成完成',position:'點選或略過',marker:'生長至選點',
    photos:'看過兩個年份',cleared:'第一輪清掃完成',answer:'已作答',settled:'翻轉並落定',verified:'核對碎片 ID' };
  const { defaults, load, validate, key } = InertiaScenes;
  const viewer = $('viewer');
  let index, rows, selected, channel, drag, board, context, clip;
  function command(command, data={}) {
    viewer.contentWindow.postMessage({hub:'shell',channel,kind:'command',command,...data},location.origin);
  }
  const lab = ExhibitionLab($('lab'),viewer,command);
  const feedback = message => $('feedback').textContent = message;
  function move(from,to) {
    if (to < 0 || to >= rows.length) return;
    const order = rows.slice();
    order.splice(to,0,...order.splice(from,1));
    if (!validate(order,index)) return feedback('這個順序會略過必要的生成或作答步驟，已保留原順序。');
    rows = order;
    selected = to;
    render();
  }
  function render() {
    $('list').replaceChildren();
    feedback('草稿尚未套用。');
    rows.forEach(({id}, i) => {
      const button = document.createElement('button');
      button.textContent = String(i+1).padStart(2,'0')+'　'+labels[id];
      button.draggable = true;
      button.setAttribute('aria-pressed',i===selected);
      button.onclick = () => {selected=i;render()};
      button.ondragstart = e => { drag = i; e.dataTransfer.setData('text/plain',id); };
      button.ondragover = e => e.preventDefault();
      button.ondrop = e => { e.preventDefault(); if (drag != null) move(drag,i); };
      button.ondragend = () => drag = undefined;
      $('list').append(button);
    });
    board = rows[selected];
    $('title').textContent = labels[board.id]+' / '+board.id;
    $('fields').replaceChildren();
    function field(k,label,type='text',max=10,min=0) {
      const caption = document.createElement('label');
      caption.textContent = label;
      const choices = typeof type === 'object';
      const input = document.createElement(choices?'select':type==='area'?'textarea':'input');
      if (choices) {
        for (const [value,name] of Object.entries(type)) input.add(new Option(name,value));
      } else if (type !== 'area') input.type = type;
      if (type === 'number') {
        input.min = min;
        input.max = max;
        input.step = k==='prints'?1:.01;
      } else if (!choices) caption.className='wide';
      input.name = k;
      if (type==='checkbox') input.checked = board[k];
      else input.value = board[k] ?? '';
      input.oninput = () => {
        board[k] = type==='number'?Math.min(max,Math.max(min,+input.value)):type==='checkbox'?input.checked:input.value;
        feedback('已修改草稿。');
      };
      caption.append(input);
      $('fields').append(caption);
    }
    field('text','畫面文字','area');
    if ('alt' in board) field('alt',board.id==='rest'?'略過定位時':'回答「否」時','area');
    field('source','署名或短註');
    field('volume','音量（0–1）','number',1);
    field('trigger','推進方式',board.trigger==='choose'?{choose:'觀眾選擇'}:board.id==='end'?{return:'回到作品'}:board.id==='reveal'?{live:'播放至第二次翻轉完成',next:'點擊繼續',auto:'自動銜接'}:{next:'點擊繼續',auto:'自動銜接'});
    field('fade','淡入秒數','number');
    field('out','淡出秒數','number');
    board.wait ??= 'delay';
    field('wait','就緒條件',{delay:gates[board.gate]+' ＋ 等待',event:gates[board.gate]+' 即就緒'});
    field('delay',board.id==='reveal'?'答覆停留秒數':'等待秒數','number',30);
    if ('prints' in board) field('prints','等候構圖數','number',15,2);
    if ('dissolve' in board) field('dissolve','前後疊化','checkbox');
    if (index !== 3 || ['count','end'].includes(board.id)) {
      field('media',board.id==='shore'?'1985 影像':'附加圖片（相對於 p5/ 或 HTTPS）');
    }
    if ('second' in board) field('second','2024 影像');
  }
  function select() {
    lab.close();
    $('lab').replaceChildren();
    index = +$('piece').value;
    selected = 0;
    rows = load(index);
    clip = P5HubExhibitionBatch[index];
    channel = String(performance.now());
    $('short').hidden = index !== 3;
    viewer.contentWindow.location.replace(new URL('template.html?'+new URLSearchParams({
      id:clip.id,preset:clip.preset,seed:clip.seed,exhibition:1,channel
    }),document.baseURI));
    render();
    feedback('已讀取目前分鏡。');
  }
  window.addEventListener('message', e=>{
    const data = e.data;
    if (e.source !== viewer.contentWindow || data?.channel!==channel || data.hub!=='runner') return;
    if (data.kind==='ready') {
      lab.setup(index,data.values);
      lab.open();
    } else if (data.kind==='status') lab.read();
  });
  function preview(single,short=false) {
    if (!$('fields').reportValidity()) return;
    command('freeze-preview',{enabled:true});
    context ??= P5HubScore.context();
    InertiaPlayer($('experience'), { work:clip, index, preset:clip.preset,seed:clip.seed,
      rows:structuredClone(rows), single:single?board.id:null, short, sound:true, volume:.68, context,
      onClose(){command('freeze-preview',{enabled:false});} });
  }
  $('preview').onclick = () => preview(false);
  $('short').onclick = () => preview(false,true);
  $('single').onclick = () => preview(true);
  $('save').onclick = () => {
    if (!$('fields').reportValidity() || !validate(rows,index)) return;
    try {
      localStorage.setItem(key+':'+index,JSON.stringify(rows));
      feedback('已套用至本機展覽，下次進入沉浸時生效。');
    } catch { feedback('無法儲存，請檢查瀏覽器權限。'); }
  };
  $('undo').onclick = () => { rows=load(index);render();feedback('已讀取目前分鏡。'); };
  $('default').onclick = () => { rows=structuredClone(defaults[index]);render(); };
  $('up').onclick = () => move(selected,selected-1);
  $('down').onclick = () => move(selected,selected+1);
  $('fields').onsubmit = e=>e.preventDefault();
  $('seed').onclick = () => command('new-seed');
  $('pause').onclick = () => command('pause');
  ['01 流行的形狀','02 時間的尺度','03 一公分的海平','04 無處可藏'].forEach((name,i)=>$('piece').add(new Option(name,i)));
  $('piece').onchange=select;
  select();
})();

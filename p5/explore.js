'use strict';

// Each reader uses live sketch data. No random calls or extra simulation steps.
window.ExhibitionLab = (panel, viewer, command) => {
  const notes = [
    ['先為圖案分配家族。每次印刷時，程式在原創和複製之間抽選。家族在候選格中佔得愈多，再次被複製的機率就愈大。後期色階與細節逐步減少，最後一張才蓋過最早留下的空間。',
      '每張紙落下時，聲音跟著印刷位置向左右移動。留意最後一張落下前的停頓。'],
    ['每一年沿著前一圈長出，外圈的平均間距逐年縮小。程式讓半徑加速擴張，再從各圈的平均半徑反推年齡。局部生長受阻留下的凹痕，會延續到往後的年輪。',
      '聲音跟著年齡和生長受阻的位置變化。試著聽聽年輪變密時，聲音的間隔有何不同。'],
    ['多個高峰與彎曲的地形疊成高度圖。水位上升時，程式沿相鄰格點間的等高位置連線，只讓已淹沒的部分顯露。面積以起始乾地為基準，這是藝術模擬，沒有對應真實地理尺度。',
      '海浪在遠近之間起伏。陸地縮小到不同程度時，額外的聲音會標記這些轉折。'],
    ['四個側面相連，碎片越過稜線就移到相鄰面。圓盤推動、碎片碰撞和重力改變位置，翻面後，原先沉積的碎片重新落下。上下兩面是邊界，沒有碎片進入。',
      '推掃的聲音跟著圓盤運動，最後一次推動的回音延伸到翻面。翻轉與落下的聲響跟著清理階段改變。']
  ];
  let index, settings, update, dirty;
  const $ = id => panel.querySelector('#' + id);
  const api = (action, value) => viewer.contentWindow.P5Hub?.explore(action, value);
  const slider = (key, name, min, max, step, value) =>
    `<label>${name}<output for="${key}">${value}</output><input type="range" id="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
  function read() {
    if (!update) return;
    const data = api('read');
    if (data) update(data);
  }
  function open() {
    const v = settings;
    panel.innerHTML = '<p class="question"></p><div id="options"></div><div id="stats"></div>';
    const options = $('options');
    const stats = $('stats');
    panel.querySelector('.question').textContent = ['一張圖被複製了幾次？','你的一歲佔了多寬？','海水帶走了多少陸地？','清理過的碎片去了哪裡？'][index];
    if (index === 0) {
      options.innerHTML = slider('novelty','初期原創機率',0,1,.01,v.novelty) +
        slider('pressure','模仿強度',0,6,.1,v.pressure) +
        slider('endRate','末期每秒印量',2,30,.5,v.endRate) +
        '<button id="retry" class="pill">同種子重印</button><p>調整後按「同種子重印」。點選已落下的圖案，可追溯原作。</p><div id="family"></div>';
      const retry = () => {
        dirty = true;
        command('apply', { values: Object.fromEntries([...options.querySelectorAll('input')].map(i => [i.id, +i.value])) });
      };
      $('retry').onclick = retry;
      let last;
      update = d => {
        stats.textContent = '已生成 ' + d.total + ' 張　原創 ' + d.originals + ' 種　候選家族 ' + d.families;
        const chain = d.lineage;
        if (last === chain.at(-1)) return;
        last = chain.at(-1);
        const row = $('family');
        row.replaceChildren();
        if (!chain.length) return;
        const n = Math.min(chain.length, 4);
        for (let i = 0; i < n; i++) {
          const step = Math.round(i * (chain.length - 1) / Math.max(1,n - 1));
          const cell = document.createElement('span');
          const c = document.createElement('canvas');
          c.width = c.height = 128;
          c.getContext('2d').drawImage(chain[step],0,0,128,128);
          cell.append(c, step ? '複製 ' + step : '原作');
          row.append(cell);
        }
      };
    } else if (index === 1) {
      const age = Math.min(25, v.years);
      options.innerHTML = slider('age','標記年齡',1,v.years,1,age) +
        '<p>虛線標示所選年齡的外緣。切換時間感，比較相同片長下年輪出現的節奏。</p><label><input id="clock" type="checkbox"> 每年等時生長</label><button class="pill" id="replay">同種子重播</button>';
      api('age', age);
      $('age').oninput = e => api('age', +e.target.value);
      $('clock').onchange = e => api('uniform', e.target.checked);
      $('replay').onclick = () => command('apply');
      update = d => stats.textContent = '目前 ' + d.age.toFixed(1) + ' 歲　標記位於平均生長半徑的 ' + Math.round(d.radius * 100) + '%。前十年的寬度約為末十年的 ' + d.ratio.toFixed(1) + ' 倍。';
    } else if (index === 2) {
      options.innerHTML = '<select aria-label="海岸圖層" id="layer"><option value="normal">完整畫面</option><option value="land">現存陸地</option><option value="lost">消失的陸地</option><option value="history">歷史輪廓</option></select>' +
        slider('time','時間進度（%）',0,100,.1,0) + '<button class="pill" id="memory" aria-pressed="false">回望起初的島嶼</button><p>拖曳後暫停，按播放鍵繼續。</p>';
      const memory = $('memory');
      const setLayer = on => {
        memory.setAttribute('aria-pressed', on);
        api('layer', on ? 'memory' : $('layer').value);
      };
      memory.onclick = () => setLayer(memory.getAttribute('aria-pressed') !== 'true');
      $('layer').onchange = () => setLayer(false);
      $('time').oninput = e => command('seek', { value: +e.target.value / 100 });
      update = d => {
        if (!$('time').matches(':active')) {
          $('time').value = d.progress * 100;
          $('time').previousElementSibling.textContent = $('time').value;
        }
        stats.textContent = '陸地剩餘 ' + (100*d.remaining).toFixed(1) + '%　已經過 ' + d.traces + ' 道水位線';
      };
    } else {
      options.innerHTML = '<button class="pill" id="net" aria-pressed="false">展開立方體</button><p>對照固定的面與正在清理的位置。展開時碎片仍在移動，按暫停可逐面查看。</p>';
      const net = $('net');
      net.onclick = () => {
        const on = net.getAttribute('aria-pressed') !== 'true';
        net.setAttribute('aria-pressed', on);
        net.textContent = on ? '折回立方體' : '展開立方體';
        api('net', on);
      };
      update = d => {
        const names = ['正面','右側','背面','左側'];
        stats.textContent = names.map((name,i) => name + ' ' + d.counts[i]).join('　') +
          '\n清理面 ' + names[d.face] + '　總數 ' + d.total + '　減少 ' + (v.count - d.total);
      };
    }
    options.oninput = e => {
      if (e.target.type === 'range') e.target.previousElementSibling.textContent = e.target.value;
    };
    read();
  }
  return {
    setup(i, values) {
      index = i;
      settings = values;
      document.querySelector('#method p').textContent = notes[i][0];
      document.getElementById('sound-note').textContent = notes[i][1];
    },
    open, read,
    close() {
      if (!update) return;
      update = undefined;
      api('close');
      if (dirty) command('apply', { values: settings });
      dirty = false;
      panel.replaceChildren();
    }
  };
};

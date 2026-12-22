'use strict';

window.InertiaScenes = (() => {
  // Stable ids link the authored text to the drawing events, independently of display order.
  const scene = (id, text, gate = 'read', trigger = 'next', source = '', delay = .6) =>
    ({ id, text, source, gate, trigger, delay, volume: 1, fade: .65, out: .32, media: '' });
  const defaults = [
    [
      {...scene('create','', 'prints','auto'),prints:12},
      scene('intervene','如果創作可以變得更快呢？\n2026 年 11 月\n單週約 40 億張 AI 生成圖像','read','next','ChatGPT、Codex 與 OpenAI API　／　OpenAI，2026'),
      scene('copy','', 'complete','next','',1.6),
      {...scene('end','我們創造了更多。\n還是只複製了更多？','read','return','流行的形狀'),dissolve:true}
    ],
    [
      scene('position','你覺得自己走到人生旅途的哪裡？','position','choose'),
      scene('grow','','marker','auto'),
      {...scene('rest','你選的位置\n回頭看，這一段過得快嗎？'),alt:'回頭看，時間過得快嗎？'},
      scene('forward','那麼，接下來呢？','complete'),
      scene('compare','同樣的十年\n感覺起來一樣嗎？'),
      scene('end','時間好像過的越來越快','read','return','時間的尺度')
    ],
    [
      scene('scale','海平面升高一公分，\n陸地會有什麼變化？'),
      scene('rise','約 10 公分\n1993–2024，全球平均海平面上升幅度','read','next','NASA / JPL，2025'),
      {...scene('shore','Bay Dosgris，路易斯安那州','photos','next','NASA / USGS Landsat 5、9　·　假色影像'),media:'exhibition-images/tm5_19850831.jpg',second:'exhibition-images/oli2_20241021.jpg'},
      scene('bridge','','read','auto','',.1),
      scene('submerge','','complete','next','',1.5),
      scene('reflection','我們留下了愈來愈多的紀錄。\n卻剩下愈來愈少的陸地。'),
      scene('end','你在哪一座島上','read','return','一公分的海平')
    ],
    [
      scene('open','當我們把垃圾丟掉，\n它去了哪裡？'),
      scene('clean','','cleared','auto'),
      scene('judge','乾淨了嗎？','answer','choose'),
      {...scene('reveal','再看一次。','settled','live','',1.1),alt:'那麼，它們在哪裡？'},
      scene('count','清理前　{before}\n清理後　{after}\n消失的碎片　{difference}','verified'),
      scene('end','永無止盡...','read','return','無處可藏')
    ]
  ];
  const notes = [
    '<p>程式在原創與複製之間抽選，再讓熱門家族更容易被複製。最後的趨同來自作品的規則。</p><p>2026 年 11 月，OpenAI 公布 ChatGPT、Codex 與 OpenAI API 每週約生成 40 億張圖像。<a href="https://openai.com/index/introducing-images-2-6/">OpenAI，2026</a>　<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC11244532/">延伸閱讀｜短篇故事實驗，2024</a></p>',
    '<p>假設每年感受到的長度和累積年歲加平滑量 τ 成反比，將 k / (t + τ) 從 0 積分至 t，得到 S(t) = k ln(1 + t / τ)。作品以此安排年輪的基礎寬度，再加入生長差異，另行控制播放速度。</p><p>作品的構圖模型源自 Janet 的比例假說。Friedman 與 Janssen 也曾調查 1,865 人，探討不同年齡對時間流逝的感受。</p><p><a href="https://doi.org/10.1163/22134468-bja10044">Janet，1877（英譯）</a>　<a href="https://pubmed.ncbi.nlm.nih.gov/20163781/">2010 調查</a>　<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12883632/">2026 綜述</a></p>',
    '<p>水位升高，沿地形等高線留下淹沒痕跡。<a href="https://www.jpl.nasa.gov/news/nasa-analysis-shows-unexpected-amount-of-sea-level-rise-in-2024/">NASA / JPL 的全球海平面觀測</a></p><p><a href="https://science.nasa.gov/missions/landsat/forty-years-of-change-in-louisianas-wetlands/">Bay Dosgris 假色影像</a>　NASA / USGS Landsat 5、9，1985-08-31 與 2024-10-21。</p><p>另據 <a href="https://www.usgs.gov/maps/land-area-change-coastal-louisiana-1932-2016">USGS，2017</a>，整個路易斯安那州沿岸在 1932–2016 年間陸地淨減少約 4,833 km²，約佔起初的 25%。</p>',
    '<p>圓盤沿著表面推掃。試著觀察，每次掃過之後，留在視野裡的東西如何改變。</p><p><a href="https://www.worldbank.org/ext/en/topic/urban-development/solid-waste-management">世界銀行《What a Waste 3.0》</a>估計 2022 年全球產生 25.6 億公噸都市固體廢棄物。</p>'
  ];
  const key = 'inertia:boards:3';
  function validate(rows, i) {
    const all = rows.map(r => r.id);
    const required = defaults[i].map(r => r.id);
    if (all.length !== required.length || !required.every(id => all.includes(id)) || all.at(-1) !== 'end') return false;
    const chain = [['create','intervene','copy'],['position','grow','rest','forward'],['shore','bridge','submerge','reflection'],['clean','judge','reveal','count']][i];
    return chain.every((id,j) => !j || all.indexOf(id) > all.indexOf(chain[j-1])) &&
      (i !== 3 || all[0] === 'open') && (i !== 2 || (all.indexOf('shore') + 1 === all.indexOf('bridge') && all.indexOf('bridge') + 1 === all.indexOf('submerge'))) &&
      (i !== 1 || [0,4].includes(all.indexOf('compare')));
  }
  function load(i) {
    try {
      const saved = JSON.parse(localStorage.getItem(key+':'+i));
      if (saved && validate(saved,i)) return saved;
      const version2 = JSON.parse(localStorage.getItem('inertia:boards:2:'+i));
      const rows = version2 ?? JSON.parse(localStorage.getItem('inertia:boards:1:'+i));
      if (Array.isArray(rows)) {
        // Carry forward revised defaults while preserving authored storyboard edits.
        const previous = [
          {create:{prints:6,trigger:'next'}},
          {compare:{text:'同樣十年',source:'模型示意　／　主觀時間的對數示意'}},
          {scale:{text:'一公分，有多高？\n如果海平面上升一公分呢？',source:'尺度示意'},bridge:{text:'生成作品',delay:1.85}},
          {reveal:{trigger:'next',delay:1.8}}
        ][i];
        if (!version2) {
          for (const row of rows) {
            const updated = defaults[i].find(r => r.id === row.id);
            for (const [field,value] of Object.entries(previous[row.id] || {})) {
              if (row[field] === value) row[field] = updated[field];
            }
          }
        }
        if (i === 1) {
          const compare = rows.find(row => row.id === 'compare');
          const end = rows.find(row => row.id === 'end');
          if (compare) compare.text = defaults[i].find(row => row.id === 'compare').text;
          if (end) end.text = defaults[i].at(-1).text;
        }
        if (i === 2 && !rows.some(row => row.id === 'reflection')) {
          const end = rows.find(row => row.id === 'end');
          if (end) {
            const reflection = { ...end, id:'reflection', trigger:'next' };
            if (reflection.source === '一公分的海平') reflection.source = '';
            rows.splice(rows.indexOf(end),1,reflection,structuredClone(defaults[i].at(-1)));
          }
        }
        if (i === 3) {
          const reveal = rows.find(row => row.id === 'reveal');
          const end = rows.find(row => row.id === 'end');
          if (reveal) reveal.trigger = 'live';
          if (end) end.text = defaults[i].at(-1).text;
        }
        if (!validate(rows,i)) return structuredClone(defaults[i]);
        try { localStorage.setItem(key+':'+i,JSON.stringify(rows)); } catch {}
        return rows;
      }
    } catch {}
    return structuredClone(defaults[i]);
  }
  return { defaults, load, validate, key, notes };
})();

'use strict';
document.body.insertAdjacentHTML('afterbegin', `
  <main id="gallery" class="gallery">
    <header class="gallery-header">
      <div class="mast"><span>GENERATIVE ART　/　2026</span>
          <nav><a href="../about/">關於展覽</a><button id="collection">收藏 <span id="saved-count"></span></button><a class="external-link" href="../studio/" target="_blank" rel="noopener noreferrer" aria-label="Studio（開新分頁）">Studio <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></a></nav>
        </div>
        <div class="heading"><div><h1>慣性</h1><p lang="en">Inertia</p></div>
        </div>
    </header>
    <nav id="works" class="works" aria-label="四件參展作品"><div id="works-track" class="works-track"></div></nav>
    <div class="gallery-controls" role="group" aria-label="展覽切換">
      <div class="gallery-pagination" id="gallery-pagination" aria-label="選擇作品"></div>
      <div class="gallery-navigation">
        <button id="gallery-prev" type="button" aria-label="上一件" title="上一件"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg></button>
        <button id="gallery-auto" type="button" aria-label="暫停自動播放" title="暫停自動播放" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="gallery-pause-icon" d="M9 6v12m6-12v12"/><path class="gallery-play-icon" d="m9 5 11 7-11 7z"/></svg></button>
        <button id="gallery-next" type="button" aria-label="下一件" title="下一件"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 6 6 6-6 6"/></svg></button>
      </div>
    </div>
    <noscript>請開啟 JavaScript 觀看展覽。</noscript>
    <footer><span>01 — 04　／　生成藝術展</span><span>jx06t</span></footer>
    <dialog id="shelf"><form method="dialog"><button>關閉 ×</button></form><h2>我的收藏</h2>
      <p>保存在這個瀏覽器中。選擇縮圖可用相同種子重新觀看。</p><div id="saved"></div></dialog>
  </main>

  <main id="detail" class="detail" hidden>
    <header class="detail-toolbar">
      <a id="back" class="glass control" href="../" title="作品一覽">
        <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m7-7-7 7 7 7"/></svg>
        <span class="control-label"><span aria-hidden="true">←</span> 作品一覽</span>
      </a>
      <div class="glass playback" role="group" aria-label="播放控制">
        <button id="pause" class="control" type="button" aria-pressed="false" title="暫停" disabled>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path class="icon-unpressed" d="M9 5v14m6-14v14"/>
            <path class="icon-pressed" d="m8 5 12 7-12 7z"/>
          </svg>
          <span class="control-label">暫停</span>
        </button>
        <button id="sound" class="control" type="button" aria-pressed="false" title="開啟聲音" disabled>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 5 6 9H3v6h3l5 4z"/>
            <path class="icon-unpressed" d="m16 10 4 4m0-4-4 4"/>
            <path class="icon-pressed" d="M15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>
          </svg>
          <span class="control-label">開啟聲音</span>
        </button>
        <button id="reseed" class="control" type="button" title="換一組隨機種子並重播（R）" disabled>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="3"/>
            <path d="M8.5 8.5h.01M12 12h.01m3.49 3.5h.01" stroke-width="2.7"/>
          </svg>
          <span class="control-label">換種子</span>
        </button>
        <button id="auto-seed" class="control" type="button" aria-pressed="true" title="循環結束後自動切換" hidden>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m17 2 4 4-4 4M3 10V8a2 2 0 0 1 2-2h16M7 22l-4-4 4-4m14 0v2a2 2 0 0 1-2 2H3"/></svg>
          <span class="control-label">自動切換</span>
        </button>
        <button id="capture" class="control" type="button" aria-haspopup="dialog" title="截圖分享" disabled>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 18v-9a2 2 0 0 0-2-2h-3l-2-3h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2Z"/><circle cx="12" cy="13" r="3"/></svg>
          <span class="control-label">截圖分享</span>
        </button>
        <button id="statement-toggle" class="control" type="button" aria-controls="statement" aria-expanded="false" title="展開說明" hidden>
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>
          <span class="control-label">展開說明</span>
        </button>
        <button id="fullscreen" class="control" type="button" aria-pressed="false" title="全螢幕">
          <svg class="control-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path class="icon-unpressed" d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/>
            <path class="icon-pressed" d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>
          </svg>
          <span class="control-label">全螢幕</span>
        </button>
      </div>
    </header>
    <div class="detail-grid">
      <div class="screen-slot">
        <div id="screen" class="screen">
          <iframe id="viewer" title="作品動畫" tabindex="-1"></iframe>
          <button id="statement-dismiss" type="button" aria-label="點擊作品收起說明" title="收起說明" hidden></button>
          <p id="loading" class="loading glass" role="status">作品載入中…</p>
        </div>
      </div>
      <article id="statement" class="glass statement" aria-labelledby="work-title">
        <div id="statement-content">
        <div class="meta"><span id="number"></span><button id="heart" disabled>♡ 收藏</button></div>
        <header>
          <p id="work-english" class="work-english" lang="en"></p>
          <h1 id="work-title" tabindex="-1"></h1>
          <p id="theme" class="theme"></p>
        </header>
        <div class="concept"><p id="concept"></p></div>
        <div id="statement-more">
        <button class="pill" id="enter" disabled>開始沉浸體驗　↗</button>
        <details id="method"><summary>作品說明與資料來源</summary><div id="research"></div>
          <span id="seed"></span>
          <label>音量 <input type="range" id="volume" min="0" max="100"></label></details>
        <nav class="meta"><a href="../" id="prev">← 上一件</a><a href="../" id="next">下一件 →</a></nav>
        <p id="sound-status" class="sound-status" role="status" hidden></p>
        </div>
        </div>
        <button id="statement-expand" type="button" aria-controls="statement-more" aria-expanded="false" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>
          <span>展開作品說明</span>
        </button>
      </article>
    </div>
    <dialog id="experience" aria-label="沉浸體驗"></dialog>
    <dialog id="share-dialog" class="glass" aria-labelledby="share-title">
      <h2 id="share-title">截圖分享</h2>
      <select id="format" aria-label="輸出格式"><option value="card">作品典藏卡</option><option value="plain">純作品</option><option value="social">社群直式 4:5</option></select>
      <button id="copy">複製作品連結</button>
      <canvas id="share-image" role="img" aria-label="附有作品名稱與種子的作品截圖" hidden></canvas>
      <p id="share-status" role="status">正在準備圖片…</p>
      <form method="dialog" class="share-controls">
        <a id="share-download" class="glass control" hidden>下載 4K PNG</a>
        <button id="share-create-8k" class="glass control" type="button" hidden>產生 8K PNG</button>
        <a id="share-download-8k" class="glass control" hidden>下載 8K PNG</a>
        <button id="share-native" class="glass control" type="button" hidden>分享圖片</button>
        <button class="glass control" type="submit" autofocus>關閉</button>
      </form>
    </dialog>
  </main>
`);

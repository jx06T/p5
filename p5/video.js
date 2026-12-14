'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('video-export');
  const form = byId('video-form');
  const widthField = byId('video-width');
  const heightField = byId('video-height');
  const durationField = byId('video-duration');
  const start = byId('video-start');
  const cancel = byId('video-cancel');
  const status = byId('video-status');
  const progress = byId('video-progress');
  const download = byId('video-download');
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;
  const fps = 30;
  const formats = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

  let selection, job, downloadUrl;

  function clearDownload() {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = undefined;
    download.hidden = true;
    download.removeAttribute('href');
  }

  function setBusy(busy) {
    for (const field of [widthField, heightField, durationField, start]) field.disabled = busy;
    cancel.hidden = progress.hidden = !busy;
  }

  function end(current, message) {
    if (job !== current) return;
    job = undefined;
    clearTimeout(current.deadline);
    cancelAnimationFrame(current.frame);
    if (current.recorder && current.recorder.state !== 'inactive') current.recorder.stop();
    current.stream?.getTracks().forEach(track => track.stop());
    current.preview.remove();
    setBusy(false);
    status.textContent = message;
  }

  function send(current, command, data = {}) {
    current.preview.contentWindow.postMessage({
      hub: 'shell', kind: 'command', channel: current.channel, command, ...data
    }, target);
  }

  function record(current) {
    const source = current.preview.contentDocument.querySelector('.hub-canvas');
    const canvas = document.createElement('canvas');
    canvas.width = current.width;
    canvas.height = current.height;
    const context = canvas.getContext('2d', { alpha: false });
    const scale = Math.min(canvas.width / source.width, canvas.height / source.height);
    const width = source.width * scale, height = source.height * scale;
    const left = (canvas.width - width) / 2, top = (canvas.height - height) / 2;
    const draw = () => context.drawImage(source, left, top, width, height);

    context.imageSmoothingQuality = 'high';
    draw();
    current.stream = canvas.captureStream(fps);
    current.recorder = new MediaRecorder(current.stream, {
      mimeType: current.mime,
      videoBitsPerSecond: Math.round(Math.min(20e6, Math.max(2e6, canvas.width * canvas.height * 6)))
    });
    const chunks = [];
    current.recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    current.recorder.onerror = () => end(current, '瀏覽器無法完成錄製。');
    current.recorder.onstop = () => {
      if (job !== current) return;
      const blob = new Blob(chunks, { type: current.recorder.mimeType || current.mime });
      if (!blob.size) {
        end(current, '錄製沒有產生影像。');
        return;
      }
      const extension = blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
      downloadUrl = URL.createObjectURL(blob);
      download.href = downloadUrl;
      download.download = current.id + '-' + current.seed + '.' + extension;
      download.textContent = '下載 ' + extension.toUpperCase();
      download.hidden = false;
      end(current, '影片已完成。');
      download.focus();
    };

    const started = performance.now();
    let lastFrame = -1;
    function frame(now) {
      if (job !== current) return;
      const elapsed = Math.min(current.duration, Math.max(0, (now - started) / 1000));
      const frameNumber = Math.floor(elapsed * fps);
      if (frameNumber > lastFrame) {
        draw();
        lastFrame = frameNumber;
      }
      progress.value = elapsed / current.duration;
      const message = '錄製中 ' + elapsed.toFixed(1) + ' / ' + current.duration + ' 秒';
      if (status.textContent !== message) status.textContent = message;
      if (elapsed < current.duration) current.frame = requestAnimationFrame(frame);
      else current.recorder.stop();
    }
    current.recorder.start(1000);
    send(current, 'resume-export');
    current.frame = requestAnimationFrame(frame);
  }

  window.addEventListener('message', event => {
    const current = job;
    if (!current || event.source !== current.preview.contentWindow || event.origin !== origin ||
        event.data?.hub !== 'runner' || event.data.channel !== current.channel) return;
    if (event.data.kind === 'ready') {
      send(current, 'start-export', { seed: current.seed, values: current.values });
    } else if (event.data.kind === 'export-ready') {
      clearTimeout(current.deadline);
      try {
        record(current);
      } catch (error) {
        console.error(error);
        end(current, '無法開始錄製，請試用較小的解析度或另一個瀏覽器。');
      }
    } else if (event.data.kind === 'error') {
      end(current, event.data.text);
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (job || !selection) return;
    const width = widthField.valueAsNumber, height = heightField.valueAsNumber;
    const duration = durationField.valueAsNumber;
    if (width * height > 3840 * 2160) {
      status.textContent = '總像素數上限為 8,294,400。';
      return;
    }
    const mime = formats.find(type => window.MediaRecorder?.isTypeSupported(type));
    if (!mime || !HTMLCanvasElement.prototype.captureStream) {
      status.textContent = '這個瀏覽器目前無法錄製畫布。';
      return;
    }
    clearDownload();
    const preview = document.createElement('iframe');
    preview.className = 'video-renderer';
    preview.title = '影片錄製畫布';
    preview.setAttribute('aria-hidden', 'true');
    preview.tabIndex = -1;
    const channel = 'video-' + performance.now();
    const current = job = { ...selection, preview, channel, width, height, duration, mime };
    const params = new URLSearchParams({ id: current.id, channel, export: '1', seed: current.seed });
    preview.src = 'template.html?' + params;
    progress.value = 0;
    status.textContent = '準備錄製畫布…';
    setBusy(true);
    current.deadline = setTimeout(() => end(current, '錄製畫布載入逾時。'), 15000);
    document.body.append(preview);
  });

  cancel.addEventListener('click', () => {
    if (job) end(job, '已取消錄製。');
  });
  byId('video-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (job) end(job, '');
    clearDownload();
  });
  document.addEventListener('visibilitychange', () => {
    if (job && document.hidden) end(job, '已停止錄製。請留在此分頁重試。');
  });

  window.P5HubVideo = {
    open(snapshot) {
      selection = snapshot;
      widthField.value = Math.round(snapshot.width / 2) * 2;
      heightField.value = Math.round(snapshot.height / 2) * 2;
      durationField.value = snapshot.values.duration ?? 30;
      status.textContent = '30 fps · 無聲';
      clearDownload();
      dialog.showModal();
    }
  };
})();

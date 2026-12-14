'use strict';

(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('video-export');
  const form = byId('video-form');
  const widthField = byId('video-width');
  const heightField = byId('video-height');
  const durationField = byId('video-duration');
  const fpsField = byId('video-fps');
  const audioField = byId('video-audio');
  const start = byId('video-start');
  const batch = byId('video-batch');
  const cancel = byId('video-cancel');
  const status = byId('video-status');
  const progress = byId('video-progress');
  const download = byId('video-download');
  const files = byId('video-files');
  const origin = location.protocol === 'file:' ? 'null' : location.origin;
  const target = origin === 'null' ? '*' : origin;

  let selection, session, job;
  const downloadUrls = [];

  function clearDownloads() {
    downloadUrls.splice(0).forEach(url => URL.revokeObjectURL(url));
    download.hidden = files.hidden = true;
    download.removeAttribute('href');
    files.replaceChildren();
  }

  function setBusy(busy) {
    for (const field of [widthField, heightField, durationField, fpsField, audioField, start, batch]) {
      field.disabled = busy;
    }
    cancel.hidden = progress.hidden = !busy;
  }

  function closeJob() {
    if (!job) return;
    const current = job;
    job = undefined;
    clearTimeout(current.deadline);
    cancelAnimationFrame(current.frame);
    current.score?.close();
    if (current.recorder && current.recorder.state !== 'inactive') current.recorder.stop();
    current.stream?.getTracks().forEach(track => track.stop());
    current.preview.remove();
  }

  function end(message) {
    closeJob();
    session?.audioContext?.close();
    session = undefined;
    selection?.recordingChanged?.(false);
    setBusy(false);
    status.textContent = message;
  }

  function send(current, command, data = {}) {
    current.preview.contentWindow.postMessage({
      hub: 'shell', kind: 'command', channel: current.channel, command, ...data
    }, target);
  }

  function saveClip(current, blob) {
    const extension = blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
    const url = URL.createObjectURL(blob);
    downloadUrls.push(url);
    let link = download;
    if (session.batch) {
      const item = document.createElement('li');
      link = document.createElement('a');
      item.append(link);
      files.append(item);
      files.hidden = false;
    }
    link.href = url;
    const name = current.preset ? current.preset + '-' + current.id : current.id;
    link.download = name + '-' + current.seed + '.' + extension;
    link.textContent = session.batch ?
      current.preset + ' · 種子 ' + current.seed + ' · ' + extension.toUpperCase() :
      '下載 ' + extension.toUpperCase();
    link.hidden = false;
  }

  function record(current) {
    const source = current.preview.contentDocument.querySelector('.hub-canvas');
    const canvas = document.createElement('canvas');
    const { width, height, fps, mime } = session;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false });
    const scale = Math.min(width / source.width, height / source.height);
    const drawWidth = source.width * scale, drawHeight = source.height * scale;
    const left = (width - drawWidth) / 2, top = (height - drawHeight) / 2;
    const draw = () => context.drawImage(source, left, top, drawWidth, drawHeight);

    context.imageSmoothingQuality = 'high';
    draw();
    current.stream = canvas.captureStream(fps);
    if (session.audioContext) {
      const audioOutput = session.audioContext.createMediaStreamDestination();
      current.score = P5HubScore.create(session.audioContext, audioOutput, current.id, .85, current.reference);
      current.stream.addTrack(audioOutput.stream.getAudioTracks()[0]);
    }
    current.recorder = new MediaRecorder(current.stream, {
      mimeType: mime,
      videoBitsPerSecond: Math.round(Math.min(26e6, Math.max(2e6, width * height * (fps === 60 ? 9 : 6))))
    });
    const chunks = [];
    current.recorder.ondataavailable = event => {
      if (event.data.size) chunks.push(event.data);
    };
    current.recorder.onerror = () => end('瀏覽器無法完成錄製。');
    current.recorder.onstop = () => {
      if (job !== current) return;
      const blob = new Blob(chunks, { type: current.recorder.mimeType || mime });
      if (!blob.size) {
        end('錄製沒有產生影像。');
        return;
      }
      saveClip(current, blob);
      closeJob();
      nextClip();
    };

    const started = performance.now();
    let lastFrame = -1;
    function frame(now) {
      if (job !== current || current.recorder.state !== 'recording') return;
      const elapsed = Math.min(current.duration, Math.max(0, (now - started) / 1000));
      const frameNumber = Math.floor(elapsed * fps);
      if (frameNumber > lastFrame) {
        draw();
        lastFrame = frameNumber;
      }
      progress.value = elapsed / current.duration;
      const prefix = session.batch ? current.preset + '（' + session.index + ' / 4）' : '';
      const duration = current.stopAtLoop ? '，錄至首輪結尾' : ' / ' + current.duration + ' 秒';
      const message = prefix + '錄製中 ' + elapsed.toFixed(1) + duration;
      if (status.textContent !== message) status.textContent = message;
      if (elapsed < current.duration) current.frame = requestAnimationFrame(frame);
      else if (current.stopAtLoop) end('首輪錄製逾時。已完成的影片仍可下載。');
      else current.recorder.stop();
    }
    current.recorder.start(1000);
    send(current, 'resume-export');
    current.frame = requestAnimationFrame(frame);
  }

  function nextClip() {
    const clip = session.clips[session.index++];
    if (!clip) {
      end(session.batch ? '四支影片已完成，可以分別下載。' : '影片已完成。');
      if (!download.hidden) download.focus();
      return;
    }
    const preview = document.createElement('iframe');
    preview.className = 'video-renderer';
    preview.title = '影片錄製畫布';
    preview.setAttribute('aria-hidden', 'true');
    preview.tabIndex = -1;
    const channel = 'video-' + performance.now();
    const current = job = { ...clip, preview, channel };
    const params = new URLSearchParams({ id: clip.id, channel, export: '1', seed: clip.seed });
    if (clip.preset) params.set('preset', clip.preset);
    preview.src = 'template.html?' + params;
    progress.value = 0;
    status.textContent = (clip.preset ?? '') + ' 準備錄製畫布…';
    current.deadline = setTimeout(() => end('錄製畫布載入逾時。'), 15000);
    document.body.append(preview);
  }

  window.addEventListener('message', async event => {
    const current = job;
    if (!current || event.source !== current.preview.contentWindow || event.origin !== origin ||
        event.data?.hub !== 'runner' || event.data.channel !== current.channel) return;
    switch (event.data.kind) {
      case 'ready':
        send(current, 'start-export', {
          seed: current.seed, values: current.values,
          stopAtLoop: current.stopAtLoop, audio: Boolean(session.audioContext)
        });
        break;
      case 'export-ready':
        clearTimeout(current.deadline);
        try {
          if (session.audioContext) {
            current.reference = await P5HubScore.prepare(session.audioContext, current.id);
            if (job !== current) return;
          }
          record(current);
        } catch (error) {
          if (job !== current) return;
          console.error(error);
          end('無法開始錄製，請試用較小的解析度或另一個瀏覽器。');
        }
        break;
      case 'export-finished':
        if (current.recorder?.state === 'recording') current.recorder.stop();
        break;
      case 'score':
        current.score?.update(event.data);
        break;
      case 'error':
        end(event.data.text);
        break;
    }
  });

  async function begin(isBatch) {
    if (session || !selection || !widthField.reportValidity() || !heightField.reportValidity()) return;
    const width = widthField.valueAsNumber, height = heightField.valueAsNumber;
    const fps = Number(fpsField.value);
    if (width * height > 3840 * 2160) {
      status.textContent = '總像素數上限為 8,294,400。';
      return;
    }
    const audio = isBatch || audioField.checked;
    const formats = audio ?
      ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] :
      ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mime = formats.find(type => window.MediaRecorder?.isTypeSupported(type));
    if (!mime || !HTMLCanvasElement.prototype.captureStream) {
      status.textContent = '這個瀏覽器目前無法錄製畫布。';
      return;
    }
    const clips = isBatch ? P5HubVideoBatch : [{ ...selection, duration: durationField.valueAsNumber }];
    clearDownloads();
    const current = session = { index: 0, batch: isBatch, clips, width, height, fps, mime };
    setBusy(true);
    selection.recordingChanged?.(true);
    try {
      if (audio) {
        current.audioContext = P5HubScore.context();
        await current.audioContext.resume();
      }
      if (current === session) nextClip();
    } catch (error) {
      console.error(error);
      if (current === session) end('瀏覽器無法啟用錄製配樂。');
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    begin(false);
  });
  batch.addEventListener('click', () => begin(true));
  cancel.addEventListener('click', () => {
    if (session) end('已取消錄製。已完成的影片仍可下載。');
  });
  byId('video-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (session) end('');
    clearDownloads();
  });
  document.addEventListener('visibilitychange', () => {
    if (session && document.hidden) end('已停止錄製。請留在此分頁重試。');
  });

  window.P5HubVideo = {
    open(snapshot) {
      selection = snapshot;
      const audio = Boolean(snapshot.values.soundtrack);
      widthField.value = audio ? 1024 : Math.round(snapshot.width / 2) * 2;
      heightField.value = audio ? 1024 : Math.round(snapshot.height / 2) * 2;
      durationField.value = snapshot.values.duration ?? 30;
      fpsField.value = audio ? '60' : '30';
      audioField.checked = audio;
      byId('video-audio-wrap').hidden = !audio;
      status.textContent = '批次錄製會使用指定種子。前三件錄到首輪結尾，04S 錄 95 秒。';
      clearDownloads();
      dialog.showModal();
    }
  };
})();

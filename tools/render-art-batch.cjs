'use strict';

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');

const root = path.resolve(__dirname, '..');
const [destination, sizeArg = '1024', fpsArg = '60', ...requested] = process.argv.slice(2);
const size = Number(sizeArg), fps = Number(fpsArg);
if (!destination || !Number.isInteger(size) || size < 120 || size > 2880 || size % 2 || ![30, 60].includes(fps)) {
  throw Error('Usage: node tools/render-art-batch.cjs <output-directory> [even-size] [30|60] [preset IDs...]');
}
const out = path.resolve(destination);
fs.mkdirSync(out, { recursive: true });
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'p5-art-video-'));
const chromePath = process.env.P5_CHROME || (process.platform === 'win32' ?
  'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'chromium');
const ffmpeg = process.env.P5_FFMPEG || 'ffmpeg';
const run = promisify(execFile);

async function renderBatch(size, fps, requested) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  const sampleRate = 44100;
  const wait = (kind, action, frame, channel) => new Promise((resolve, reject) => {
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== location.origin ||
          event.data?.hub !== 'runner' || event.data.channel !== channel) return;
      if (event.data.kind === kind || event.data.kind === 'error') {
        clearTimeout(timer);
        removeEventListener('message', receive);
        if (event.data.kind === 'error') reject(Error(event.data.text));
        else resolve(event.data);
      }
    }
    const timer = setTimeout(() => {
      removeEventListener('message', receive);
      reject(Error(kind + ' timed out'));
    }, 20000);
    addEventListener('message', receive);
    action();
  });
  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', body });
    if (!res.ok) throw Error(await res.text());
  }
  function encodeFrame() {
    // Synchronous snapshots avoid waiting for a separate browser task between fixed steps.
    if (typeof Uint8Array.fromBase64 === 'function') {
      const image = canvas.toDataURL('image/jpeg', .96);
      return Uint8Array.fromBase64(image.slice(image.indexOf(',') + 1));
    }
    return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .96));
  }
  function wav(buffer, frames) {
    const channels = buffer.numberOfChannels;
    const raw = new ArrayBuffer(44 + frames * channels * 2);
    const data = new DataView(raw);
    const code = (offset, chars) => [...chars].forEach((char, i) => data.setUint8(offset + i, char.charCodeAt(0)));
    code(0, 'RIFF'); code(8, 'WAVE'); code(12, 'fmt '); code(36, 'data');
    data.setUint32(4, raw.byteLength - 8, true);
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, channels, true);
    data.setUint32(24, buffer.sampleRate, true);
    data.setUint32(28, buffer.sampleRate * channels * 2, true);
    data.setUint16(32, channels * 2, true);
    data.setUint16(34, 16, true);
    data.setUint32(40, raw.byteLength - 44, true);
    const samples = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
    for (let frame = 0; frame < frames; frame++) {
      for (let channel = 0; channel < channels; channel++) {
        const value = Math.max(-1, Math.min(1, samples[channel][frame]));
        data.setInt16(44 + (frame * channels + channel) * 2, Math.round(value * 32767), true);
      }
    }
    return new Blob([raw], { type: 'audio/wav' });
  }
  const clips = requested.length ?
    [...new Map([...P5HubVideoBatch, ...P5HubPreviousExhibitionBatch, ...P5HubRevisedExhibitionBatch,
      ...P5HubExhibitionBatch].map(clip => [clip.preset, clip])).values()].filter(clip => requested.includes(clip.preset)) : P5HubVideoBatch;
  if (new Set(requested).size && clips.length !== new Set(requested).size) {
    throw Error('Unknown preset in the requested batch');
  }
  for (const clip of clips) {
    const { id, preset, seed, duration, stopAtLoop } = clip;
    const channel = preset + '-frames';
    const params = new URLSearchParams({ id, preset, seed, channel, export: '1', step: '1' });
    const frame = document.createElement('iframe');
    const send = (command, fields = {}) => frame.contentWindow.postMessage({
      hub: 'shell', kind: 'command', channel, command, ...fields
    }, location.origin);
    await wait('ready', () => {
      frame.src = 'template.html?' + params;
      document.body.append(frame);
    }, frame, channel);
    await wait('export-ready', () => send('start-export', { stopAtLoop }), frame, channel);
    const source = frame.contentDocument.querySelector('.hub-canvas');
    const scale = size / Math.max(source.width, source.height);
    const width = source.width * scale, height = source.height * scale;
    const offline = new OfflineAudioContext(2, duration * sampleRate, sampleRate);
    const fader = offline.createGain();
    fader.connect(offline.destination);
    const reference = await P5HubScore.prepare(offline, id);
    const score = P5HubScore.create(offline, fader, id, .85, reference);
    await post('/begin', preset + '-' + id + '-' + seed);
    send('resume-export');
    await new Promise(resolve => setTimeout(resolve, 25));
    let frames = 0;
    let done = false;
    let buffer = [];
    let previousScore;
    for (; frames < duration * fps && !done; frames++) {
      const step = frames === 0 ? 0 : 1000 / fps;
      const state = frame.contentWindow.P5HubRenderFrame(step);
      done = state.done;
      if (state.score && !done && (frames % 3 === 0 || state.score.stage !== previousScore?.stage ||
          state.score.pushCue !== previousScore?.pushCue || state.score.event !== previousScore?.event)) {
        if (id === 'nowhere-away' && state.score.stage !== previousScore?.stage &&
            (state.score.stage === 'flip' || previousScore?.stage === 'flip')) {
          await post('/cue', state.score.stage + ' @ frame ' + frames);
        }
        previousScore = state.score;
        score.update({ ...state.score, at: frames / fps });
      }
      ctx.drawImage(source, (size - width) / 2, (size - height) / 2, width, height);
      const image = await encodeFrame();
      if (!image) throw Error('Unable to render frame ' + frames);
      buffer.push(image);
      if (buffer.length === 16) {
        await post('/frames', new Blob(buffer));
        buffer = [];
      }
      if ((frames + 1) % (fps * 10) === 0) await post('/progress', String((frames + 1) / fps));
    }
    if (stopAtLoop && !done) throw Error(preset + ' did not reach the end of its first cycle');
    if (buffer.length) await post('/frames', new Blob(buffer));
    frame.remove();
    const length = frames / fps;
    fader.gain.setValueAtTime(1, Math.max(0, length - .4));
    fader.gain.linearRampToValueAtTime(0, length);
    const soundtrack = await offline.startRendering();
    await post('/audio', wav(soundtrack, Math.round(length * sampleRate)));
    await post('/finish', String(frames));
  }
  await post('/complete');
}

function read(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => resolve(Buffer.concat(chunks).toString()));
    request.on('error', reject);
  });
}

let current, browser, timer, stopped = false;
function shutdown(error) {
  if (stopped) return;
  stopped = true;
  if (error) {
    console.error(error);
    process.exitCode = 1;
  }
  clearTimeout(timer);
  browser?.kill();
  current?.encoder.kill();
  server.closeAllConnections();
  server.close();
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'POST') {
      switch (url.pathname) {
        case '/begin': {
          const name = await read(request);
          if (current || !/^0[1-4][A-Z]-[a-z-]+-\d+$/.test(name)) throw Error('Invalid job');
          const output = path.join(out, name + '-' + size + '-' + fps + 'fps.mp4');
          if (fs.existsSync(output)) throw Error('Output already exists: ' + output);
          const video = path.join(scratch, name + '-video.mp4');
          const audio = path.join(scratch, name + '.wav');
          const encoder = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-f', 'image2pipe',
            '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0', '-c:v', 'libx264',
            '-threads', '4', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', video],
          { stdio: ['pipe', 'inherit', 'inherit'], windowsHide: true });
          const encoded = new Promise(resolve => {
            encoder.once('close', code => resolve(code === 0));
            encoder.once('error', error => { console.error(error); resolve(false); });
          });
          encoder.stdin.on('error', error => console.error(error));
          current = { name, encoder, encoded, video, audio, output };
          console.log('Rendering', name);
          break;
        }
        case '/frames':
        case '/audio': {
          const stream = url.pathname === '/frames' ? current.encoder.stdin : fs.createWriteStream(current.audio);
          const audio = url.pathname === '/audio';
          await new Promise((resolve, reject) => {
            stream.once('error', reject);
            const finished = () => { stream.removeListener('error', reject); resolve(); };
            if (audio) stream.once('finish', finished);
            else request.once('end', finished);
            request.once('error', reject);
            request.pipe(stream, { end: audio });
          });
          break;
        }
        case '/progress':
          console.log(current.name, await read(request), 's');
          break;
        case '/cue':
          console.log(current.name, await read(request));
          break;
        case '/finish': {
          const frames = Number(await read(request));
          current.encoder.stdin.end();
          if (!await current.encoded) throw Error('Video encoder failed');
          await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-n', '-i', current.video, '-i', current.audio,
            '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
            '-movflags', '+faststart', current.output]);
          console.log('Saved', current.output, frames, 'frames');
          fs.unlinkSync(current.video);
          fs.unlinkSync(current.audio);
          current = undefined;
          break;
        }
        case '/complete':
          response.writeHead(204).end();
          shutdown();
          return;
        case '/error':
          throw Error(await read(request));
        default:
          return response.writeHead(404).end();
      }
      response.writeHead(204).end();
    } else if (url.pathname === '/p5/__batch') {
      const page = '<!doctype html><body><script src="works.js"></script><script src="score.js"></script><script>' +
        '(' + renderBatch.toString() + ')(' + size + ',' + fps + ',' + JSON.stringify(requested) + ').catch(error => ' +
        'fetch("/error",{method:"POST",body:String(error.stack)}));</script>';
      response.writeHead(200, { 'Content-Type': 'text/html;charset=utf-8' }).end(page);
    } else {
      const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
      const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.flac': 'audio/flac' };
      fs.readFile(file, (error, data) => {
        if (error) return response.writeHead(404).end();
        response.writeHead(200, { 'Content-Type': (mime[path.extname(file)] || 'application/octet-stream') + ';charset=utf-8' }).end(data);
      });
    }
  } catch (error) {
    response.writeHead(500).end(String(error.message));
    shutdown(error);
  }
});

server.listen(0, '127.0.0.1', () => {
  browser = spawn(chromePath, ['--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--no-default-browser-check', '--user-data-dir=' + path.join(scratch, 'chrome'),
    'http://127.0.0.1:' + server.address().port + '/p5/__batch'], { windowsHide: true, stdio: 'ignore' });
  browser.once('error', shutdown);
  browser.once('exit', code => {
    if (!stopped) shutdown(Error('Browser exited during the render (' + code + ')'));
  });
  timer = setTimeout(() => shutdown(Error('Batch render timed out')), 40 * 60 * 1000);
});

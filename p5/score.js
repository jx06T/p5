'use strict';

(() => {
  const music = {
    'shape-of-popularity': { step: .24, play: paper },
    'scale-of-time': { step: .19, play: rings },
    'one-centimeter': { step: .37, play: shore },
    'nowhere-away': { step: .25, play: cube }
  };
  const referenceFiles = {
    'shape-of-popularity': '01-shape-of-popularity.flac',
    'scale-of-time': '02-scale-of-time.flac',
    'one-centimeter': '03-one-centimeter-soft-hold.flac',
    'nowhere-away': '04-nowhere-away-background.flac'
  };
  const decoded = new WeakMap();

  function prepare(context, id) {
    const file = referenceFiles[id];
    if (!file) return Promise.resolve(null);
    let scores = decoded.get(context);
    if (!scores) {
      scores = new Map();
      decoded.set(context, scores);
    }
    if (!scores.has(id)) {
      const load = name => fetch('audio/' + name).then(response => {
        if (!response.ok) throw Error('Unable to load soundtrack: ' + name);
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes));
      const reference = id === 'nowhere-away' ?
        Promise.all([load(file), load('04-nowhere-away-sweeps.flac')]).then(([bed, sweeps]) => ({ bed, sweeps })) :
        load(file);
      const buffer = reference.catch(error => {
        scores.delete(id);
        throw error;
      });
      scores.set(id, buffer);
    }
    return scores.get(id);
  }

  function paper(beat, { progress }, variation, tone, grain) {
    const final = progress > .85;
    if (beat % (final ? 2 : 3) === 0) grain(final ? 1200 : 1800 + variation * 1300, .075, .055);
    if (beat % 4 === 0) {
      const notes = [57, 60, 64, 62, 55, 69];
      const pitch = final ? 57 : notes[(Math.floor(beat / 4) + Math.floor(variation * 3)) % notes.length];
      tone(pitch, .33, .12, .014);
      tone(pitch + 12, .12, .035, .012, 'triangle');
    }
  }

  function rings(beat, { progress }, variation, tone) {
    const notes = [45, 52, 57, 60, 55, 64, 62, 57];
    const stride = progress < .35 ? 6 : progress < .7 ? 3 : 2;
    if (beat % stride === 0) {
      const pitch = notes[(Math.floor(beat / stride) + Math.floor(variation * 2)) % notes.length];
      tone(pitch, .55, .16, .012, 'triangle');
      tone(pitch + 19, .14, .036, .009);
    }
    if (beat % 12 === 0) tone(33 + (beat % 24 === 0 ? 0 : 7), 1.75, .075, .38);
  }

  function shore(beat, { progress }, variation, tone, grain) {
    const fade = 1 - progress * .82;
    if (beat % 5 === 0) {
      const pitch = [50, 57, 60, 55][Math.floor(beat / 5) % 4];
      tone(pitch, 2.05, .115 * fade, .68);
      tone(pitch + 12, 1.9, .055 * fade, .45);
    }
    if (beat % 3 === 1) grain(520 + 340 * variation + progress * 700, .32, .095 * fade);
  }

  function cube(beat, { stage }, variation, tone, grain) {
    if (beat % 16 === 0) tone(stage === 'flip' ? 38 : 40, 2.6, .12, .65);
    if (stage === 'flip') {
      if (beat % 4 === 0) tone(50 + (beat % 8 ? 2 : 0), 1.15, .083, .3);
      return;
    }
    if (stage === 'appear' || stage === 'drop') {
      grain(1600 + variation * 2200, .14, .11);
      if (beat % 2 === 0) tone(64 + Math.floor(variation * 7), .28, .065, .015);
    } else if (beat % 4 === 0) {
      grain(850 + variation * 1100, .17, .065);
      tone(beat % 8 === 0 ? 52 : 57, .63, .075, .065, 'triangle');
    }
  }

  function create(context, output, id, volume = .68, reference) {
    const composition = music[id];
    if (!composition) return null;
    const bed = reference?.bed ?? reference;
    const sweeps = reference?.sweeps;
    const mix = context.createGain();
    mix.gain.value = volume;
    mix.connect(output);
    const noise = context.createBuffer(1, Math.round(context.sampleRate * .42), context.sampleRate);
    const samples = noise.getChannelData(0);
    let random = 0x134923;
    for (let i = 0; i < samples.length; i++) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      samples[i] = random / 0x80000000 - 1;
    }

    let cursor, previous, bus, sample, sampleGain, sampleOrigin, referenceLevel;
    function mute() {
      if (bus) {
        const muted = bus;
        muted.gain.setTargetAtTime(.0001, context.currentTime, .018);
        setTimeout(() => muted.disconnect(), 170);
      }
      if (sample) {
        try { sample.stop(context.currentTime + .12); } catch {}
      }
      sample = sampleGain = sampleOrigin = referenceLevel = undefined;
      bus = cursor = previous = undefined;
    }

    function envelope(source, destination, at, duration, gain, attack) {
      if (gain < .001) return;
      const amp = context.createGain();
      amp.gain.setValueAtTime(.0001, at);
      amp.gain.exponentialRampToValueAtTime(gain, at + attack);
      amp.gain.exponentialRampToValueAtTime(.0001, at + duration);
      source.connect(amp);
      amp.connect(destination);
      source.start(at);
      source.stop(at + duration + .015);
    }

    function sweepEcho(source, now, seconds, offline) {
      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 125;
      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2800;
      source.connect(highpass);
      highpass.connect(lowpass);

      const send = context.createGain();
      // Feed the body of the playing sweep into the delays, gently rounding its initial attack.
      send.gain.setValueAtTime(0, now + .025);
      send.gain.linearRampToValueAtTime(1, now + .32);
      send.gain.setValueAtTime(1, now + .73);
      send.gain.linearRampToValueAtTime(0, now + 1.17);
      lowpass.connect(send);
      const tail = context.createGain();
      const tailAfterFlip = .78;
      tail.gain.setValueAtTime(1, now + Math.max(0, seconds - .08));
      tail.gain.linearRampToValueAtTime(0, now + seconds + tailAfterFlip);
      tail.connect(bus);
      for (const [delay, level] of [
        [.11, .33], [.22, .25], [.34, .19], [.47, .125], [.59, .09], [.73, .075], [.85, .045], [.96, .034]
      ]) {
        const repeat = context.createDelay(seconds);
        repeat.delayTime.value = seconds * delay;
        const tap = context.createGain();
        tap.gain.value = level;
        send.connect(repeat);
        repeat.connect(tap);
        tap.connect(tail);
      }
      if (!offline) setTimeout(() => tail.disconnect(), (seconds + tailAfterFlip + .12) * 1000);
    }

    // A short, stereo resonator for the materials in the picture. Use the same
    // audio clock as the recorded stems for both playback and offline exports.
    function resonance(now, midi, duration, level, pan, attack, overtones) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = pan;
      stereo.connect(bus);
      const hz = 440 * 2 ** ((midi - 69) / 12);
      for (const [ratio, weight, decay] of overtones) {
        const source = context.createOscillator();
        source.frequency.value = hz * ratio;
        const gain = context.createGain();
        const peak = level * weight;
        const end = now + duration * decay;
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(peak, now + attack);
        gain.gain.exponentialRampToValueAtTime(.00001, end);
        source.connect(gain);
        gain.connect(stereo);
        source.start(now);
        source.stop(end + .02);
        if (ratio === 1) source.onended = () => stereo.disconnect();
      }
    }

    function brush(now, frequency, length, level, pan) {
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = .8;
      const stereo = context.createStereoPanner();
      stereo.pan.value = pan;
      filter.connect(stereo);
      stereo.connect(bus);
      envelope(source, filter, now, length, level, .009);
      source.onended = () => { filter.disconnect(); stereo.disconnect(); };
    }

    function playDetails(state, last, now) {
      const { liveScore: level, event, progress, pan = 0 } = state;
      const struck = event && event !== last.event;
      const glass = [[1, 1, 1], [2.003, .26, .8], [3.01, .1, .62]];
      const wood = [[1, 1, 1], [1.994, .38, .56], [3.92, .14, .36]];
      if (id === 'shape-of-popularity' && struck) {
        const spread = 1 - progress;
        const pitch = [62, 69, 74, 65, 72][(event + state.seed) % 5];
        brush(now, 960 + spread * 1750, .095, level * (.075 + .11 * spread), pan * spread);
        if (state.final) {
          resonance(now, 38, 1.45, .115 * level, 0, state.early ? .004 : .016, wood);
          brush(now, 650, .23, .19 * level, 0);
        } else if (event % 3 === 1 && spread > .15) {
          resonance(now, pitch, .75, .043 * level * spread, pan * spread, .009, wood);
        }
      } else if (id === 'scale-of-time') {
        if (struck) {
          resonance(now, [50, 45, 41][event - 1], 2.25, .086 * level, pan, .12, wood);
        }
        if (state.stage === 'hold' && last.stage !== 'hold') {
          resonance(now, 50, 2.4, .067 * level, -.16, .18, glass);
          resonance(now + .07, 69, 2, .024 * level, .23, .14, glass);
        }
      } else if (id === 'one-centimeter' && struck) {
        const note = [81, 76, 72, 69, 62, 57][event - 1];
        const side = event % 2 ? -.42 : .42;
        resonance(now, note, 3.2, .047 * level, side, .22, glass);
        resonance(now + .23, note - 12, 2.9, .026 * level, -side, .38, glass);
      } else if (id === 'nowhere-away' && state.time > last.time) {
        const load = Math.max(state.pushLoad, state.falling);
        const tick = Math.floor(state.time * 9);
        if (load > .09 && tick !== Math.floor(last.time * 9)) {
          const fraction = (Math.imul(tick ^ state.seed, 2654435761) >>> 0) / 4294967296;
          const position = state.falling > state.pushLoad ? fraction - .5 : pan;
          brush(now, 900 + 1650 * fraction, .16, .128 * level * load, position);
          if (fraction < .45) resonance(now, fraction < .2 ? 74 : 81, .39, .026 * level * load, position, .006, glass);
        }
      }
    }

    function referenceScore(state, last, restart) {
      const { time, stage, at } = state;
      const now = at ?? context.currentTime;
      const loopBed = id === 'nowhere-away';
      const liveDrift = at === undefined && stage !== 'hold' && sample &&
        Math.abs(now - sampleOrigin - time) > .22;
      if (restart || liveDrift) {
        if (sample) {
          sampleGain.gain.setTargetAtTime(.0001, now, .022);
          sample.stop(now + .14);
          sample = undefined;
        }
        if (loopBed || time < bed.duration) {
          sample = context.createBufferSource();
          sampleGain = context.createGain();
          sampleGain.gain.setValueAtTime(time < .1 ? 1 : .0001, now);
          sample.buffer = bed;
          sample.loop = loopBed;
          sample.connect(sampleGain);
          sampleGain.connect(bus);
          const node = sample;
          const gain = sampleGain;
          node.onended = () => { node.disconnect(); gain.disconnect(); };
          sample.start(now, loopBed ? time % bed.duration : time);
          sampleOrigin = now - time;
          referenceLevel = undefined;
        }
      }
      // Ease the dense late piano passages without changing their notes or event timing.
      const level = id === 'scale-of-time' ? 1 - .16 * Math.max(0, (state.progress - .55) / .45) : 1;
      if (sample && (referenceLevel === undefined || Math.abs(level - referenceLevel) >= .025)) {
        sampleGain.gain.setTargetAtTime(level, now, .09);
        referenceLevel = level;
      }
      if (state.liveScore && !restart) playDetails(state, last, now);
      if (id !== 'nowhere-away' || restart) return;
      if (sweeps && state.pushCue && state.pushCue !== last?.pushCue) {
        const gesture = context.createBufferSource();
        gesture.buffer = sweeps;
        gesture.playbackRate.value = Math.max(.78, Math.min(1.25, 2.05 / state.sweepPeriod));
        const template = (state.pushDirection < 0 ? 2 : 0) + (state.pushAccent ? 1 : 0);
        if (state.liveScore) {
          const contact = context.createGain();
          contact.gain.value = 1 + state.liveScore * (state.pushLoad * .64 - .43);
          gesture.connect(contact);
          contact.connect(bus);
          gesture.onended = () => { gesture.disconnect(); contact.disconnect(); };
        } else {
          gesture.connect(bus);
          gesture.onended = () => gesture.disconnect();
        }
        if (state.echoToFlip > .25) sweepEcho(gesture, now, state.echoToFlip, at !== undefined);
        gesture.start(now, template * 3.6, 3.6);
      }
      if (stage === 'flip' && last?.stage !== 'flip') {
        const seconds = state.flipSeconds ?? state.stageDuration ?? 3.5;
        const length = seconds + .18;
        const low = context.createOscillator();
        low.frequency.setValueAtTime(84, now);
        low.frequency.exponentialRampToValueAtTime(43, now + seconds * .91);
        envelope(low, bus, now, length, .146, seconds * .34);
        const air = context.createBufferSource();
        air.buffer = noise;
        air.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(390, now);
        filter.frequency.exponentialRampToValueAtTime(1300, now + seconds * .74);
        filter.frequency.exponentialRampToValueAtTime(290, now + length);
        filter.Q.value = .56;
        filter.connect(bus);
        envelope(air, filter, now, length, .18, seconds * .59);
        air.onended = () => filter.disconnect();
      } else if (last?.stage === 'flip' && (stage === 'appear' || stage === 'drop' || stage === 'sweep')) {
        const landing = context.createOscillator();
        landing.frequency.setValueAtTime(102, now);
        landing.frequency.exponentialRampToValueAtTime(47, now + .23);
        envelope(landing, bus, now, .59, .14, .022);
        const settling = state.stageDuration ?? 2.4;
        if (settling > 0) {
          for (const [offset, pitch, level, pan] of [
            [.035, 1760, .088, -.28], [.11, 2310, .076, .31], [.22, 1550, .059, -.19],
            [.4, 1950, .044, .23], [.63, 1250, .029, -.12], [.85, 1050, .019, .11]
          ]) {
            const piece = context.createBufferSource();
            piece.buffer = noise;
            const band = context.createBiquadFilter();
            band.type = 'bandpass';
            band.frequency.value = pitch;
            band.Q.value = 1.1;
            const stereo = context.createStereoPanner();
            stereo.pan.value = pan;
            band.connect(stereo);
            stereo.connect(bus);
            envelope(piece, band, now + offset * settling, .16, level, .009);
            piece.onended = () => { band.disconnect(); stereo.disconnect(); };
          }
        }
      }
    }

    return {
      update(state) {
        if (state.paused) { mute(); return; }
        const { time, stage, seed } = state;
        const last = previous;
        const restart = !last || seed !== last.seed || time < last.time || time - last.time > .38;
        if (restart) {
          mute();
          bus = context.createGain();
          bus.connect(mix);
          cursor = Math.ceil(time / composition.step - .09);
        }
        previous = state;
        if (reference) {
          referenceScore(state, last, restart);
          return;
        }
        if (stage === 'hold') return;
        const next = Math.floor((time + .105) / composition.step);
        for (; cursor <= next; cursor++) {
          const at = (state.at ?? context.currentTime) + Math.max(.013, cursor * composition.step - time);
          const hash = Math.imul((seed ^ Math.imul(cursor + 1, 0x9e3779b1)) >>> 0, 0x45d9f3b);
          const variation = (hash >>> 0) / 0x100000000;
          const tone = (pitch, length, gain, attack, wave = 'sine') => {
            const osc = context.createOscillator();
            osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
            osc.type = wave;
            envelope(osc, bus, at, length, gain, attack);
          };
          const grain = (frequency, length, gain) => {
            const source = context.createBufferSource();
            source.buffer = noise;
            const filter = context.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = frequency;
            filter.Q.value = .85;
            filter.connect(bus);
            envelope(source, filter, at, length, gain, .014);
            source.onended = () => filter.disconnect();
          };
          composition.play(cursor, state, variation, tone, grain);
        }
      },
      mute,
      close() { mute(); mix.disconnect(); }
    };
  }

  window.P5HubScore = {
    create,
    prepare,
    context: () => new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 })
  };
})();

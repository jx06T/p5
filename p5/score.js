'use strict';

(() => {
  const music = {
    'shape-of-popularity': { step: .24, play: paper },
    'scale-of-time': { step: .19, play: rings },
    'one-centimeter': { step: .37, play: shore },
    'nowhere-away': { step: .25, play: cube }
  };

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

  function create(context, output, id, volume = .68) {
    const composition = music[id];
    if (!composition) return null;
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

    let cursor, previous, bus;
    function mute() {
      if (bus) {
        const muted = bus;
        muted.gain.setTargetAtTime(.0001, context.currentTime, .018);
        setTimeout(() => muted.disconnect(), 170);
      }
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

    return {
      update(state) {
        if (state.paused) { mute(); return; }
        const { time, stage, seed } = state;
        if (!previous || seed !== previous.seed || time < previous.time || time - previous.time > .38) {
          mute();
          bus = context.createGain();
          bus.connect(mix);
          cursor = Math.ceil(time / composition.step - .09);
        }
        previous = state;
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
    context: () => new (window.AudioContext || window.webkitAudioContext)()
  };
})();

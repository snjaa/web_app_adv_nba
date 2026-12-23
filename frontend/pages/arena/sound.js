import { timeline } from './motion.js';

// Crossings keep the mixer aligned with the ball at any playback rate.
export function cuesBetween(f, from, to) {
  if (from < 0 || to <= from) return [];
  const a = timeline(f, from),
    b = timeline(f, to),
    cues = [];
  const crosses = (t) => a.u < t && b.u >= t;
  const shot = f.make != null;
  if (
    b.u >= 0.28 &&
    b.u < (shot && f.handler !== f.shooter ? 0.4 : 0.61) &&
    Math.floor((from * 0.009) / Math.PI) !== Math.floor((to * 0.009) / Math.PI)
  )
    cues.push('dribble');
  if (shot && f.handler !== f.shooter && f.pass === 'Bounce' && crosses(0.505)) cues.push('bounce');
  if (a.shot > 3 && b.shot <= 3) cues.push('clock');
  if (f.block && crosses(0.755)) cues.push('block');
  if (crosses(0.87)) {
    if (f.ft.length || /foul|violation|Out of bounds/.test(f.kind)) cues.push('whistle');
    if (shot && !f.block && (f.make || !f.ft.length)) cues.push(f.make ? 'net' : 'rim');
  }
  f.ft.forEach((made, i) => {
    if (a.free < i + 0.87 && b.free >= i + 0.87) cues.push(made ? 'net' : 'rim');
  });
  return cues;
}

// Original synthesized cues. No playback until explicit user interaction.
export function soundDesk() {
  const levels = { Master: 50, Crowd: 18, Gameplay: 60, Interface: 35 };
  let ctx,
    bed,
    noise,
    muted = true;
  function volume(bus) {
    return muted ? 0 : (levels.Master * levels[bus]) / 10000;
  }
  function tone(freq, stop, time = 0.1, bus = 'Gameplay', amount = 0.36) {
    if (!ctx || !volume(bus)) return;
    const t = ctx.currentTime,
      g = ctx.createGain(),
      osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(stop, t + time);
    g.gain.setValueAtTime(volume(bus) * amount, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    osc.connect(g).connect(ctx.destination);
    osc.start();
    osc.stop(t + time);
  }
  function rustle(freq, time, strength) {
    if (!noise || !volume('Gameplay')) return;
    const t = ctx.currentTime,
      src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    src.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.3, t + time);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume('Gameplay') * strength, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + time);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t, 0, time);
  }
  function crowd(cheer = false) {
    if (!bed) return;
    const gain = bed.gain,
      t = ctx.currentTime;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(volume('Crowd') * (cheer ? 0.78 : 0.18), t);
    gain.linearRampToValueAtTime(volume('Crowd') * 0.18, t + 0.85);
  }
  function toggle() {
    if (!ctx) {
      ctx = new AudioContext();
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.loop = true;
      source.buffer = noise;
      const eq = ctx.createBiquadFilter();
      eq.frequency.value = 780;
      bed = ctx.createGain();
      source.connect(eq).connect(bed).connect(ctx.destination);
      source.start();
    }
    muted = !muted;
    ctx.resume();
    crowd();
  }
  return {
    levels,
    toggle,
    get muted() {
      return muted;
    },
    adjust(k, v) {
      levels[k] = v;
      crowd();
    },
    cue(kind) {
      if (kind === 'button') tone(390, 710, 0.08, 'Interface');
      if (kind === 'draft') tone(480, 1100, 0.21, 'Interface');
      if (kind === 'dribble') tone(143, 52, 0.14);
      if (kind === 'bounce') {
        tone(168, 48, 0.21);
        rustle(920, 0.09, 0.42);
      }
      if (kind === 'block') rustle(1450, 0.12, 0.7);
      if (kind === 'rim') tone(682, 286, 0.16);
      if (kind === 'net') {
        rustle(5600, 0.29, 0.68);
        crowd(true);
      }
      if (kind === 'whistle') tone(2030, 2300, 0.4);
      if (kind === 'clock') tone(840, 840, 0.12);
      if (kind === 'horn') {
        tone(131, 125, 0.88);
        tone(162, 155, 0.88);
      }
    },
    close() {
      ctx?.close();
    },
  };
}

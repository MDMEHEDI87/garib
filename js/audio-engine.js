/**
 * AudioEngine — Continuous procedural cinematic ambient soundtrack & phase-synced SFX.
 * Built with Web Audio API: lush detuned pads, deep atmospheric sub-bass, soft felt piano/bells,
 * algorithmic stereo reverb, feedback delay, and automated phase cues.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.masterVolume = 0.78;
    this.paused = false;

    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.reverbSend = null;
    this.padFilter = null;
    this.subOsc = null;
    this.padOscs = [];

    this._chordIndex = 0;
    this._stepTimer = null;
    this._chordTimer = null;
    this._lastSparkleAt = 0;

    // Emotional D minor / F major cinematic progression (frequencies in Hz)
    this.chords = [
      { sub: 73.42, pad: [146.83, 220.00, 261.63, 329.63], arp: [587.33, 659.25, 698.46, 880.00, 1046.50] }, // Dm9
      { sub: 58.27, pad: [116.54, 174.61, 220.00, 293.66], arp: [523.25, 587.33, 698.46, 880.00, 932.33] }, // Bbmaj7
      { sub: 87.31, pad: [174.61, 220.00, 261.63, 329.63], arp: [523.25, 659.25, 698.46, 880.00, 1046.50] }, // Fmaj7
      { sub: 65.41, pad: [130.81, 196.00, 246.94, 293.66], arp: [587.33, 659.25, 783.99, 880.00, 1174.66] }, // Cadd9
    ];
  }

  initAndStart() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended' && !this.paused) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const now = this.ctx.currentTime;

    // Master dynamics compressor prevents clipping across layered swells
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, now);
    compressor.knee.setValueAtTime(18, now);
    compressor.ratio.setValueAtTime(4, now);
    compressor.attack.setValueAtTime(0.015, now);
    compressor.release.setValueAtTime(0.25, now);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.masterVolume, now);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.setValueAtTime(this.musicEnabled ? 0.65 : 0.0, now);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? 0.72 : 0.0, now);

    this.masterGain.connect(compressor);
    compressor.connect(this.ctx.destination);
    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);

    // Algorithmic lush stereo reverb + soft echo delay
    const convolver = this.ctx.createConvolver();
    convolver.buffer = this._createReverbImpulse(3.2, 2.4);
    const reverbWet = this.ctx.createGain();
    reverbWet.gain.setValueAtTime(0.45, now);

    const delayL = this.ctx.createDelay(1.0);
    delayL.delayTime.setValueAtTime(0.375, now);
    const delayFb = this.ctx.createGain();
    delayFb.gain.setValueAtTime(0.32, now);
    const delayFilter = this.ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.setValueAtTime(1600, now);

    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.setValueAtTime(1.0, now);

    this.reverbSend.connect(convolver);
    convolver.connect(reverbWet);
    reverbWet.connect(this.musicGain);

    this.reverbSend.connect(delayL);
    delayL.connect(delayFilter);
    delayFilter.connect(delayFb);
    delayFb.connect(delayL);
    delayFilter.connect(reverbWet);

    this._startContinuousPad();
    this._startMelodyScheduler();
    this.started = true;
  }

  _createReverbImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  _startContinuousPad() {
    const now = this.ctx.currentTime;
    const chord = this.chords[0];

    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.setValueAtTime(420, now);
    this.padFilter.Q.setValueAtTime(0.8, now);

    const padBus = this.ctx.createGain();
    padBus.gain.setValueAtTime(0.0, now);
    padBus.gain.linearRampToValueAtTime(0.24, now + 3.0);

    this.padFilter.connect(padBus);
    padBus.connect(this.musicGain);
    padBus.connect(this.reverbSend);

    // Warm sub-bass oscillator
    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = 'sine';
    this.subOsc.frequency.setValueAtTime(chord.sub, now);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.24, now);
    this.subOsc.connect(subGain);
    subGain.connect(this.musicGain);
    this.subOsc.start(now);

    // Detuned dual-oscillator pad voices
    this.padOscs = [];
    for (let i = 0; i < chord.pad.length; i++) {
      const freq = chord.pad[i];
      for (const detune of [-7, 7]) {
        const osc = this.ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(detune, now);
        const vGain = this.ctx.createGain();
        vGain.gain.setValueAtTime(0.06, now);
        osc.connect(vGain);
        vGain.connect(this.padFilter);
        osc.start(now);
        this.padOscs.push({ osc, voiceIndex: i });
      }
    }

    // Evolve chord progression smoothly every 7.5 seconds
    this._chordTimer = setInterval(() => {
      if (!this.ctx || this.paused || !this.musicEnabled) return;
      this._chordIndex = (this._chordIndex + 1) % this.chords.length;
      const nextChord = this.chords[this._chordIndex];
      const t = this.ctx.currentTime;

      this.subOsc.frequency.setTargetAtTime(nextChord.sub, t, 0.9);
      for (const entry of this.padOscs) {
        const targetFreq = nextChord.pad[entry.voiceIndex];
        entry.osc.frequency.setTargetAtTime(targetFreq, t, 0.9);
      }
    }, 7500);
  }

  _startMelodyScheduler() {
    let step = 0;
    this._stepTimer = setInterval(() => {
      if (!this.ctx || this.paused || !this.musicEnabled || this.ctx.state !== 'running') return;
      // Sparse emotional piano & bell phrasing (rests give space to breathe)
      if (step % 5 === 3) {
        step++;
        return;
      }
      const chord = this.chords[this._chordIndex];
      const noteIdx = (step * 2 + (step % 3)) % chord.arp.length;
      const freq = chord.arp[noteIdx];
      const isBell = step % 4 === 0;
      this._playMusicalNote(freq, isBell ? 'bell' : 'piano', isBell ? 0.08 : 0.13);
      step++;
    }, 1350);
  }

  _playMusicalNote(freq, timbre, peakGain) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    if (timbre === 'bell') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.5, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + 1.8);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.028);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    }

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.musicGain);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 2.75);
  }

  /**
   * Modulates filter brightness smoothly to reflect current cosmic intensity.
   */
  updateEnergy(state) {
    if (!this.started || !this.ctx || !this.padFilter) return;
    const now = this.ctx.currentTime;
    const energy = Math.min(1, state.coreGlow * 0.55 + state.portraitClarity * 0.35 + state.trailIntensity * 0.25);
    const targetCutoff = 380 + energy * 820;
    this.padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.35);
  }

  onPhaseEnter(phase) {
    if (!this.started || !this.ctx || !this.sfxEnabled || this.paused) return;

    switch (phase) {
      case 'PHASE_02_GALACTIC_AWAKENING':
        this._playFilteredSweep(140, 520, 3.2, 0.09);
        break;
      case 'PHASE_04_GRAVITATIONAL_COLLAPSE':
        this._playFilteredSweep(220, 960, 3.8, 0.11);
        break;
      case 'PHASE_05_PORTRAIT_FORMATION':
        this._playChordChime([523.25, 659.25, 783.99, 1046.5]);
        break;
      case 'PHASE_06_PORTRAIT_BLOOM':
        this._playMusicalNote(880.0, 'bell', 0.11);
        break;
      case 'PHASE_07_COSMIC_SHOCKWAVE':
        this._playShockwaveImpact();
        break;
      case 'PHASE_08_GALACTIC_DISPERSION':
        this._playFilteredSweep(880, 210, 2.8, 0.08);
        break;
      default:
        break;
    }
  }

  triggerTouchSparkle() {
    if (!this.started || !this.ctx || !this.sfxEnabled || this.paused) return;
    const nowMs = performance.now();
    if (nowMs - this._lastSparkleAt < 210) return;
    this._lastSparkleAt = nowMs;

    const chord = this.chords[this._chordIndex];
    const freq = chord.arp[(Math.random() * chord.arp.length) | 0] * 1.5;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.06, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    osc.connect(env);
    env.connect(this.sfxGain);
    env.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.95);
  }

  _playChordChime(freqs) {
    freqs.forEach((f, idx) => {
      setTimeout(() => {
        if (!this.ctx || !this.sfxEnabled || this.paused) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.09, now + 0.03);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
        osc.connect(env);
        env.connect(this.sfxGain);
        env.connect(this.reverbSend);
        osc.start(now);
        osc.stop(now + 2.5);
      }, idx * 85);
    });
  }

  _playShockwaveImpact() {
    const now = this.ctx.currentTime;
    // Deep cinematic sub thump
    const sub = this.ctx.createOscillator();
    const subEnv = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(108, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.85);
    subEnv.gain.setValueAtTime(0.001, now);
    subEnv.gain.linearRampToValueAtTime(0.42, now + 0.025);
    subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    sub.connect(subEnv);
    subEnv.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 1.5);

    // Cosmic dispersion air burst
    this._playFilteredSweep(1900, 180, 2.2, 0.16);
  }

  _playFilteredSweep(startFreq, endFreq, dur, peak) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, now);
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + dur * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    env.connect(this.reverbSend);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.65 : 0.0, this.ctx.currentTime, 0.08);
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
    if (this.ctx && this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.72 : 0.0, this.ctx.currentTime, 0.08);
    }
  }

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  setPaused(paused) {
    this.paused = paused;
    if (!this.ctx) return;
    if (paused && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    } else if (!paused && this.started && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
}

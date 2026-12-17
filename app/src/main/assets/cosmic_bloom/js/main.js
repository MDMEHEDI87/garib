import { PaletteEngine } from './palette-engine.js';
import { GalaxyEngine } from './galaxy-engine.js';
import { PortraitEngine } from './portrait-engine.js';
import { ParticleEngine } from './particle-engine.js';
import { AnimationDirector, PHASES } from './animation-director.js';
import { EffectsEngine } from './effects-engine.js';
import { AudioEngine } from './audio-engine.js';

class CosmicBloomApp {
  constructor() {
    this.canvas = document.getElementById('cosmos-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });

    this.entryOverlay = document.getElementById('entry-overlay');
    this.enterBtn = document.getElementById('enter-btn');
    this.hudControls = document.getElementById('hud-controls');
    this.musicBtn = document.getElementById('music-toggle');
    this.sfxBtn = document.getElementById('sfx-toggle');
    this.volumeSlider = document.getElementById('volume-slider');

    this.dpr = 1;
    this.width = 0;
    this.height = 0;
    this.isEntered = false;
    this.isPaused = false;
    this.rafId = null;
    this.lastTime = 0;
    this._hudIdleTimer = null;

    this.touchState = {
      active: false,
      x: 0,
      y: 0,
      ripples: [],
    };

    const budget = this._computeParticleBudget();
    this.paletteEngine = new PaletteEngine();
    this.galaxyEngine = new GalaxyEngine();
    this.portraitEngine = new PortraitEngine();
    this.particleEngine = new ParticleEngine(budget);
    this.director = new AnimationDirector();
    this.effectsEngine = new EffectsEngine();
    this.audioEngine = new AudioEngine();

    this._init();
  }

  _computeParticleBudget() {
    const cores = navigator.hardwareConcurrency || 4;
    const area = window.innerWidth * window.innerHeight;
    if (cores >= 8 && area > 260000) return 10500;
    if (cores >= 6) return 8800;
    return 7200;
  }

  async _init() {
    this._resize();
    this.particleEngine.initialize(this.galaxyEngine, this.width, this.height);
    this._bindEvents();
    this._exposeLifecycleHooks();

    // Load fixed portrait asset directly (for GitHub Pages and Android bundle)
    const candidateUrls = [
      './assets/girl-photo.jpg',
      './assets/girl-photo.JPG',
      './assets/girl-photo.jpeg',
      './assets/girl-photo.png',
      './girl-photo.jpg',
    ];
    for (const url of candidateUrls) {
      try {
        await this.portraitEngine.loadFromUrl(url);
        this._applyLoadedPortrait();
        break;
      } catch (_) {
        // Try next candidate path
      }
    }

    this.lastTime = performance.now();
    this._loop(this.lastTime);
  }

  _applyLoadedPortrait() {
    const targets = this.portraitEngine.generateTargets(
      Math.floor(this.particleEngine.count * 0.92),
      this.width,
      this.height
    );
    this.particleEngine.applyPortraitTargets(targets);
    this.director.setHasPortrait(targets.length > 0);
  }

  _resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.effectsEngine.resize(this.width, this.height);

    if (this.portraitEngine.hasPortrait) {
      this._applyLoadedPortrait();
    }
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resize());

    document.addEventListener('visibilitychange', () => {
      this._setPaused(document.hidden);
    });

    this.enterBtn.addEventListener('click', () => {
      if (this.isEntered) return;
      this.isEntered = true;
      this.audioEngine.initAndStart();
      this.entryOverlay.classList.remove('overlay-visible');
      this.entryOverlay.classList.add('overlay-hidden');
      this.hudControls.classList.remove('hud-hidden');
      this.hudControls.classList.add('hud-visible');
      this._scheduleHudDim();
    });

    this.musicBtn.addEventListener('click', () => {
      this._wakeHud();
      const next = !this.audioEngine.musicEnabled;
      this.audioEngine.setMusicEnabled(next);
      this.musicBtn.classList.toggle('active', next);
    });

    this.sfxBtn.addEventListener('click', () => {
      this._wakeHud();
      const next = !this.audioEngine.sfxEnabled;
      this.audioEngine.setSfxEnabled(next);
      this.sfxBtn.classList.toggle('active', next);
    });

    this.volumeSlider.addEventListener('input', (ev) => {
      this._wakeHud();
      const v = Number(ev.target.value) / 100;
      this.audioEngine.setMasterVolume(v);
    });

    // Touch ripples & drag attraction on particles
    this.canvas.addEventListener('pointerdown', (ev) => {
      if (!this.isEntered) return;
      this.touchState.active = true;
      this.touchState.x = ev.clientX;
      this.touchState.y = ev.clientY;
      this.touchState.ripples.push({
        x: ev.clientX,
        y: ev.clientY,
        radius: 4,
        progress: 0,
      });
      this.audioEngine.triggerTouchSparkle();
    });

    this.canvas.addEventListener('pointermove', (ev) => {
      if (!this.isEntered || !this.touchState.active) return;
      this.touchState.x = ev.clientX;
      this.touchState.y = ev.clientY;
      if (Math.random() < 0.14) {
        this.audioEngine.triggerTouchSparkle();
      }
    });

    const endTouch = () => {
      this.touchState.active = false;
    };
    this.canvas.addEventListener('pointerup', endTouch);
    this.canvas.addEventListener('pointercancel', endTouch);
  }

  _exposeLifecycleHooks() {
    window.setCosmicPaused = (paused) => {
      this._setPaused(Boolean(paused));
    };
    window.applySafeInsets = (topPx, bottomPx) => {
      document.documentElement.style.setProperty('--safe-top', `${topPx}px`);
      document.documentElement.style.setProperty('--safe-bottom', `${bottomPx}px`);
    };
  }

  _wakeHud() {
    if (!this.isEntered) return;
    this.hudControls.classList.remove('hud-dimmed');
    this.hudControls.classList.add('hud-visible');
    this._scheduleHudDim();
  }

  _scheduleHudDim() {
    clearTimeout(this._hudIdleTimer);
    this._hudIdleTimer = setTimeout(() => {
      if (this.isEntered) {
        this.hudControls.classList.remove('hud-visible');
        this.hudControls.classList.add('hud-dimmed');
      }
    }, 5000);
  }

  _setPaused(paused) {
    this.isPaused = paused;
    this.audioEngine.setPaused(paused);
    if (!paused) {
      this.lastTime = performance.now();
    }
  }

  _updateRipples(dt) {
    const list = this.touchState.ripples;
    for (let i = list.length - 1; i >= 0; i--) {
      const rp = list[i];
      rp.progress += dt * 1.15;
      rp.radius += dt * 210;
      if (rp.progress >= 1) {
        list.splice(i, 1);
      }
    }
  }

  _loop(now) {
    this.rafId = requestAnimationFrame((ts) => this._loop(ts));
    if (this.isPaused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const simDt = this.isEntered ? dt : dt * 0.35;

    this.paletteEngine.update(simDt);
    this._updateRipples(dt);

    const minDim = Math.min(this.width, this.height);
    const state = this.director.update(
      this.isEntered ? dt : 0,
      minDim,
      {
        onPhaseEnter: (phase) => {
          if (phase === PHASES.SHOCKWAVE) {
            this.particleEngine.resetShockwaveFlags();
          }
          if (phase === PHASES.AWAKENING || phase === PHASES.DISPERSION) {
            this.paletteEngine.advanceOnCycle();
          }
          this.audioEngine.onPhaseEnter(phase);
        },
        onCycleWrap: () => {
          this.paletteEngine.advanceOnCycle();
        },
      }
    );

    if (!this.isEntered) {
      state.elapsedTime = now * 0.001;
      state.globalVisibility = 0.22;
      state.coreGlow = 0.22;
      state.galaxyWeight = 0.8;
      state.galaxyScale = 0.35;
    }

    this.audioEngine.updateEnergy(state);

    this.particleEngine.update(
      simDt,
      state,
      this.galaxyEngine,
      this.paletteEngine,
      this.touchState,
      this.width,
      this.height
    );

    const ctx = this.ctx;
    this.effectsEngine.renderBackground(ctx, state, this.paletteEngine, this.touchState);

    ctx.save();
    const cx = this.width * 0.5;
    const cy = this.height * 0.47;
    ctx.translate(cx + state.cameraOffsetX, cy + state.cameraOffsetY);
    ctx.scale(state.cameraZoom, state.cameraZoom);
    ctx.translate(-cx, -cy);

    const bloomCtx = this.effectsEngine.beginBloomFrame();
    this.particleEngine.render(
      ctx,
      bloomCtx,
      this.effectsEngine.bloomScale,
      this.width,
      this.height,
      state
    );
    ctx.restore();

    this.effectsEngine.renderPostProcessing(ctx, state, this.paletteEngine, this.touchState);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new CosmicBloomApp();
});

/**
 * AnimationDirector — Continuous 42-second 9-phase cosmic state machine.
 * Transitions seamlessly between Void, Spiral Galaxy, Gravitational Collapse,
 * Portrait Formation & Bloom, Cosmic Shockwave, Dispersion, and Reformation.
 */
export const PHASES = {
  VOID: 'PHASE_01_THE_VOID',
  AWAKENING: 'PHASE_02_GALACTIC_AWAKENING',
  ROTATION: 'PHASE_03_GALACTIC_ROTATION',
  COLLAPSE: 'PHASE_04_GRAVITATIONAL_COLLAPSE',
  PORTRAIT_FORM: 'PHASE_05_PORTRAIT_FORMATION',
  PORTRAIT_BLOOM: 'PHASE_06_PORTRAIT_BLOOM',
  SHOCKWAVE: 'PHASE_07_COSMIC_SHOCKWAVE',
  DISPERSION: 'PHASE_08_GALACTIC_DISPERSION',
  REFORMATION: 'PHASE_09_REFORMATION',
};

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeInOutCubic(t) {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutQuart(t) {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 4);
}

function easeInQuad(t) {
  const c = clamp01(t);
  return c * c;
}

export class AnimationDirector {
  constructor() {
    this.cycleDuration = 42.0;
    this.cycleTime = 0.0;
    this.elapsedTime = 0.0;
    this.cycleCount = 0;
    this.currentPhase = PHASES.VOID;
    this.hasPortrait = false;

    this.state = {
      elapsedTime: 0,
      cycleTime: 0,
      phase: PHASES.VOID,
      phaseProgress: 0,
      globalVisibility: 0,
      coreGlow: 0,
      galaxyWeight: 1,
      galaxyScale: 1,
      vortexWeight: 0,
      portraitWeight: 0,
      portraitColorMix: 0,
      portraitClarity: 0,
      shockwaveActive: false,
      shockwaveRadius: 0,
      shockwaveStrength: 1,
      shockwaveRingAlpha: 0,
      dispersionSwirl: 0,
      trailIntensity: 0,
      turbulenceAmp: 12,
      cameraZoom: 1,
      cameraOffsetX: 0,
      cameraOffsetY: 0,
    };
  }

  setHasPortrait(hasPortrait) {
    this.hasPortrait = hasPortrait;
  }

  update(dt, viewMinDim, callbacks) {
    this.elapsedTime += dt;
    this.cycleTime += dt;

    if (this.cycleTime >= this.cycleDuration) {
      this.cycleTime -= this.cycleDuration;
      this.cycleCount += 1;
      // Seamless loop: skip initial 0-4s darkness on cycle 2+ by entering at Phase 03/02 boundary
      if (this.cycleCount >= 1) {
        this.cycleTime = 8.0;
      }
      if (callbacks && callbacks.onCycleWrap) {
        callbacks.onCycleWrap(this.cycleCount);
      }
    }

    const t = this.cycleTime;
    const prevPhase = this.currentPhase;
    let phase = PHASES.VOID;
    let phaseProgress = 0;

    // Default continuous parameters
    let globalVisibility = 1.0;
    let coreGlow = 0.55;
    let galaxyWeight = 0.0;
    let galaxyScale = 1.0;
    let vortexWeight = 0.0;
    let portraitWeight = 0.0;
    let portraitColorMix = 0.0;
    let portraitClarity = 0.0;
    let shockwaveActive = false;
    let shockwaveRadius = 0;
    let shockwaveStrength = 1.0;
    let shockwaveRingAlpha = 0;
    let dispersionSwirl = 0;
    let trailIntensity = 0.15;
    let turbulenceAmp = 14;
    let cameraZoom = 1.0;

    if (t < 4.0) {
      // PHASE 01 — THE VOID (0-4s)
      phase = PHASES.VOID;
      phaseProgress = t / 4.0;
      const e = easeInOutCubic(phaseProgress);
      globalVisibility = e * 0.25;
      coreGlow = e * 0.35;
      galaxyWeight = 0.85;
      galaxyScale = 0.22 + e * 0.25;
      trailIntensity = 0.05;
      turbulenceAmp = 18;
      cameraZoom = 0.94;
    } else if (t < 10.0) {
      // PHASE 02 — GALACTIC AWAKENING (4-10s)
      phase = PHASES.AWAKENING;
      phaseProgress = (t - 4.0) / 6.0;
      const e = easeOutQuart(phaseProgress);
      globalVisibility = 0.25 + e * 0.75;
      coreGlow = 0.35 + e * 0.45;
      galaxyWeight = 0.95;
      galaxyScale = 0.47 + e * 0.53;
      trailIntensity = 0.20 + e * 0.25;
      turbulenceAmp = 14;
      cameraZoom = 0.94 + e * 0.02;
    } else if (t < 15.0) {
      // PHASE 03 — GALACTIC ROTATION (10-15s)
      phase = PHASES.ROTATION;
      phaseProgress = (t - 10.0) / 5.0;
      globalVisibility = 1.0;
      coreGlow = 0.78 + 0.12 * Math.sin(this.elapsedTime * 2.2);
      galaxyWeight = 1.0;
      galaxyScale = 1.0;
      trailIntensity = 0.42;
      turbulenceAmp = 10;
      cameraZoom = 0.96;
    } else if (t < 20.0) {
      // PHASE 04 — GRAVITATIONAL COLLAPSE (15-20s)
      phase = PHASES.COLLAPSE;
      phaseProgress = (t - 15.0) / 5.0;
      const e = easeInOutCubic(phaseProgress);
      globalVisibility = 1.0;
      coreGlow = 0.85 + Math.sin(phaseProgress * Math.PI) * 0.45;
      galaxyWeight = Math.max(0, 1.0 - e * 1.15);
      galaxyScale = 1.0 - e * 0.52;
      vortexWeight = Math.sin(phaseProgress * Math.PI) * 0.95;
      portraitWeight = this.hasPortrait ? easeInQuad(Math.max(0, (phaseProgress - 0.35) / 0.65)) * 0.55 : 0;
      portraitColorMix = this.hasPortrait ? e * 0.22 : 0;
      trailIntensity = 0.52 + e * 0.30;
      turbulenceAmp = 8;
      cameraZoom = 0.96 + e * 0.05;
    } else if (t < 25.0) {
      // PHASE 05 — PORTRAIT FORMATION (20-25s)
      phase = PHASES.PORTRAIT_FORM;
      phaseProgress = (t - 20.0) / 5.0;
      const e = easeOutQuart(phaseProgress);
      globalVisibility = 1.0;
      coreGlow = 0.95 - e * 0.65;
      if (this.hasPortrait) {
        portraitWeight = 0.55 + e * 0.45;
        portraitColorMix = 0.22 + e * 0.76;
        portraitClarity = e * 0.92;
      } else {
        galaxyWeight = 0.85;
        galaxyScale = 0.55 + e * 0.35;
      }
      trailIntensity = (1 - e) * 0.42;
      turbulenceAmp = 10 * (1 - e * 0.75);
      cameraZoom = 1.01 + e * 0.03;
    } else if (t < 30.0) {
      // PHASE 06 — PORTRAIT BLOOM (25-30s)
      phase = PHASES.PORTRAIT_BLOOM;
      phaseProgress = (t - 25.0) / 5.0;
      globalVisibility = 1.0;
      coreGlow = 0.28 + 0.08 * Math.sin(this.elapsedTime * 1.8);
      if (this.hasPortrait) {
        portraitWeight = 1.0;
        portraitColorMix = 0.98;
        portraitClarity = 1.0;
      } else {
        galaxyWeight = 1.0;
        galaxyScale = 0.95;
      }
      trailIntensity = 0.02;
      turbulenceAmp = 3.5;
      cameraZoom = 1.04;
    } else if (t < 34.0) {
      // PHASE 07 — COSMIC SHOCKWAVE (30-34s)
      phase = PHASES.SHOCKWAVE;
      phaseProgress = (t - 30.0) / 4.0;
      const e = easeOutQuart(phaseProgress);
      globalVisibility = 1.0;
      coreGlow = 1.25 * (1 - phaseProgress * 0.65);
      portraitWeight = this.hasPortrait ? Math.max(0, 1.0 - phaseProgress * 3.8) : 0;
      portraitColorMix = this.hasPortrait ? Math.max(0, 0.95 - e * 0.95) : 0;
      portraitClarity = Math.max(0, 1 - phaseProgress * 3.5);
      shockwaveActive = true;
      shockwaveRadius = e * viewMinDim * 0.85;
      shockwaveStrength = 1.0;
      shockwaveRingAlpha = Math.sin(Math.min(1, phaseProgress * 1.15) * Math.PI) * 0.92;
      trailIntensity = 0.88 * (1 - phaseProgress * 0.35);
      turbulenceAmp = 18;
      cameraZoom = 1.04 - e * 0.08;
    } else if (t < 39.0) {
      // PHASE 08 — GALACTIC DISPERSION (34-39s)
      phase = PHASES.DISPERSION;
      phaseProgress = (t - 34.0) / 5.0;
      const e = easeInOutCubic(phaseProgress);
      globalVisibility = 1.0;
      coreGlow = 0.45 + e * 0.30;
      dispersionSwirl = (1 - e) * 0.95;
      galaxyWeight = easeInQuad(phaseProgress) * 0.88;
      galaxyScale = 1.22 - e * 0.22;
      trailIntensity = 0.58 - e * 0.22;
      turbulenceAmp = 16 - e * 4;
      cameraZoom = 0.96;
    } else {
      // PHASE 09 — REFORMATION (39-42s)
      phase = PHASES.REFORMATION;
      phaseProgress = (t - 39.0) / 3.0;
      const e = easeInOutCubic(phaseProgress);
      globalVisibility = 1.0;
      coreGlow = 0.75;
      galaxyWeight = 0.88 + e * 0.12;
      galaxyScale = 1.0;
      trailIntensity = 0.36 + e * 0.06;
      turbulenceAmp = 12 - e * 2;
      cameraZoom = 0.96;
    }

    // Subtle organic camera drift
    const driftX = Math.sin(this.elapsedTime * 0.22) * 8;
    const driftY = Math.cos(this.elapsedTime * 0.17) * 6;

    this.currentPhase = phase;
    Object.assign(this.state, {
      elapsedTime: this.elapsedTime,
      cycleTime: this.cycleTime,
      phase,
      phaseProgress,
      globalVisibility,
      coreGlow,
      galaxyWeight,
      galaxyScale,
      vortexWeight,
      portraitWeight,
      portraitColorMix,
      portraitClarity,
      shockwaveActive,
      shockwaveRadius,
      shockwaveStrength,
      shockwaveRingAlpha,
      dispersionSwirl,
      trailIntensity,
      turbulenceAmp,
      cameraZoom,
      cameraOffsetX: driftX,
      cameraOffsetY: driftY,
    });

    if (prevPhase !== phase && callbacks && callbacks.onPhaseEnter) {
      callbacks.onPhaseEnter(phase, this.cycleCount);
    }

    return this.state;
  }
}

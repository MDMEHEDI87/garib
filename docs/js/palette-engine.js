/**
 * PaletteEngine — Six curated cosmic color palettes with traveling wave propagation.
 * Uses zero-allocation out-parameter writes for 60 FPS mobile particle loops.
 */
export const COSMIC_PALETTES = [
  {
    name: 'Emerald Turquoise',
    core: [236, 255, 249],
    inner: [32, 245, 208],
    mid: [14, 178, 158],
    outer: [12, 82, 108],
    accent: [145, 255, 238],
    nebulaA: 'rgba(12, 130, 118, 0.22)',
    nebulaB: 'rgba(18, 62, 110, 0.20)',
  },
  {
    name: 'Violet Purple',
    core: [248, 238, 255],
    inner: [182, 118, 255],
    mid: [124, 62, 224],
    outer: [56, 22, 128],
    accent: [235, 170, 255],
    nebulaA: 'rgba(116, 48, 210, 0.22)',
    nebulaB: 'rgba(42, 24, 108, 0.22)',
  },
  {
    name: 'Pink Rose Gold',
    core: [255, 244, 248],
    inner: [255, 126, 180],
    mid: [246, 170, 134],
    outer: [142, 46, 96],
    accent: [255, 222, 174],
    nebulaA: 'rgba(210, 68, 135, 0.20)',
    nebulaB: 'rgba(148, 82, 68, 0.18)',
  },
  {
    name: 'Cyan Ice Blue',
    core: [240, 252, 255],
    inner: [88, 218, 255],
    mid: [48, 146, 236],
    outer: [22, 58, 132],
    accent: [184, 244, 255],
    nebulaA: 'rgba(42, 155, 235, 0.22)',
    nebulaB: 'rgba(22, 52, 128, 0.22)',
  },
  {
    name: 'Golden Amber',
    core: [255, 250, 234],
    inner: [255, 212, 98],
    mid: [238, 144, 58],
    outer: [132, 56, 30],
    accent: [255, 238, 168],
    nebulaA: 'rgba(215, 138, 45, 0.20)',
    nebulaB: 'rgba(112, 44, 34, 0.18)',
  },
  {
    name: 'Deep Cosmic Nebula',
    core: [255, 255, 255],
    inner: [114, 239, 221],
    mid: [108, 99, 255],
    outer: [242, 48, 138],
    accent: [192, 246, 255],
    nebulaA: 'rgba(96, 84, 235, 0.22)',
    nebulaB: 'rgba(205, 42, 126, 0.18)',
  },
];

function smoothstep(t) {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function sampleSinglePalette(palette, radialNorm, accentWeight, out) {
  const r = radialNorm < 0 ? 0 : radialNorm > 1 ? 1 : radialNorm;
  let c0, c1, f;
  if (r < 0.18) {
    c0 = palette.core;
    c1 = palette.inner;
    f = r / 0.18;
  } else if (r < 0.56) {
    c0 = palette.inner;
    c1 = palette.mid;
    f = (r - 0.18) / 0.38;
  } else {
    c0 = palette.mid;
    c1 = palette.outer;
    f = (r - 0.56) / 0.44;
  }

  let rr = c0[0] + (c1[0] - c0[0]) * f;
  let gg = c0[1] + (c1[1] - c0[1]) * f;
  let bb = c0[2] + (c1[2] - c0[2]) * f;

  if (accentWeight > 0.001) {
    const acc = palette.accent;
    rr += (acc[0] - rr) * accentWeight;
    gg += (acc[1] - gg) * accentWeight;
    bb += (acc[2] - bb) * accentWeight;
  }

  out[0] = rr;
  out[1] = gg;
  out[2] = bb;
}

export class PaletteEngine {
  constructor() {
    this.palettes = COSMIC_PALETTES;
    this.currentIndex = 0;
    this.nextIndex = 1;
    this.waveProgress = 0;
    this.waveSpeed = 0.095;
    this.holdTimer = 0;
    this.holdDuration = 5.5;
    this.transitioning = false;
    this._tmpA = [0, 0, 0];
    this._tmpB = [0, 0, 0];
  }

  update(dt) {
    if (!this.transitioning) {
      this.holdTimer += dt;
      if (this.holdTimer >= this.holdDuration) {
        this.holdTimer = 0;
        this.transitioning = true;
        this.waveProgress = 0;
        this.nextIndex = (this.currentIndex + 1) % this.palettes.length;
      }
    } else {
      this.waveProgress += dt * this.waveSpeed * 3.4;
      if (this.waveProgress >= 1.45) {
        this.currentIndex = this.nextIndex;
        this.nextIndex = (this.currentIndex + 1) % this.palettes.length;
        this.waveProgress = 0;
        this.transitioning = false;
      }
    }
  }

  advanceOnCycle() {
    if (!this.transitioning) {
      this.holdTimer = this.holdDuration;
    }
  }

  getActiveNebulaColors() {
    return this.palettes[this.currentIndex];
  }

  /**
   * Computes traveling wave color for a single particle without allocating memory.
   */
  sampleParticleColor(radialNorm, angle, accentHint, outRgb) {
    const palA = this.palettes[this.currentIndex];
    const accentW = accentHint > 0.72 ? (accentHint - 0.72) * 1.8 : 0;

    if (!this.transitioning) {
      sampleSinglePalette(palA, radialNorm, accentW, outRgb);
      return;
    }

    const palB = this.palettes[this.nextIndex];
    // Spatial delay wave sweeps outward from core with gentle angular spiral ripple
    const delay = radialNorm * 0.55 + (Math.sin(angle * 2.0) * 0.08 + 0.08);
    const localT = smoothstep((this.waveProgress - delay) / 0.45);

    sampleSinglePalette(palA, radialNorm, accentW, this._tmpA);
    sampleSinglePalette(palB, radialNorm, accentW, this._tmpB);

    outRgb[0] = this._tmpA[0] + (this._tmpB[0] - this._tmpA[0]) * localT;
    outRgb[1] = this._tmpA[1] + (this._tmpB[1] - this._tmpA[1]) * localT;
    outRgb[2] = this._tmpA[2] + (this._tmpB[2] - this._tmpA[2]) * localT;
  }
}

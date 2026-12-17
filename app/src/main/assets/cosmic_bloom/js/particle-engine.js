/**
 * ParticleEngine — Unified Typed-Array Particle Simulation & High-Speed Renderer.
 * Renders up to 10,500 fine pinpoint stardust particles smoothly at 60 FPS on mobile.
 */
export class ParticleEngine {
  constructor(count) {
    this.count = count;
    this.arrays = {
      x: new Float32Array(count),
      y: new Float32Array(count),
      prevX: new Float32Array(count),
      prevY: new Float32Array(count),
      vx: new Float32Array(count),
      vy: new Float32Array(count),
      size: new Float32Array(count),
      baseSize: new Float32Array(count),
      alpha: new Float32Array(count),
      r: new Float32Array(count),
      g: new Float32Array(count),
      b: new Float32Array(count),

      px: new Float32Array(count),
      py: new Float32Array(count),
      pSize: new Float32Array(count),
      pAlpha: new Float32Array(count),
      pR: new Float32Array(count),
      pG: new Float32Array(count),
      pB: new Float32Array(count),
      pDetail: new Float32Array(count),
      hasPortraitTarget: new Uint8Array(count),

      gArm: new Uint8Array(count),
      gRadius: new Float32Array(count),
      gAngle: new Float32Array(count),
      gAngularVel: new Float32Array(count),
      gLayer: new Uint8Array(count),
      gZ: new Float32Array(count),

      noiseSeed: new Float32Array(count),
      waveOffset: new Float32Array(count),
      shockTriggered: new Uint8Array(count),
      burstDirX: new Float32Array(count),
      burstDirY: new Float32Array(count),
    };

    this._galaxyTarget = [0, 0, 1];
    this._paletteRgb = [255, 255, 255];
  }

  initialize(galaxyEngine, width, height) {
    galaxyEngine.populateGalaxyAttributes(this.count, this.arrays);
    const cx = width * 0.5;
    const cy = height * 0.48;
    const maxR = Math.min(width, height) * 0.48;

    const { x, y, prevX, prevY, vx, vy, r, g, b, alpha, size, baseSize } = this.arrays;
    for (let i = 0; i < this.count; i++) {
      galaxyEngine.computeGalaxyTarget(i, this.arrays, 0, cx, cy, maxR, 1.0, this._galaxyTarget);
      x[i] = this._galaxyTarget[0] + (Math.random() - 0.5) * 40;
      y[i] = this._galaxyTarget[1] + (Math.random() - 0.5) * 40;
      prevX[i] = x[i];
      prevY[i] = y[i];
      vx[i] = 0;
      vy[i] = 0;
      size[i] = baseSize[i];
      alpha[i] = 0;
      r[i] = 180;
      g[i] = 240;
      b[i] = 255;
    }
  }

  applyPortraitTargets(targets) {
    const {
      px, py, pSize, pAlpha, pR, pG, pB, pDetail, hasPortraitTarget,
    } = this.arrays;

    if (!targets || targets.length === 0) {
      hasPortraitTarget.fill(0);
      return;
    }

    const totalTargets = targets.length;
    for (let i = 0; i < this.count; i++) {
      // Reserve ~7% of particles as subtle orbiting cosmic halo around the portrait
      if (i % 15 === 0) {
        hasPortraitTarget[i] = 0;
        pDetail[i] = 0;
        continue;
      }
      const t = targets[i % totalTargets];
      px[i] = t.x;
      py[i] = t.y;
      pSize[i] = t.size;
      pAlpha[i] = t.alpha;
      pR[i] = t.r;
      pG[i] = t.g;
      pB[i] = t.b;
      pDetail[i] = t.detail;
      hasPortraitTarget[i] = 1;
    }
  }

  resetShockwaveFlags() {
    this.arrays.shockTriggered.fill(0);
  }

  update(dt, state, galaxyEngine, paletteEngine, touchState, width, height) {
    const cx = width * 0.5;
    const cy = height * 0.47;
    const maxR = Math.min(width, height) * 0.48;
    const clampedDt = dt > 0.05 ? 0.05 : dt;

    const {
      x, y, prevX, prevY, vx, vy, size, baseSize, alpha, r, g, b,
      px, py, pSize, pAlpha, pR, pG, pB, pDetail, hasPortraitTarget,
      gRadius, gAngle, gLayer, noiseSeed, waveOffset, shockTriggered,
      burstDirX, burstDirY,
    } = this.arrays;

    const {
      elapsedTime,
      globalVisibility,
      galaxyWeight,
      galaxyScale,
      vortexWeight,
      portraitWeight,
      portraitColorMix,
      portraitClarity,
      shockwaveActive,
      shockwaveRadius,
      shockwaveStrength,
      dispersionSwirl,
      turbulenceAmp,
    } = state;

    const touchActive = touchState.active;
    const touchX = touchState.x;
    const touchY = touchState.y;
    const touchRadius = Math.min(width, height) * 0.24;
    const touchRadiusSq = touchRadius * touchRadius;

    for (let i = 0; i < this.count; i++) {
      prevX[i] = x[i];
      prevY[i] = y[i];

      const curX = x[i];
      const curY = y[i];
      const dxC = curX - cx;
      const dyC = curY - cy;
      const distC = Math.sqrt(dxC * dxC + dyC * dyC) + 0.001;

      let ax = 0;
      let ay = 0;

      const isHalo = hasPortraitTarget[i] === 0;
      const localGalaxyW = isHalo ? Math.max(galaxyWeight, 0.35) : galaxyWeight;
      if (localGalaxyW > 0.001) {
        galaxyEngine.computeGalaxyTarget(
          i,
          this.arrays,
          elapsedTime,
          cx,
          cy,
          maxR,
          galaxyScale,
          this._galaxyTarget
        );
        const gx = this._galaxyTarget[0];
        const gy = this._galaxyTarget[1];
        const springK = isHalo ? 3.2 : (6.8 + (1 - gRadius[i]) * 3.2) * localGalaxyW;
        ax += (gx - curX) * springK;
        ay += (gy - curY) * springK;
      }

      if (vortexWeight > 0.001 && !isHalo) {
        const invD = 1 / distC;
        const nx = dxC * invD;
        const ny = dyC * invD;
        const swirl = (115 + distC * 0.45) * vortexWeight;
        const inward = (175 + distC * 0.58) * vortexWeight;
        ax += -ny * swirl - nx * inward;
        ay += nx * swirl - ny * inward;
      }

      if (portraitWeight > 0.001 && !isHalo) {
        const tx = px[i];
        const ty = py[i];
        const detailBoost = 1.0 + pDetail[i] * 0.7;
        const kPortrait = (15.5 + portraitClarity * 18.0) * portraitWeight * detailBoost;
        ax += (tx - curX) * kPortrait;
        ay += (ty - curY) * kPortrait;
      }

      if (shockwaveActive && shockTriggered[i] === 0 && distC <= shockwaveRadius) {
        shockTriggered[i] = 1;
        const invD = 1 / distC;
        const nx = dxC * invD;
        const ny = dyC * invD;
        const speed = (145 + Math.random() * 230) * shockwaveStrength * (0.7 + gRadius[i] * 0.5);
        const tangent = (Math.random() - 0.15) * 90;
        burstDirX[i] = nx * speed - ny * tangent;
        burstDirY[i] = ny * speed + nx * tangent;
        vx[i] = burstDirX[i];
        vy[i] = burstDirY[i];
      }

      if (dispersionSwirl > 0.001) {
        const invD = 1 / distC;
        const nx = dxC * invD;
        const ny = dyC * invD;
        ax += (-ny * 145 - nx * 45) * dispersionSwirl;
        ay += (nx * 145 - ny * 45) * dispersionSwirl;
      }

      const nScale = isHalo ? 1.25 : (1.0 - portraitClarity * 0.92);
      if (turbulenceAmp > 0.001 && nScale > 0.02) {
        const seed = noiseSeed[i];
        const t = elapsedTime * 0.9 + seed;
        ax += Math.sin(curY * 0.015 + t) * turbulenceAmp * nScale;
        ay += Math.cos(curX * 0.015 - t * 0.85) * turbulenceAmp * nScale;
      }

      if (touchActive) {
        const tdx = touchX - curX;
        const tdy = touchY - curY;
        const dSq = tdx * tdx + tdy * tdy;
        if (dSq < touchRadiusSq && dSq > 4) {
          const d = Math.sqrt(dSq);
          const falloff = 1 - d / touchRadius;
          const invD = 1 / d;
          const pull = 340 * falloff * falloff;
          const swirl = 260 * falloff;
          ax += tdx * invD * pull - tdy * invD * swirl;
          ay += tdy * invD * pull + tdx * invD * swirl;
        }
      }

      if (touchState.ripples.length > 0) {
        for (let ri = 0; ri < touchState.ripples.length; ri++) {
          const rp = touchState.ripples[ri];
          const rdx = curX - rp.x;
          const rdy = curY - rp.y;
          const rd = Math.sqrt(rdx * rdx + rdy * rdy) + 0.001;
          const band = Math.abs(rd - rp.radius);
          if (band < 36) {
            const push = (1 - band / 36) * (1 - rp.progress) * 250;
            ax += (rdx / rd) * push;
            ay += (rdy / rd) * push;
          }
        }
      }

      const damping = portraitWeight > 0.4
        ? (isHalo ? 0.92 : 0.78 - portraitClarity * 0.08)
        : (shockwaveActive ? 0.965 : 0.90);

      vx[i] = (vx[i] + ax * clampedDt) * Math.pow(damping, clampedDt * 60);
      vy[i] = (vy[i] + ay * clampedDt) * Math.pow(damping, clampedDt * 60);

      x[i] = curX + vx[i] * clampedDt;
      y[i] = curY + vy[i] * clampedDt;

      const twinkle = 0.88 + 0.12 * Math.sin(elapsedTime * 2.6 + noiseSeed[i]);

      if (!isHalo && portraitColorMix > 0.001) {
        const gSz = baseSize[i] * (gLayer[i] === 0 ? 1.1 : 1.0);
        size[i] = gSz + (pSize[i] - gSz) * portraitColorMix;
        const gAlp = (gLayer[i] === 2 ? 0.44 : 0.80) * globalVisibility * twinkle;
        const pAlp = pAlpha[i] * globalVisibility * (0.94 + 0.06 * twinkle);
        alpha[i] = gAlp + (pAlp - gAlp) * portraitColorMix;
      } else {
        size[i] = baseSize[i];
        const haloFade = isHalo && portraitColorMix > 0.3 ? 0.38 : 1.0;
        alpha[i] = (gLayer[i] === 2 ? 0.46 : 0.82) * globalVisibility * twinkle * haloFade;
      }

      const radialNorm = gLayer[i] === 0 ? gRadius[i] * 0.5 : gRadius[i];
      paletteEngine.sampleParticleColor(radialNorm, gAngle[i], waveOffset[i], this._paletteRgb);

      if (!isHalo && portraitColorMix > 0.001) {
        const mix = portraitColorMix;
        r[i] = this._paletteRgb[0] + (pR[i] - this._paletteRgb[0]) * mix;
        g[i] = this._paletteRgb[1] + (pG[i] - this._paletteRgb[1]) * mix;
        b[i] = this._paletteRgb[2] + (pB[i] - this._paletteRgb[2]) * mix;
      } else {
        r[i] = this._paletteRgb[0];
        g[i] = this._paletteRgb[1];
        b[i] = this._paletteRgb[2];
      }
    }
  }

  render(ctx, bloomCtx, bloomScale, width, height, state) {
    const {
      x, y, prevX, prevY, size, alpha, r, g, b, pDetail, hasPortraitTarget, gLayer,
    } = this.arrays;

    const trailIntensity = state.trailIntensity;
    const portraitClarity = state.portraitClarity;

    ctx.save();
    ctx.globalCompositeOperation = portraitClarity > 0.50 ? 'source-over' : 'lighter';

    for (let i = 0; i < this.count; i++) {
      const a = alpha[i];
      if (a < 0.025) continue;

      const px = x[i];
      const py = y[i];
      if (px < -12 || px > width + 12 || py < -12 || py > height + 12) continue;

      const rr = r[i] | 0;
      const gg = g[i] | 0;
      const bb = b[i] | 0;
      const sz = size[i];

      if (trailIntensity > 0.06 && (i & 1) === 0) {
        const dx = px - prevX[i];
        const dy = py - prevY[i];
        const speedSq = dx * dx + dy * dy;
        if (speedSq > 2.2) {
          ctx.strokeStyle = `rgba(${rr},${gg},${bb},${(a * 0.36 * trailIntensity).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.5, sz * 0.72);
          ctx.beginPath();
          ctx.moveTo(px - dx * (1.5 + trailIntensity * 1.8), py - dy * (1.5 + trailIntensity * 1.8));
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      }

      ctx.fillStyle = `rgba(${rr},${gg},${bb},${a.toFixed(3)})`;
      if (sz <= 1.05) {
        // Ultra-fast pinpoint stardust rendering
        const d = sz * 2;
        ctx.fillRect(px - sz, py - sz, d, d);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    if (bloomCtx) {
      const bloomKeep = 1.0 - portraitClarity * 0.72;
      bloomCtx.save();
      bloomCtx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.count; i += 3) {
        if (hasPortraitTarget[i] === 1 && pDetail[i] > 0.55 && portraitClarity > 0.35) continue;
        const a = alpha[i] * bloomKeep * (gLayer[i] === 0 ? 0.45 : 0.24);
        if (a < 0.02) continue;

        const bx = x[i] * bloomScale;
        const by = y[i] * bloomScale;
        const bSize = Math.max(0.7, size[i] * bloomScale * 1.65);
        bloomCtx.fillStyle = `rgba(${r[i] | 0},${g[i] | 0},${b[i] | 0},${a.toFixed(3)})`;
        bloomCtx.fillRect(bx - bSize, by - bSize, bSize * 2, bSize * 2);
      }
      bloomCtx.restore();
    }
  }
}

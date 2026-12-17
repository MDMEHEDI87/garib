/**
 * EffectsEngine — Background Nebula, Parallax Starfield, Bokeh Dustfield,
 * Half-Res Bloom Compositor, Shockwave Rings, Touch Ripples, and Vignette.
 */
export class EffectsEngine {
  constructor() {
    this.stars = [];
    this.dust = [];
    this.bloomCanvas = document.createElement('canvas');
    this.bloomCtx = this.bloomCanvas.getContext('2d');
    this.bloomScale = 0.34;
    this.width = 0;
    this.height = 0;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.bloomCanvas.width = Math.max(64, Math.floor(width * this.bloomScale));
    this.bloomCanvas.height = Math.max(64, Math.floor(height * this.bloomScale));
    this._initBackgroundFields(width, height);
  }

  _initBackgroundFields(width, height) {
    this.stars = [];
    const starCount = 220;
    for (let i = 0; i < starCount; i++) {
      const depth = 0.25 + Math.random() * 0.75;
      const tintPick = Math.random();
      let color = '235, 244, 255';
      if (tintPick > 0.82) color = '175, 225, 255';
      else if (tintPick > 0.68) color = '255, 224, 195';
      else if (tintPick > 0.56) color = '215, 195, 255';

      this.stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: (0.45 + Math.random() * 1.15) * (0.6 + depth * 0.5),
        alpha: 0.18 + Math.random() * 0.68,
        depth,
        twinkleSpeed: 0.8 + Math.random() * 2.4,
        twinklePhase: Math.random() * Math.PI * 2,
        color,
      });
    }

    this.dust = [];
    const dustCount = 42;
    for (let i = 0; i < dustCount; i++) {
      this.dust.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 6 + Math.random() * 18,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8 - 2,
        alpha: 0.025 + Math.random() * 0.055,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  beginBloomFrame() {
    if (!this.bloomCtx) return null;
    this.bloomCtx.clearRect(0, 0, this.bloomCanvas.width, this.bloomCanvas.height);
    return this.bloomCtx;
  }

  renderBackground(ctx, state, paletteEngine, touchState) {
    const w = this.width;
    const h = this.height;
    const t = state.elapsedTime;
    const vis = Math.max(0.18, state.globalVisibility);
    const pal = paletteEngine.getActiveNebulaColors();

    // 1. Deep Cosmos Void
    ctx.fillStyle = '#03050A';
    ctx.fillRect(0, 0, w, h);

    // 2. Soft Procedural Nebula Clouds
    const cx = w * 0.5 + state.cameraOffsetX * 0.35;
    const cy = h * 0.47 + state.cameraOffsetY * 0.35;
    const nebR = Math.max(w, h) * 0.68;

    ctx.save();
    ctx.globalAlpha = 0.62 * vis;
    const gA = ctx.createRadialGradient(
      cx - w * 0.14 + Math.sin(t * 0.12) * 18,
      cy - h * 0.10 + Math.cos(t * 0.10) * 14,
      0,
      cx,
      cy,
      nebR
    );
    gA.addColorStop(0, pal.nebulaA);
    gA.addColorStop(0.5, pal.nebulaB);
    gA.addColorStop(1, 'rgba(3, 5, 10, 0)');
    ctx.fillStyle = gA;
    ctx.fillRect(0, 0, w, h);

    // Galactic core / portrait atmospheric halo glow
    if (state.coreGlow > 0.02) {
      const coreR = Math.min(w, h) * (0.28 + state.coreGlow * 0.16);
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      const c = pal.core;
      const inn = pal.inner;
      coreGrad.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${(state.coreGlow * 0.32).toFixed(3)})`);
      coreGrad.addColorStop(0.35, `rgba(${inn[0]},${inn[1]},${inn[2]},${(state.coreGlow * 0.14).toFixed(3)})`);
      coreGrad.addColorStop(1, 'rgba(3, 5, 10, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();

    // 3. Distant Twinkling Starfield with Subtle Parallax
    const pxShift = (touchState.active ? (touchState.x - w * 0.5) * 0.025 : 0) + state.cameraOffsetX * 0.4;
    const pyShift = (touchState.active ? (touchState.y - h * 0.5) * 0.025 : 0) + state.cameraOffsetY * 0.4;

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const sx = ((s.x + pxShift * s.depth) % w + w) % w;
      const sy = ((s.y + pyShift * s.depth) % h + h) % h;
      const tw = 0.55 + 0.45 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
      const a = s.alpha * tw * Math.min(1, state.globalVisibility * 1.4 + 0.15);
      if (a < 0.02) continue;
      ctx.fillStyle = `rgba(${s.color},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Floating Cosmic Bokeh Dustfield
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      const dx = ((d.x + t * d.vx) % w + w) % w;
      const dy = ((d.y + t * d.vy) % h + h) % h;
      const a = d.alpha * (0.65 + 0.35 * Math.sin(t * 0.7 + d.phase)) * vis;
      const dg = ctx.createRadialGradient(dx, dy, 0, dx, dy, d.radius);
      dg.addColorStop(0, `rgba(170, 215, 255, ${a.toFixed(3)})`);
      dg.addColorStop(1, 'rgba(170, 215, 255, 0)');
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(dx, dy, d.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderPostProcessing(ctx, state, paletteEngine, touchState) {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.47;
    const pal = paletteEngine.getActiveNebulaColors();

    // 1. Half-resolution additive bloom composite
    if (this.bloomCtx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = state.portraitClarity > 0.55 ? 0.36 : 0.78;
      if ('filter' in ctx) {
        ctx.filter = 'blur(5px)';
      }
      ctx.drawImage(this.bloomCanvas, 0, 0, w, h);
      if ('filter' in ctx) {
        ctx.filter = 'none';
      }
      ctx.restore();
    }

    // 2. Expanding Circular Shockwave Ring (Phase 07)
    if (state.shockwaveRingAlpha > 0.01 && state.shockwaveRadius > 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const ringR = state.shockwaveRadius;
      const acc = pal.accent;

      ctx.strokeStyle = `rgba(255, 255, 255, ${(state.shockwaveRingAlpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = `rgba(${acc[0]},${acc[1]},${acc[2]},${(state.shockwaveRingAlpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, ringR - 4), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Touch Ripple Rings
    if (touchState.ripples.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < touchState.ripples.length; i++) {
        const rp = touchState.ripples[i];
        const a = (1 - rp.progress) * 0.55;
        ctx.strokeStyle = `rgba(185, 240, 255, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Subtle Atmospheric Vignette
    const vig = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(w, h) * 0.34,
      cx,
      cy,
      Math.max(w, h) * 0.78
    );
    vig.addColorStop(0, 'rgba(3, 5, 10, 0)');
    vig.addColorStop(1, 'rgba(2, 3, 7, 0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

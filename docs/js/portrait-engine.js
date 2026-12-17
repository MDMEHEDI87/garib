/**
 * PortraitEngine — High-resolution adaptive image-to-particle sampler.
 * Preserves aspect ratio, isolates foreground portraits from flat studio/wall backgrounds,
 * lifts dark fabric folds for deep-space legibility, and prioritizes eyes/skin/edges.
 */
export class PortraitEngine {
  constructor() {
    this.image = null;
    this.aspectRatio = 0.75;
    this.targets = [];
    this.hasPortrait = false;
  }

  loadFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth === 0 || img.naturalHeight === 0) {
          reject(new Error('Invalid portrait image dimensions'));
          return;
        }
        this.image = img;
        this.aspectRatio = img.naturalWidth / img.naturalHeight;
        this.hasPortrait = true;
        resolve(img);
      };
      img.onerror = () => reject(new Error('Portrait image not found'));
      img.src = url;
    });
  }

  /**
   * Samples the loaded photograph into aspect-preserved viewport particle targets.
   */
  generateTargets(targetCount, viewWidth, viewHeight) {
    if (!this.image || viewWidth <= 0 || viewHeight <= 0) {
      this.targets = [];
      return this.targets;
    }

    // Offscreen analysis resolution (~240px on long side for fast, sharp Sobel & sampling)
    const maxSampleDim = 250;
    let sw, sh;
    if (this.aspectRatio >= 1) {
      sw = maxSampleDim;
      sh = Math.max(64, Math.round(maxSampleDim / this.aspectRatio));
    } else {
      sh = maxSampleDim;
      sw = Math.max(64, Math.round(maxSampleDim * this.aspectRatio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(this.image, 0, 0, sw, sh);

    const imgData = ctx.getImageData(0, 0, sw, sh).data;
    const totalPx = sw * sh;
    const luma = new Float32Array(totalPx);
    const skin = new Float32Array(totalPx);

    for (let i = 0; i < totalPx; i++) {
      const p = i * 4;
      const r = imgData[p];
      const g = imgData[p + 1];
      const b = imgData[p + 2];
      luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;

      // Skin chromaticity heuristic (warm natural tones)
      const isWarm = r > 68 && r > g && g >= b * 0.92 && (r - b) > 14 && (r - g) < 90;
      skin[i] = isWarm ? Math.min(1, (r - b) / 55) : 0;
    }

    // Border background color profiling (top, left, right strips)
    let bgR = 0, bgG = 0, bgB = 0, bgN = 0;
    const borderSamples = [];
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const isBorder = y < sh * 0.08 || x < sw * 0.06 || x > sw * 0.94;
        if (!isBorder) continue;
        const p = (y * sw + x) * 4;
        bgR += imgData[p];
        bgG += imgData[p + 1];
        bgB += imgData[p + 2];
        borderSamples.push(imgData[p], imgData[p + 1], imgData[p + 2]);
        bgN++;
      }
    }
    bgR /= Math.max(1, bgN);
    bgG /= Math.max(1, bgN);
    bgB /= Math.max(1, bgN);

    let bgVar = 0;
    for (let k = 0; k < borderSamples.length; k += 3) {
      const dr = borderSamples[k] - bgR;
      const dg = borderSamples[k + 1] - bgG;
      const db = borderSamples[k + 2] - bgB;
      bgVar += Math.sqrt(dr * dr + dg * dg + db * db);
    }
    const bgSpread = bgVar / Math.max(1, bgN);
    // High confidence when background is relatively uniform (e.g. studio wall)
    const uniformBgStrength = bgSpread < 45 ? Math.min(1, (48 - bgSpread) / 28) : 0.18;

    // Compute Sobel edge magnitude & importance weight map
    const weights = new Float32Array(totalPx);
    const edges = new Float32Array(totalPx);
    const subjectScore = new Float32Array(totalPx);
    let weightSum = 0;

    for (let y = 1; y < sh - 1; y++) {
      const ny = y / sh;
      for (let x = 1; x < sw - 1; x++) {
        const nx = x / sw;
        const idx = y * sw + x;

        const tl = luma[idx - sw - 1];
        const tc = luma[idx - sw];
        const tr = luma[idx - sw + 1];
        const ml = luma[idx - 1];
        const mr = luma[idx + 1];
        const bl = luma[idx + sw - 1];
        const bc = luma[idx + sw];
        const br = luma[idx + sw + 1];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        const edgeMag = Math.min(1, Math.sqrt(gx * gx + gy * gy) / 360);
        edges[idx] = edgeMag;

        const p = idx * 4;
        const r = imgData[p];
        const g = imgData[p + 1];
        const b = imgData[p + 2];

        // Distance from detected border background color
        const dr = r - bgR;
        const dg = g - bgG;
        const db = b - bgB;
        const bgDist = Math.sqrt(dr * dr + dg * dg + db * db);

        // Centered elliptical portrait framing bias
        const ex = (nx - 0.5) / 0.44;
        const ey = (ny - 0.48) / 0.46;
        const ellipDist = Math.sqrt(ex * ex + ey * ey);
        const centerFocus = Math.max(0, 1 - Math.max(0, ellipDist - 0.45) * 1.15);

        // Subject likelihood: distinct from border background OR high edge/skin OR center focus
        const bgMatch = bgDist < 34 ? (1 - bgDist / 34) : 0;
        const fgMask = Math.max(
          0.03,
          1 - bgMatch * uniformBgStrength * (1 - Math.min(1, edgeMag * 2.5 + skin[idx]))
        );

        // Suppress very outer corners gently for organic cosmic silhouette
        const edgeFade = Math.max(0.05, Math.min(1, 1.25 - ellipDist * 0.42));
        const subj = fgMask * edgeFade;
        subjectScore[idx] = subj;

        // Detail boost: facial region (upper-mid center), skin, eyes/contrast edges, specular highlights
        const faceZoneX = (nx - 0.54) / 0.30;
        const faceZoneY = (ny - 0.40) / 0.28;
        const faceZone = Math.exp(-(faceZoneX * faceZoneX + faceZoneY * faceZoneY) * 1.1);
        const brightHighlight = luma[idx] > 185 ? 0.55 : 0;

        // Combine importance: keep dark subject interior + boost edges & facial features
        const w =
          subj *
          (0.28 +
            edgeMag * 2.15 +
            skin[idx] * 1.45 +
            faceZone * (0.45 + edgeMag * 1.65) +
            brightHighlight * (0.35 + centerFocus * 0.65));

        weights[idx] = w;
        weightSum += w;
      }
    }

    // Build CDF for fast weighted importance sampling + stratified grid guarantee
    const targets = [];
    const maxW = viewWidth * 0.82;
    const maxH = viewHeight * 0.72;
    let drawW, drawH;
    if (maxW / maxH > this.aspectRatio) {
      drawH = maxH;
      drawW = drawH * this.aspectRatio;
    } else {
      drawW = maxW;
      drawH = drawW / this.aspectRatio;
    }
    const offsetX = (viewWidth - drawW) * 0.5;
    const offsetY = (viewHeight - drawH) * 0.46;

    // Pass 1: Stratified coverage across subject silhouette (prevents holes)
    const gridCount = Math.floor(targetCount * 0.42);
    const step = Math.max(1.2, Math.sqrt((sw * sh) / gridCount));
    for (let gy = 1; gy < sh - 1; gy += step) {
      for (let gx = 1; gx < sw - 1; gx += step) {
        if (targets.length >= gridCount) break;
        const ix = Math.min(sw - 2, Math.max(1, (gx + (Math.random() - 0.5) * step * 0.7) | 0));
        const iy = Math.min(sh - 2, Math.max(1, (gy + (Math.random() - 0.5) * step * 0.7) | 0));
        const idx = iy * sw + ix;
        if (subjectScore[idx] < 0.28) continue;

        targets.push(this._makeTarget(
          ix, iy, sw, sh, idx, imgData, luma, edges, skin, subjectScore,
          offsetX, offsetY, drawW, drawH
        ));
      }
    }

    // Pass 2: Importance CDF sampling for eyes, facial features, rhinestones, and sharp edges
    const cdf = new Float32Array(totalPx);
    let acc = 0;
    const safeSum = weightSum > 0 ? weightSum : 1;
    for (let i = 0; i < totalPx; i++) {
      acc += weights[i] / safeSum;
      cdf[i] = acc;
    }

    const remaining = targetCount - targets.length;
    for (let k = 0; k < remaining; k++) {
      const rVal = Math.random();
      let lo = 0;
      let hi = totalPx - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < rVal) lo = mid + 1;
        else hi = mid;
      }
      const ix = lo % sw;
      const iy = (lo / sw) | 0;
      if (ix < 1 || ix >= sw - 1 || iy < 1 || iy >= sh - 1) continue;

      targets.push(this._makeTarget(
        ix, iy, sw, sh, lo, imgData, luma, edges, skin, subjectScore,
        offsetX, offsetY, drawW, drawH
      ));
    }

    this.targets = targets;
    return targets;
  }

  _makeTarget(ix, iy, sw, sh, idx, imgData, luma, edges, skin, subjectScore, offsetX, offsetY, drawW, drawH) {
    const p = idx * 4;
    let r = imgData[p];
    let g = imgData[p + 1];
    let b = imgData[p + 2];

    const lum = luma[idx];
    const edge = edges[idx];
    const isSkin = skin[idx];

    // Lift dark fabric contours (e.g. black hijab folds) so silhouette & drapery stay luminous on #03050A
    if (lum < 48 && subjectScore[idx] > 0.35) {
      const lift = (48 - lum) / 48;
      const foldRim = edge * 55;
      r = Math.min(255, r + lift * 22 + foldRim * 0.45);
      g = Math.min(255, g + lift * 28 + foldRim * 0.65);
      b = Math.min(255, b + lift * 48 + foldRim * 0.95);
    }

    const detail = Math.min(1, edge * 1.45 + isSkin * 0.55);
    // Smaller crisp dots on facial details/eyes/rhinestones; medium dots on hair/fabric
    const size = detail > 0.45
      ? 0.92 + Math.random() * 0.42
      : 1.28 + Math.random() * 0.85;

    const alpha = Math.min(0.98, 0.56 + detail * 0.36 + (lum / 255) * 0.22);

    // Sub-pixel jitter prevents visible grid artifacts
    const jx = (ix + (Math.random() - 0.5) * 0.85) / sw;
    const jy = (iy + (Math.random() - 0.5) * 0.85) / sh;

    return {
      x: offsetX + jx * drawW,
      y: offsetY + jy * drawH,
      size,
      alpha,
      r,
      g,
      b,
      detail,
    };
  }
}

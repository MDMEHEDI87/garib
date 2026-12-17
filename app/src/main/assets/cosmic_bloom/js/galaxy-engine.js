/**
 * GalaxyEngine — Procedural multi-arm logarithmic spiral galaxy generator.
 * Models a concentrated luminous nucleus, 4 primary curved spiral arms + 2 spurs,
 * dense inner star clusters, fine pinpoint stardust, and differential Keplerian rotation.
 */
export class GalaxyEngine {
  constructor() {
    this.numArms = 4;
    this.armTwist = 4.05;
    this.tiltY = 0.70;
    this.tiltRoll = -0.18;
    this.cosRoll = Math.cos(this.tiltRoll);
    this.sinRoll = Math.sin(this.tiltRoll);
  }

  /**
   * Generates canonical galactic orbital descriptors into ParticleEngine typed arrays.
   */
  populateGalaxyAttributes(count, arrays) {
    const {
      gArm,
      gRadius,
      gAngle,
      gAngularVel,
      gLayer,
      gZ,
      baseSize,
      noiseSeed,
      waveOffset,
    } = arrays;

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      let layer = 1; // 0: core, 1: spiral arms, 2: outer dust
      let rNorm = 0;
      let angle = 0;
      const armIdx = i % this.numArms;
      let size = 0.75;

      if (u < 0.16) {
        // Concentrated luminous galactic nucleus (fine dense core stardust)
        layer = 0;
        const coreR = Math.pow(Math.random(), 1.7) * 0.15;
        rNorm = 0.006 + coreR;
        angle = Math.random() * Math.PI * 2;
        size = 0.55 + Math.random() * 0.65;
      } else if (u < 0.74) {
        // Structured spiral arms with clustered pinpoint star knots
        layer = 1;
        const isSpur = Math.random() < 0.18;
        rNorm = 0.09 + Math.pow(Math.random(), 0.92) * 0.80;
        const baseArmAngle = isSpur
          ? ((i % 2) * Math.PI) + 0.75
          : (armIdx / this.numArms) * Math.PI * 2;

        const spiralAngle = baseArmAngle + Math.pow(rNorm, 0.78) * this.armTwist;
        const gauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2;
        const armWidth = 0.10 + rNorm * 0.30;
        const clusterSnap = Math.random() < 0.28 ? 0.38 : 1.0;
        angle = spiralAngle + gauss * armWidth * clusterSnap;

        // Occasional bright pinpoint accent star, majority ultra-fine stardust
        const isBrightStar = Math.random() < 0.07;
        size = isBrightStar
          ? 1.05 + Math.random() * 0.40
          : (0.45 + Math.random() * 0.58) * (1.06 - rNorm * 0.30);
      } else {
        // Fine outer cosmic dust & halo particles
        layer = 2;
        rNorm = 0.22 + Math.pow(Math.random(), 0.75) * 0.86;
        const armBase = (armIdx / this.numArms) * Math.PI * 2;
        const spiralHint = armBase + Math.pow(rNorm, 0.72) * this.armTwist * 0.92;
        angle = spiralHint + (Math.random() - 0.5) * 1.65;
        size = 0.35 + Math.random() * 0.48;
      }

      const angularVel = (0.48 / (0.24 + Math.pow(rNorm, 0.74))) * (0.92 + Math.random() * 0.16);

      gArm[i] = armIdx;
      gRadius[i] = rNorm;
      gAngle[i] = angle;
      gAngularVel[i] = angularVel;
      gLayer[i] = layer;
      gZ[i] = (Math.random() - 0.5) * (layer === 0 ? 0.07 : 0.13);
      baseSize[i] = size;
      noiseSeed[i] = Math.random() * 100.0;
      waveOffset[i] = Math.random();
    }
  }

  computeGalaxyTarget(
    i,
    arrays,
    elapsedTime,
    centerX,
    centerY,
    maxRadius,
    scaleMultiplier,
    out
  ) {
    const r = arrays.gRadius[i] * maxRadius * scaleMultiplier;
    const theta = arrays.gAngle[i] + elapsedTime * arrays.gAngularVel[i] * 0.55;
    const zOffset = arrays.gZ[i] * maxRadius * scaleMultiplier;

    const lx = Math.cos(theta) * r;
    const ly = Math.sin(theta) * r * this.tiltY + zOffset;

    const rx = lx * this.cosRoll - ly * this.sinRoll;
    const ry = lx * this.sinRoll + ly * this.cosRoll;

    out[0] = centerX + rx;
    out[1] = centerY + ry;
    out[2] = 0.88 + 0.24 * (0.5 + 0.5 * Math.sin(theta));
  }
}

/**
 * GalaxyEngine — Procedural multi-arm logarithmic spiral galaxy generator.
 * Models a concentrated luminous nucleus, 4 primary curved spiral arms + 2 spurs,
 * dense inner star clusters, outer cosmic dust, and differential Keplerian rotation.
 */
export class GalaxyEngine {
  constructor() {
    this.numArms = 4;
    this.armTwist = 3.85;
    this.tiltY = 0.70; // 3D inclination foreshortening
    this.tiltRoll = -0.18; // Subtle diagonal galactic plane tilt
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
      let armIdx = i % this.numArms;
      let size = 1.4;

      if (u < 0.15) {
        // Concentrated luminous galactic nucleus
        layer = 0;
        const coreR = Math.pow(Math.random(), 1.65) * 0.16;
        rNorm = 0.008 + coreR;
        angle = Math.random() * Math.PI * 2;
        size = 1.15 + Math.random() * 1.45;
      } else if (u < 0.72) {
        // Structured spiral arms with clustered star knots
        layer = 1;
        const isSpur = Math.random() < 0.16;
        rNorm = 0.10 + Math.pow(Math.random(), 0.92) * 0.78;
        const baseArmAngle = isSpur
          ? ((i % 2) * Math.PI) + 0.75
          : (armIdx / this.numArms) * Math.PI * 2;

        // Logarithmic-like spiral twist
        const spiralAngle = baseArmAngle + Math.pow(rNorm, 0.78) * this.armTwist;

        // Gaussian-like arm spread: tighter near core, widening softly toward tips
        const gauss = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2;
        const armWidth = 0.12 + rNorm * 0.34;
        const clusterSnap = Math.random() < 0.25 ? 0.42 : 1.0;
        angle = spiralAngle + gauss * armWidth * clusterSnap;
        size = (0.95 + Math.random() * 1.55) * (1.08 - rNorm * 0.35);
      } else {
        // Fine outer cosmic dust & halo particles
        layer = 2;
        rNorm = 0.24 + Math.pow(Math.random(), 0.75) * 0.84;
        const armBase = (armIdx / this.numArms) * Math.PI * 2;
        const spiralHint = armBase + Math.pow(rNorm, 0.72) * this.armTwist * 0.92;
        angle = spiralHint + (Math.random() - 0.5) * 1.65;
        size = 0.75 + Math.random() * 1.05;
      }

      // Differential orbital speed: inner core orbits significantly faster than outer arms
      const angularVel = (0.48 / (0.24 + Math.pow(rNorm, 0.74))) * (0.92 + Math.random() * 0.16);

      gArm[i] = armIdx;
      gRadius[i] = rNorm;
      gAngle[i] = angle;
      gAngularVel[i] = angularVel;
      gLayer[i] = layer;
      gZ[i] = (Math.random() - 0.5) * (layer === 0 ? 0.08 : 0.14);
      baseSize[i] = size;
      noiseSeed[i] = Math.random() * 100.0;
      waveOffset[i] = Math.random();
    }
  }

  /**
   * Computes live rotated & tilted galaxy coordinate for particle i.
   * Writes directly to out[0]=x, out[1]=y, out[2]=depthScale to avoid allocations.
   */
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

    // Apply subtle galactic plane tilt roll
    const rx = lx * this.cosRoll - ly * this.sinRoll;
    const ry = lx * this.sinRoll + ly * this.cosRoll;

    out[0] = centerX + rx;
    out[1] = centerY + ry;
    // Depth-based subtle scaling (front edge slightly brighter/larger than far edge)
    out[2] = 0.88 + 0.24 * (0.5 + 0.5 * Math.sin(theta));
  }
}

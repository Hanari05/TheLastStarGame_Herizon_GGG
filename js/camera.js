import { CONFIG } from './config.js';

export class Camera {
  constructor() {
    this.y = 0;
    this.targetY = 0;
    this.smoothing = -Math.log(0.92) * 60; // Matches the original feel at 60 FPS.
  }

  update(topBlockY, dt = 1 / 60) {
    const targetOffset = CONFIG.CANVAS_HEIGHT * 0.70;
    if (topBlockY < targetOffset) {
      this.targetY = topBlockY - targetOffset;
    } else {
      this.targetY = 0;
    }
    const alpha = 1 - Math.exp(-this.smoothing * Math.max(0, dt));
    this.y += (this.targetY - this.y) * alpha;
  }

  isVisible(y, height) {
    const screenY = y - this.y;
    return screenY + height >= 0 && screenY <= CONFIG.CANVAS_HEIGHT;
  }

  reset() {
    this.y = 0;
    this.targetY = 0;
  }
}

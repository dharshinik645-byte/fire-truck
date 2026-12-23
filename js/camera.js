export const LOGICAL_WIDTH = 540;
export const LOGICAL_HEIGHT = 800;

/**
 * Single-screen camera that keeps the full road, fire truck, targets,
 * and gameplay objects within the logical viewport while supporting
 * clamped impact shake.
 */
export class Camera {
  constructor(width = LOGICAL_WIDTH, height = LOGICAL_HEIGHT) {
    this.width = width;
    this.height = height;
    this.dpr = 1;
    this.offsetX = 0;
    this.offsetY = 0;
  }

  setPixelRatio(dpr) {
    this.dpr = dpr;
  }

  update(shakeTime) {
    if (shakeTime > 0) {
      const mag = Math.min(8, shakeTime * 24);
      this.offsetX = (Math.random() - 0.5) * mag;
      this.offsetY = (Math.random() - 0.5) * mag;
    } else {
      this.offsetX = 0;
      this.offsetY = 0;
    }
  }

  beginFrame(ctx) {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(this.offsetX, this.offsetY);
  }

  endFrame(ctx) {
    ctx.restore();
  }
}

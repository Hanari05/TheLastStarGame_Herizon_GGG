import { CONFIG } from './config.js';
import { sweepsCollectible } from './collision.js';

export class MemoryStar {
  constructor(y, index) {
    this.x = 80 + Math.random() * (CONFIG.CANVAS_WIDTH - 160);
    this.placement = (this.x - 80) / (CONFIG.CANVAS_WIDTH - 160);
    this.y = y;
    this.size = 28;
    this.index = index; // 1, 2, hoặc 3
    this.collected = false;
    this.pulse = Math.random() * Math.PI;
    this.previousY = this.renderY;
  }

  get renderY() {
    return this.y + Math.sin(this.pulse) * 4;
  }

  update(dt) {
    this.previousY = this.renderY;
    this.pulse += dt * 4;
  }

  render(ctx, camera) {
    if (this.collected || !camera.isVisible(this.y, this.size)) return;
    const renderY = this.renderY - camera.y;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Vầng hào quang phát sáng
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 18;
    ctx.font = '26px sans-serif';
    ctx.fillText('⭐', this.x, renderY);
    ctx.restore();
  }
}

export class StarManager {
  constructor() {
    this.stars = [];
    this.collectedCount = 0;
  }

  setupLevel(levelConfig, baseBlockY) {
    this.stars = [];
    this.collectedCount = 0;

    this.milestones = [...levelConfig.starMilestones];
    this.spawnedFloors = new Set();
  }

  spawnForFloor(floor, topY, { support, block } = {}) {
    const index = this.milestones.indexOf(floor);
    const pending = this.stars.filter(star => !star.collected);
    const recovered = pending.some(star => star.floor !== floor);
    if (index >= 0 && !this.spawnedFloors.has(floor)) {
      this.spawnedFloors.add(floor);
      const star = new MemoryStar(topY - CONFIG.DROP_GAP * .55, index + 1);
      this.stars.push(star);
      pending.push(star);
    }
    pending.forEach((star, n) => {
      // Carry missed memories into the next reachable drop, retaining identity.
      star.floor = floor;
      star.y = topY - CONFIG.DROP_GAP * (.55 + .15 * n);
      star.previousY = star.renderY;
      if(support && block) {
        // Place each memory along a reachable, well-supported drop. A random star
        // on the opposite edge of a leaning tower must not force a missed landing.
        const reach=block.ropeLength*Math.sin(block.maxAngle);
        const anchor=block.width*(block.assetBounds?.anchorX ?? .5);
        const minLeft=Math.max(1,block.pivotX-reach-anchor);
        const maxLeft=Math.min(CONFIG.CANVAS_WIDTH-block.width-1,block.pivotX+reach-anchor);
        const bestLeft=Math.max(minLeft,Math.min(maxLeft,support.x+(support.width-block.width)/2));
        star.x=bestLeft+block.width*(.2+.6*star.placement);
      }
    });
    return { recovered };
  }

  checkCollision(fallingBlock, previous = fallingBlock) {
    let collected = 0;
    for (const star of this.stars) {
      if (!star.collected && sweepsCollectible(fallingBlock, previous, star, star.renderY, star.previousY)) {
        star.collected = true;
        this.collectedCount++;
        collected++;
      }
    }
    return collected;
  }

  update(dt) {
    for (const s of this.stars) s.update(dt);
  }

  render(ctx, camera) {
    for (const s of this.stars) s.render(ctx, camera);
  }
}

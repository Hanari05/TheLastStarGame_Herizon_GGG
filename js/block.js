import { CONFIG } from './config.js';
import { ASSETS, assetLoader } from './assets.js';

export const BlockState = {
  SWINGING: 'SWINGING',
  FALLING: 'FALLING',
  LANDED: 'LANDED',
  MISSED: 'MISSED'
};

export class Block {
  constructor(pivotX, pivotY, width, height, color, isBase = false, assetSrc = null) {
    this.width = width;
    this.height = height;
    this.color = color || '#38bdf8';
    this.asset = assetLoader.getImage(assetSrc);
    this.assetBounds = ASSETS.SPRITE_BOUNDS[assetSrc];
    this.state = isBase ? BlockState.LANDED : BlockState.SWINGING;

    // TỌA ĐỘ NEO ĐIỂM TREO DÂY ÁNH SÁNG
    this.pivotX = pivotX;
    this.pivotY = pivotY;
    this.ropeLength = CONFIG.ROPE_LENGTH;
    this.maxAngle = CONFIG.MAX_SWING_ANGLE;
    this.swingSpeed = CONFIG.BASE_SWING_SPEED;
    this.swingTimer = 0;
    this.dropSpeed = CONFIG.DROP_SPEED;
    this.disturbance = 0;

    // Vị trí thực tế của khối
    if (isBase) {
      this.x = pivotX;
      this.y = pivotY;
    } else {
      this.calculateArcPosition();
    }
  }

  isFalling() {
    return this.state === BlockState.FALLING;
  }

  static heightForAsset(width, src, fallback) {
    const sprite = ASSETS.SPRITE_BOUNDS[src];
    return sprite ? width * sprite.height / sprite.width : fallback;
  }

  get attachment() {
    return {
      x: this.x + this.width * (this.assetBounds?.anchorX ?? 0.5),
      y: this.y + this.height * (this.assetBounds?.anchorY ?? 0)
    };
  }

  setSuspension(topY, cameraY) {
    this.pivotY = cameraY + CONFIG.ROPE_PIVOT_SCREEN_Y;
    const anchorOffset = (this.assetBounds?.anchorY ?? 0) * this.height;
    this.ropeLength = Math.max(80, topY - CONFIG.DROP_GAP - this.height + anchorOffset - this.pivotY);
    this.setInstability(this.instability || 0);
  }

  // Evaluate both silhouettes on shared column intervals. The earliest downward
  // contact touches opaque artwork; empty PNG margins never support the tower.
  getLandingY(target) {
    const left = Math.max(this.x, target.x);
    const right = Math.min(this.x + this.width, target.x + target.width);
    if (left >= right) return target.y - this.height;
    const boundaries = [left, right];
    for (const block of [this, target]) {
      const count = block.assetBounds?.top?.length || 1;
      for (let i = 1; i < count; i++) {
        const x = block.x + block.width * i / count;
        if (x > left && x < right) boundaries.push(x);
      }
    }
    boundaries.sort((a, b) => a - b);
    let contact = Infinity;
    for (let i = 1; i < boundaries.length; i++) {
      const x = (boundaries[i - 1] + boundaries[i]) / 2;
      const sample = (block, side, fallback) => {
        const profile = block.assetBounds?.[side];
        if (!profile) return fallback;
        const index = Math.max(0, Math.min(profile.length - 1,
          Math.floor((x - block.x) / block.width * profile.length)));
        return profile[index];
      };
      contact = Math.min(contact, target.y + target.height * sample(target, 'top', 0)
        - this.height * sample(this, 'bottom', 1));
    }
    return contact;
  }

  applyDrift(dx) {
    this.x += dx;
  }

  clipToLanding(target, previous, previousTargetX = target.x, contact = null) {
    // Moving hazards must stop their sweep at the same point in the frame.
    if (contact) contact.time = 1;
    const nextX = this.x, nextY = this.y;
    if (nextY < this.getLandingY(target)) return false;
    // Wind/birds can move X during the same frame as the downward crossing.
    // Resolve time and surface together; interpolating X after computing a Y
    // contact at nextX can leave a permanent gap above a jagged silhouette.
    let before = 0, after = 1;
    const movingTarget = { ...target };
    for (let n = 0; n < 20; n++) {
      const t = (before + after) / 2;
      this.x = previous.x + (nextX - previous.x) * t;
      movingTarget.x = previousTargetX + (target.x - previousTargetX) * t;
      const y = previous.y + (nextY - previous.y) * t;
      if (y >= this.getLandingY(movingTarget)) after = t;
      else before = t;
    }
    if (contact) contact.time = after;
    this.x = previous.x + (nextX - previous.x) * after;
    // Once contact occurs, carry the block with the support for the rest of
    // this frame. Scoring and the rendered surface use the same relative X.
    this.x += (target.x - previousTargetX) * (1 - after);
    // Use this exact X for collision, stars, drawing and subsequent support.
    this.y = this.getLandingY(target);
    return true;
  }

  // Tăng biên độ góc lắc khi cột bị lệch tâm tích lũy
  setInstability(unstableRatio) {
    this.instability = unstableRatio;
    const reach = Math.min(CONFIG.SWING_REACH + unstableRatio * 20,
      (CONFIG.CANVAS_WIDTH - this.width) / 2 - 12);
    this.maxAngle = Math.min(CONFIG.MAX_SWING_ANGLE, Math.asin(Math.min(0.95, reach / this.ropeLength)));
    this.swingSpeed = CONFIG.BASE_SWING_SPEED + (unstableRatio * 0.4);
    if (this.state === BlockState.SWINGING) this.calculateArcPosition();
  }

  // TÍNH TOÁN TỌA ĐỘ VÒNG CUNG CON LẮC
  calculateArcPosition() {
    const safeReach=(CONFIG.CANVAS_WIDTH-this.width)/2-12;
    const extraAngle=this.disturbance*CONFIG.METEOR_IMPACT.reachBoost/this.ropeLength;
    const amplitude=Math.min(this.maxAngle+extraAngle,Math.asin(Math.min(.95,safeReach/this.ropeLength)));
    const currentAngle = amplitude * Math.sin(this.swingTimer);
    // Tọa độ tâm đáy dây
    const bottomRopeX = this.pivotX + this.ropeLength * Math.sin(currentAngle);
    const bottomRopeY = this.pivotY + this.ropeLength * Math.cos(currentAngle);

    // Gán vị trí khối (tâm khối trùng với đầu mút dây)
    this.x = bottomRopeX - this.width * (this.assetBounds?.anchorX ?? 0.5);
    this.y = bottomRopeY - this.height * (this.assetBounds?.anchorY ?? 0);
  }

  update(dt) {
    if (this.state === BlockState.SWINGING) {
      this.swingTimer += (this.swingSpeed+this.disturbance*CONFIG.METEOR_IMPACT.speedBoost) * dt;
      this.calculateArcPosition();
    } else if (this.state === BlockState.FALLING || this.state === BlockState.MISSED) {
      // RƠI THEO PHƯƠNG THẲNG ĐỨNG: Giữ nguyên trục X, chỉ tăng trục Y
      this.y += this.dropSpeed * dt;
    }
  }

  drop() {
    if (this.state === BlockState.SWINGING) {
      this.state = BlockState.FALLING;
    }
  }

  checkLanding(targetBlock) {
    if (this.y >= this.getLandingY(targetBlock) - 1e-7) {
      const left1 = this.x;
      const right1 = this.x + this.width;
      const left2 = targetBlock.x;
      const right2 = targetBlock.x + targetBlock.width;

      const overlapWidth = Math.max(0, Math.min(right1, right2) - Math.max(left1, left2));
      const supportRatio = overlapWidth / this.width;
      const overlapRatio = overlapWidth / Math.min(this.width, targetBlock.width);

      if (supportRatio < 0.25) {
        this.state = BlockState.MISSED;
        return { success: false, score: 0, feedback: 'THẤT BẠI', ratio: 0 };
      }

      this.state = BlockState.LANDED;

      for (const rule of CONFIG.OVERLAP_RULES) {
        if (overlapRatio >= rule.minRatio) {
          if (rule.minRatio >= 0.95) {
            this.x = targetBlock.x + (targetBlock.width - this.width) / 2;
          }
          this.y = this.getLandingY(targetBlock);
          return { success: true, score: rule.score, feedback: rule.feedback, ratio: overlapRatio, supportRatio };
        }
      }

      return { success: true, score: 2, feedback: 'NGUY HIỂM', ratio: overlapRatio };
    }
    return null;
  }

  render(ctx, camera) {
    if (!camera.isVisible(this.y - 10, this.height + 20)) return;
    const renderY = this.y - camera.y;

    ctx.save();

    // VẼ SỢI DÂY NỐI CON LẮC KHI ĐANG ĐUNG ĐƯA
    if (this.state === BlockState.SWINGING) {
      const renderPivotY = this.pivotY - camera.y;
      const attachment = this.attachment;
      const blockCenterX = attachment.x;
      const ropeAnchorY = attachment.y - camera.y;
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(this.pivotX, renderPivotY);
      ctx.lineTo(blockCenterX, ropeAnchorY);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    if (this.asset && this.asset.isLoaded) {
      const sprite = this.assetBounds;
      if (sprite) {
        ctx.drawImage(
          this.asset,
          sprite.x, sprite.y, sprite.width, sprite.height,
          this.x, renderY, this.width, this.height
        );
      } else {
        ctx.drawImage(this.asset, this.x, renderY, this.width, this.height);
      }
    } else {
      ctx.fillStyle = this.color;
      const sprite = this.assetBounds;
      if (sprite?.top && sprite?.bottom) {
        // Keep the visible fallback consistent with the contact profile while loading.
        ctx.beginPath();
        sprite.top.forEach((y, i) => {
          const x = this.x + (i + .5) / sprite.top.length * this.width;
          if (i === 0) ctx.moveTo(x, renderY + y * this.height);
          else ctx.lineTo(x, renderY + y * this.height);
        });
        for (let i = sprite.bottom.length - 1; i >= 0; i--) {
          ctx.lineTo(this.x + (i + .5) / sprite.bottom.length * this.width, renderY + sprite.bottom[i] * this.height);
        }
        ctx.closePath();
        ctx.fill();
      } else ctx.fillRect(this.x, renderY, this.width, this.height);
    }

    ctx.restore();
  }
}

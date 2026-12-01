import { ASSETS, assetLoader } from './assets.js';

// A visual companion only: never participates in block or collectible collisions.
export class StarClimber {
  constructor({ reducedMotion = false } = {}) {
    this.image = assetLoader.getImage(ASSETS.CHARACTER.src);
    this.reducedMotion = reducedMotion;
    this.width = 66;
    this.height = this.width * ASSETS.CHARACTER.crop.height / ASSETS.CHARACTER.crop.width;
    this.reset(null);
  }

  perch(block) {
    const x = block.x + block.width / 2;
    const profile = block.assetBounds?.top;
    let top = 0;
    if (profile?.length) {
      const left = Math.max(0, Math.floor((.5 - 7 / block.width) * profile.length));
      const right = Math.min(profile.length - 1, Math.floor((.5 + 7 / block.width) * profile.length));
      top = Math.min(...profile.slice(left, right + 1));
    }
    return { x, y: block.y + block.height * top };
  }

  reset(block) {
    this.visible = !!block;
    this.position = block ? this.perch(block) : { x: 0, y: 0 };
    this.target = { ...this.position };
    this.from = { ...this.position };
    this.elapsed = 0;
    this.duration = .38;
    this.jumping = false;
    this.landingTime = 0;
    this.idleTime = 0;
    this.anticipation = 0;
    this.jumps = 0;
  }

  prepareJump() { this.anticipation = .16; }

  jumpTo(block) {
    // Retarget from the current visual position when blocks are placed rapidly.
    this.from = { ...this.position };
    this.target = this.perch(block);
    this.elapsed = 0;
    this.anticipation = 0;
    this.landingTime = 0;
    this.jumps++;
    this.arcHeight = Math.min(70, 30 + Math.abs(this.from.y - this.target.y) * .2);
    this.jumping = !this.reducedMotion;
    if (this.reducedMotion) this.position = { ...this.target };
  }

  update(dt) {
    if (!this.visible || !Number.isFinite(dt) || dt <= 0) return;
    this.idleTime += dt;
    this.anticipation = Math.max(0, this.anticipation - dt);
    this.landingTime = Math.max(0, this.landingTime - dt);
    if (!this.jumping) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    const t = this.elapsed / this.duration;
    const eased = t * t * (3 - 2 * t);
    this.position.x = this.from.x + (this.target.x - this.from.x) * eased;
    this.position.y = this.from.y + (this.target.y - this.from.y) * eased - Math.sin(Math.PI * t) * this.arcHeight;
    if (t >= 1) {
      this.position = { ...this.target };
      this.jumping = false;
      this.landingTime = .22;
    }
  }

  render(ctx, camera) {
    if (!this.visible || !camera.isVisible(this.position.y - this.height - 10, this.height + 20)) return;
    const t = this.jumping ? this.elapsed / this.duration : 0;
    const squash = this.reducedMotion ? 0 : this.landingTime > 0
      ? Math.sin(this.landingTime / .22 * Math.PI) * .13 : this.anticipation > 0 ? .1 : 0;
    const breath = this.reducedMotion || this.jumping ? 0 : Math.sin(this.idleTime * 2.8) * .018;
    ctx.save();
    ctx.translate(this.position.x, this.position.y - camera.y);
    if (this.jumping) ctx.rotate(Math.sin(t * Math.PI) * Math.sign(this.target.x - this.from.x) * .12);
    ctx.scale(1 + squash, 1 - squash + breath);
    // A steady halo improves contrast without changing the perch or jump path.
    const halo = ctx.createRadialGradient(0, -this.height * .52, this.width * .18,
      0, -this.height * .52, this.width * .68);
    halo.addColorStop(0, '#fff0ae55');
    halo.addColorStop(1, '#fff0ae00');
    ctx.fillStyle = halo;
    ctx.fillRect(-this.width * .7, -this.height * 1.25, this.width * 1.4, this.height * 1.45);
    ctx.shadowColor = '#fff0ae';
    ctx.shadowBlur = 14;
    if (this.image?.isLoaded && this.image.naturalWidth > 0) {
      const c = ASSETS.CHARACTER.crop;
      ctx.drawImage(this.image, c.x, c.y, c.width, c.height, -this.width / 2, -this.height, this.width, this.height);
    } else {
      ctx.fillStyle = '#ffd54a';
      ctx.beginPath();
      for (let n = 0; n < 10; n++) {
        const a = -Math.PI / 2 + n * Math.PI / 5, r = n % 2 ? 13 : 25;
        const x = Math.cos(a) * r, y = Math.sin(a) * r - 25;
        if (n) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

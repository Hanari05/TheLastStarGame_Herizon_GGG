import { ASSETS, assetLoader } from './assets.js';
import { CONFIG } from './config.js';
import { NARRATIVE } from './narrative.js';

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// The same game RAF drives this sequence: no timer chains or delayed callbacks.
export class OutroSequence {
  constructor({ reducedMotion = false } = {}) {
    this.reducedMotion = reducedMotion;
    this.durations = [4.8, 5.2, 4.2, 4.8, 5.4];
    this.captions = [...NARRATIVE.outro, NARRATIVE.finalLine];
    this.duration = this.durations.reduce((sum, seconds) => sum + seconds, 0);
    this.cancel();
  }

  preload() {
    for (const src of [...Object.values(ASSETS.OUTRO), ...Object.values(ASSETS.STORY_IMAGES), ASSETS.CHARACTER.src]) assetLoader.getImage(src);
  }

  cancel() {
    this.elapsed = 0;
    this.active = false;
    this.done = false;
    this.loadedAt = new Map();
  }

  start() { this.cancel(); this.preload(); this.active = true; }
  finish() { this.elapsed = this.duration; this.active = false; this.done = true; }

  get phase() {
    let start = 0;
    for (let index = 0; index < this.durations.length; index++) {
      const duration = this.durations[index];
      if (this.elapsed < start + duration || index === this.durations.length - 1) {
        return { index, time: this.elapsed - start, progress: clamp((this.elapsed - start) / duration) };
      }
      start += duration;
    }
  }

  update(dt) {
    if (!this.active || !Number.isFinite(dt) || dt <= 0) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    if (this.elapsed >= this.duration) this.finish();
  }

  next() {
    if (!this.active) return;
    const index = this.phase.index;
    if (index === 4) { this.finish(); return; }
    this.elapsed = this.durations.slice(0, index + 1).reduce((sum, value) => sum + value, 0);
  }

  get captionOpacity() {
    if (this.reducedMotion || this.done) return 1;
    const { index, time } = this.phase;
    const remaining = this.durations[index] - time;
    return Math.min(ease(time / .55), ease(remaining / .45));
  }

  heroPose(index, progress) {
    const q = ease(progress);
    const hover = this.reducedMotion ? 0 : Math.sin(this.elapsed * 1.7) * 4;
    if (index < 2) return { x: 225, y: 350 + hover, size: 66, alpha: 1, turn: index === 1 && !this.reducedMotion ? Math.sin(progress * Math.PI) * .1 : 0 };
    if (index === 2) return {
      x: this.reducedMotion ? 225 : 225 + Math.sin(progress * Math.PI) * 34,
      y: this.reducedMotion ? 190 : lerp(350, 190, q), size: this.reducedMotion ? 30 : lerp(66, 30, q), alpha: 1, turn: 0
    };
    return { x:225, y:180, size:this.reducedMotion?8:lerp(30, 8, q), alpha:this.reducedMotion?0:1-ease((progress-.35)/.45), turn:0 };
  }

  backdrop(ctx, src, zoom = 1, panY = 0) {
    const W = CONFIG.CANVAS_WIDTH, H = CONFIG.CANVAS_HEIGHT;
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, '#11154a'); gradient.addColorStop(1, '#2b1856');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, W, H);
    const image = assetLoader.getImage(src);
    if (!image?.isLoaded || !image.naturalWidth || !image.naturalHeight) return;
    if (!this.loadedAt.has(src)) this.loadedAt.set(src, this.elapsed);
    const opacity = this.done || this.reducedMotion ? 1 : clamp((this.elapsed - this.loadedAt.get(src)) / .6);
    const scale = Math.max(W/image.naturalWidth, H/image.naturalHeight) * zoom;
    const width = image.naturalWidth*scale, height = image.naturalHeight*scale;
    ctx.save(); ctx.globalAlpha *= opacity;
    ctx.drawImage(image, (W-width)/2, (H-height)/2 + panY, width, height);
    ctx.restore();
  }

  drawHero(ctx, pose) {
    const image = assetLoader.getImage(ASSETS.CHARACTER.src);
    ctx.save(); ctx.globalAlpha *= pose.alpha;
    ctx.translate(pose.x, pose.y); ctx.rotate(pose.turn);
    ctx.shadowColor = '#ffe67c'; ctx.shadowBlur = 16;
    if (image?.isLoaded && image.naturalWidth > 0) {
      const crop = ASSETS.CHARACTER.crop;
      ctx.drawImage(image, crop.x,crop.y,crop.width,crop.height,-pose.size/2,-pose.size/2,pose.size,pose.size*crop.height/crop.width);
    } else this.drawStar(ctx,0,0,pose.size*.42,'#ffda62');
    ctx.restore();
  }

  drawStar(ctx, x, y, radius, color) {
    ctx.fillStyle=color;ctx.beginPath();
    for(let n=0;n<8;n++){
      const angle=-Math.PI/2+n*Math.PI/4, r=n%2?radius*.26:radius;
      const px=x+Math.cos(angle)*r, py=y+Math.sin(angle)*r;
      if(n===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath();ctx.fill();
  }

  memory(ctx, src, x, y, width, opacity) {
    const image = assetLoader.getImage(src);
    if (!image?.isLoaded || !image.naturalWidth) return;
    ctx.save(); ctx.globalAlpha *= opacity;
    ctx.shadowColor='#e9d9ff';ctx.shadowBlur=14;
    ctx.drawImage(image,x,y,width,width*image.naturalHeight/image.naturalWidth);
    ctx.restore();
  }

  renderScene(ctx, index, progress) {
    const q=ease(progress);
    if(index===4){
      this.backdrop(ctx,ASSETS.OUTRO.window,this.reducedMotion?1:lerp(1.025,1,q));
      return;
    }
    const climb=index<2?0:index===2?q:1;
    this.backdrop(ctx,ASSETS.OUTRO.sky,this.reducedMotion?1:1.025+climb*.05,this.reducedMotion?0:-35-climb*15);
    // Fixed, bounded light field; no particle allocation while animating.
    ctx.save();
    for(let n=0;n<18;n++){
      const x=35+(n*83)%380, y=70+(n*107)%430;
      const pulse=this.reducedMotion?1:.65+.35*Math.sin(this.elapsed*.8+n);
      ctx.fillStyle=`rgba(255,235,176,${pulse*(.25+climb*.45)})`;
      ctx.beginPath();ctx.arc(x,y,1+(n%3)*.3,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    if(index===1){
      const glow=Math.sin(Math.PI*progress)*.85;
      const drift=this.reducedMotion?0:Math.sin(progress*Math.PI)*8;
      this.memory(ctx,ASSETS.STORY_IMAGES.page4,26,455-drift,184,glow);
      this.memory(ctx,ASSETS.STORY_IMAGES.page5,248,476-drift,176,glow);
    }
    this.drawHero(ctx,this.heroPose(index,progress));
    if(index===3){
      ctx.save();ctx.globalAlpha*=ease((progress-.2)/.55);ctx.shadowColor='#fff0a6';ctx.shadowBlur=16;
      this.drawStar(ctx,225,180,7,'#ffed9a');
      this.drawStar(ctx,175,145,3,'#fff0c4');this.drawStar(ctx,274,206,3,'#fff0c4');
      ctx.restore();
    }
  }

  render(ctx) {
    const {index,time,progress}=this.phase;
    ctx.save();
    ctx.fillStyle='#101332';ctx.fillRect(0,0,CONFIG.CANVAS_WIDTH,CONFIG.CANVAS_HEIGHT);
    const transition=this.reducedMotion?1:ease(time/.7);
    if(index>0&&transition<1)this.renderScene(ctx,index-1,1);
    ctx.save();ctx.globalAlpha*=transition;this.renderScene(ctx,index,progress);ctx.restore();
    ctx.restore();
  }
}

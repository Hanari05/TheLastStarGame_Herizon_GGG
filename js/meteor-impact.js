import { CONFIG } from './config.js';

export class MeteorImpactSystem {
  constructor() { this.reset(); }
  reset() {
    this.phase='idle';this.phaseTime=0;this.untilNext=null;this.shakeRemaining=0;this.age=0;
    this.side=1;this.startY=0;this.targetY=0;
    this.impactCount=0;
    this.impactFloor=CONFIG.METEOR_IMPACT.startFloor;
  }
  get strength() {
    const spec=CONFIG.METEOR_IMPACT;
    return Math.min(spec.maxStrength,1+Math.floor(Math.max(0,this.impactFloor-spec.startFloor)/spec.floorsPerStep)*spec.strengthStep);
  }
  get intensity() {
    const elapsed=CONFIG.METEOR_IMPACT.shakeDuration-this.shakeRemaining;
    return this.shakeRemaining>0 ? this.strength*Math.min(1,elapsed/.18)*this.shakeRemaining/CONFIG.METEOR_IMPACT.shakeDuration : 0;
  }
  get towerOffset() {
    return Math.sin(this.phaseTime*CONFIG.METEOR_IMPACT.towerFrequency)*CONFIG.METEOR_IMPACT.towerReach*this.intensity;
  }
  update(dt,floor,topY,cameraY=0) {
    const spec=CONFIG.METEOR_IMPACT,events=[];
    this.age+=dt;this.shakeRemaining=Math.max(0,this.shakeRemaining-dt);
    if(floor<spec.startFloor) return events;
    if(this.untilNext===null)this.untilNext=spec.minInterval+Math.random()*(spec.maxInterval-spec.minInterval);
    if(this.phase==='idle')this.untilNext-=dt;
    if(this.phase==='idle'&&this.untilNext<=0) {
      this.phase='warning';this.phaseTime=0;this.side=Math.random()<.5?-1:1;
      // Lock strength when announced. Waiting or climbing during the cue cannot
      // silently increase this shock, and waiting on one floor never escalates it.
      this.impactFloor=floor;
      events.push('meteorWarning');
    } else if(this.phase==='warning') {
      this.phaseTime+=dt;
      if(this.phaseTime>=spec.warningDuration) {
        this.phase='falling';this.phaseTime=0;this.startY=cameraY-60;this.targetY=topY+75;
      }
    } else if(this.phase==='falling') {
      this.phaseTime+=dt;
      if(this.phaseTime>=spec.fallDuration) {
        this.phase='shock';this.phaseTime=0;this.shakeRemaining=spec.shakeDuration;
        this.impactCount++;
        events.push('meteorImpact');
      }
    } else if(this.phase==='shock') {
      this.phaseTime+=dt;
      if(this.shakeRemaining<=0){
        this.phase='idle';this.phaseTime=0;
        // A full calm interval starts after the shock has completely settled.
        this.untilNext=spec.minInterval+Math.random()*(spec.maxInterval-spec.minInterval);
      }
    }
    return events;
  }
  render(ctx,camera) {
    if(this.phase==='idle')return;
    const x=this.side<0?65:385;
    ctx.save();
    if(this.phase==='warning') {
      ctx.fillStyle='#21152ce6';ctx.beginPath();ctx.roundRect(300,640,138,36,9);ctx.fill();
      ctx.fillStyle='#ffda9c';ctx.textAlign='center';ctx.font='bold 11px sans-serif';
      ctx.fillText('SAO BĂNG SẮP RƠI',369,655);
      ctx.fillText('Chờ nhịp rung dịu',369,669);
      ctx.strokeStyle='#ffd59b';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x,190);ctx.lineTo(x,219);ctx.moveTo(x-5,213);ctx.lineTo(x,219);ctx.lineTo(x+5,213);ctx.stroke();
    } else if(this.phase==='falling') {
      const t=Math.min(1,this.phaseTime/CONFIG.METEOR_IMPACT.fallDuration);
      const y=this.startY+(this.targetY-this.startY)*t-camera.y;
      const drift=this.side*40*(1-t),px=x+drift;
      ctx.strokeStyle='rgba(255,166,96,.16)';ctx.lineWidth=23;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(px+this.side*48,y-132);ctx.lineTo(px,y);ctx.stroke();
      ctx.strokeStyle='rgba(255,221,157,.7)';ctx.lineWidth=8;
      ctx.beginPath();ctx.moveTo(px+this.side*35,y-105);ctx.lineTo(px,y);ctx.stroke();
      ctx.fillStyle='#a87773';ctx.strokeStyle='#ffd69a';ctx.lineWidth=3;
      ctx.beginPath();
      for(let i=0;i<9;i++){const a=i*Math.PI*2/9,r=i%2?20:24;const sx=px+Math.cos(a)*r,sy=y+Math.sin(a)*r;i?ctx.lineTo(sx,sy):ctx.moveTo(sx,sy);}
      ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#635873';
      ctx.beginPath();ctx.ellipse(px-5,y-2,7,5,-.5,0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.arc(px+9,y+8,4,0,Math.PI*2);ctx.fill();
    } else if(this.phase==='shock') {
      const t=this.phaseTime/CONFIG.METEOR_IMPACT.shakeDuration;
      ctx.globalAlpha=Math.max(0,1-t*2);ctx.strokeStyle='#ffdb9c';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(x,this.targetY-camera.y,24+t*110,10+t*36,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
}

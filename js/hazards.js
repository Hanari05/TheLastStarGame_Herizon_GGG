import { CONFIG } from './config.js';
import { MeteorImpactSystem } from './meteor-impact.js';
import { sweepsMovingBounds } from './collision.js';

function drawWarningBanner(ctx, text, y, color) {
  ctx.save();ctx.fillStyle='#151c38ed';ctx.strokeStyle=color;ctx.lineWidth=1;
  ctx.beginPath();ctx.roundRect(300,y,138,36,9);ctx.fill();ctx.stroke();
  ctx.fillStyle=color;ctx.font='bold 10px sans-serif';ctx.textAlign='center';
  text.split('\n').forEach((line,i)=>ctx.fillText(line,369,y+14+i*14));ctx.restore();
}

// Feedback is visual only; it never changes a collider or applies an extra force.
function drawDirectionCue(ctx, x, y, direction, label, color, alpha) {
  const centerX = Math.max(82, Math.min(CONFIG.CANVAS_WIDTH - 82, x));
  const top = Math.max(175, y - 48);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#151c38e6';
  ctx.beginPath();ctx.roundRect(centerX - 77, top, 154, 25, 8);ctx.fill();
  ctx.fillStyle = color;ctx.font = 'bold 11px sans-serif';ctx.textAlign = 'center';
  ctx.fillText(direction < 0 ? `← ${label}` : `${label} →`, centerX, top + 17);
  ctx.restore();
}

export class Seagull {
  constructor(y, direction = 1) {
    this.width = 36;
    this.height = 18;
    this.direction = direction;
    this.x = direction === 1 ? -this.width : CONFIG.CANVAS_WIDTH + this.width;
    this.y = y;
    this.speed = (CONFIG.SEAGULL_SPEED + Math.random() * 40) * direction;
    this.wingAngle = 0;
    this.hasCollided = false;
  }

  update(dt) {
    this.x += this.speed * dt;
    this.wingAngle += dt * 12;
  }

  isOutOfScreen() {
    return this.direction === 1 ? this.x > CONFIG.CANVAS_WIDTH + 60 : this.x < -60;
  }

  get bounds() {
    return { left: this.x - this.width / 2, right: this.x + this.width / 2,
      top: this.y - this.height / 2, bottom: this.y + this.height / 2 };
  }

  render(ctx, camera) {
    if (!camera.isVisible(this.bounds.top, this.height)) return;
    const renderY = this.y - camera.y;

    ctx.save();
    ctx.translate(this.x, renderY);
    ctx.lineCap = 'round';

    const wingY = Math.sin(this.wingAngle) * 7;
    // Same 36x18 collider and flight path, with a dark edge against pale clouds.
    ctx.beginPath();
    ctx.moveTo(-16, wingY);
    ctx.quadraticCurveTo(-8, -4, 0, 2);
    ctx.quadraticCurveTo(8, -4, 16, wingY);
    ctx.strokeStyle = '#355878';ctx.lineWidth = 7;ctx.stroke();
    ctx.strokeStyle = '#fffdf2';ctx.lineWidth = 4;ctx.stroke();
    ctx.fillStyle = '#fffdf2';ctx.strokeStyle = '#355878';ctx.lineWidth = 1.2;
    ctx.beginPath();ctx.ellipse(0, 2, 5, 3.5, 0, 0, Math.PI * 2);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(this.direction * 5, 0, 3, 0, Math.PI * 2);ctx.fill();
    ctx.fillStyle = '#f5be56';ctx.beginPath();
    ctx.moveTo(this.direction * 7,-1);ctx.lineTo(this.direction * 11,1);ctx.lineTo(this.direction * 7,2);ctx.fill();
    ctx.fillStyle = '#23374c';ctx.beginPath();ctx.arc(this.direction * 5.5,-.6,.8,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle = 'rgba(226,245,255,.55)';ctx.lineWidth = 1.5;
    ctx.beginPath();ctx.moveTo(-this.direction*22,1);ctx.lineTo(-this.direction*30,1);
    ctx.moveTo(-this.direction*23,6);ctx.lineTo(-this.direction*28,6);
    ctx.stroke();

    ctx.restore();
  }
}

export class Whirlwind {
  constructor(y) {
    this.x = CONFIG.CANVAS_WIDTH / 2;
    this.y = y;
    this.radius = CONFIG.WHIRLWIND_RADIUS;
    this.speed = 80;
    this.direction = 1;
    this.rotation = 0;
    this.feedbackTime = 0;
    this.pulling = false;
    this.soundBlock = null;
  }

  update(dt) {
    this.feedbackTime = Math.max(0, this.feedbackTime - dt);
    this.pulling = false;
    this.x += this.direction * this.speed * dt;
    if (this.x - this.radius <= 10) {
      this.x = 10 + this.radius;
      this.direction = 1;
    } else if (this.x + this.radius >= CONFIG.CANVAS_WIDTH - 10) {
      this.x = CONFIG.CANVAS_WIDTH - 10 - this.radius;
      this.direction = -1;
    }
    this.rotation += dt * 6;
  }

  applyForce(block, dt) {
    if (!block.isFalling()) return 0;
    const blockCenter = block.x + block.width / 2;
    const blockCenterY = block.y + block.height / 2;
    const dist = Math.hypot(blockCenter - this.x, blockCenterY - this.y);

    if (dist < this.radius) {
      const pullDir = this.x > blockCenter ? 1 : -1;
      const pullFactor = (1 - dist / this.radius);
      const shift = pullDir * CONFIG.WHIRLWIND_PULL_FORCE * pullFactor * dt;
      block.applyDrift(shift);
      if (shift !== 0) {
        this.pulling = true;
        this.feedbackTime = .3;
        this.feedbackX = blockCenter;
        this.feedbackY = blockCenterY;
        this.pullDirection = pullDir;
      }
      return shift;
    }
    return 0;
  }

  render(ctx, camera) {
    if (!camera.isVisible(this.y - this.radius, this.radius * 2)) return;
    const renderY = this.y - camera.y;

    ctx.save();
    ctx.translate(this.x, renderY);
    // The faint field boundary retains the exact force radius; the dark core is visual.
    const active = this.feedbackTime > 0;
    ctx.fillStyle = active ? 'rgba(150,118,225,.10)' : 'rgba(125,105,200,.035)';
    ctx.beginPath();ctx.arc(0,0,this.radius,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=active?'rgba(211,190,255,.55)':'rgba(169,147,219,.22)';ctx.lineWidth=1;
    ctx.setLineDash([3,9]);ctx.stroke();ctx.setLineDash([]);
    ctx.rotate(-.23);
    ctx.strokeStyle='rgba(207,149,240,.12)';ctx.lineWidth=15;
    ctx.beginPath();ctx.ellipse(0,0,68,20,0,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=active?'#ffe3aa':'#caade9';ctx.lineWidth=active?4:2.5;
    ctx.beginPath();ctx.ellipse(0,0,68,20,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#080617';ctx.beginPath();ctx.arc(0,0,31,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=active?'#ffdfa6':'#a596d6';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,33,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=active?'#ffecbd':'#dac3f2';ctx.lineWidth=active?3:2;
    ctx.beginPath();ctx.ellipse(0,0,68,20,0,0,Math.PI);ctx.stroke();
    for(let i=0;i<7;i++) {
      const angle=this.rotation*.3+i*Math.PI*2/7;
      ctx.fillStyle=i%2?'#f4d8b0':'#c9b5f3';
      ctx.beginPath();ctx.arc(Math.cos(angle)*68,Math.sin(angle)*20,active?2:1.3,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }

  renderFeedback(ctx, camera) {
    if (this.feedbackTime <= 0) return;
    drawDirectionCue(ctx, this.feedbackX, this.feedbackY-camera.y, this.pullDirection,
      'LỰC HÚT', '#b5f6ff', Math.min(1,this.feedbackTime/.15));
  }
}

export class StormSystem {
  constructor() {
    this.wind = 0;
    this.windTarget = 0;
    this.windTimer = 2;
    this.pendingWind = null;
    this.breezeTime = 0;this.breezeCooldown=2.4;this.breezeAge=0;
    this.transitionTime = 0;
  }

  get indicator() {
    const ratio = Math.abs(this.wind) / CONFIG.MAX_WIND_FORCE;
    const strength = ratio < 1 / 3 ? 'NHẸ' : ratio < 2 / 3 ? 'VỪA' : 'MẠNH';
    // A small dead zone avoids misleading left/right flicker as wind crosses zero.
    const direction = ratio < .03 ? 0 : Math.sign(this.wind);
    return {
      text: `${direction === 0 ? '↔' : direction < 0 ? '←' : '→'} GIÓ ${strength}`,
      description: direction === 0 ? 'Gió gần như lặng' : `Gió ${strength.toLowerCase()} thổi sang ${direction < 0 ? 'trái' : 'phải'}`
    };
  }

  update(dt, block, { allowChange = true } = {}) {
    const events=[];
    this.transitionTime=Math.max(0,this.transitionTime-dt);
    this.breezeAge+=dt;this.breezeCooldown-=dt;this.breezeTime=Math.max(0,this.breezeTime-dt);
    if(this.pendingWind) {
      this.pendingWind.remaining=Math.max(0,this.pendingWind.remaining-dt);
      // Let a released block finish its short fall before changing the wind.
      if(this.pendingWind.remaining===0&&!block?.isFalling()) {
        this.windTarget=this.pendingWind.target;this.pendingWind=null;
        this.transitionTime=.8;
        this.windTimer=CONFIG.WIND_MIN_INTERVAL+Math.random()*(CONFIG.WIND_MAX_INTERVAL-CONFIG.WIND_MIN_INTERVAL);
      }
    } else if(allowChange) {
      this.windTimer-=dt;
      if(this.windTimer<=0) {
        const target=(Math.random()*2-1)*CONFIG.MAX_WIND_FORCE;
        const changesDirection=this.wind*target<0;
        const noticeable=Math.abs(target)>=CONFIG.MAX_WIND_FORCE/3&&Math.abs(target-this.wind)>=CONFIG.MAX_WIND_FORCE/3;
        if(changesDirection||noticeable) {
          this.pendingWind={target,remaining:CONFIG.WIND_WARNING_DURATION};
          events.push('windWarning');
        } else {
          this.windTarget=target;
          this.transitionTime=.8;
          this.windTimer=CONFIG.WIND_MIN_INTERVAL+Math.random()*(CONFIG.WIND_MAX_INTERVAL-CONFIG.WIND_MIN_INTERVAL);
        }
      }
    }
    if(!block?.isFalling())this.wind+=(this.windTarget-this.wind)*(1-Math.exp(-dt*1.5));
    if(Math.abs(this.wind)<CONFIG.MAX_WIND_FORCE/3)this.breezeTime=0;
    else if(this.breezeCooldown<=0){this.breezeTime=1.05;this.breezeCooldown=5.5+Math.abs(this.wind)/CONFIG.MAX_WIND_FORCE*2;}

    if (block?.isFalling()) {
      block.applyDrift(this.wind * dt);
    }
    return events;
  }

  renderWarning(ctx) {
    if(!this.pendingWind)return;
    const target=this.pendingWind.target,ratio=Math.abs(target)/CONFIG.MAX_WIND_FORCE;
    const strength=ratio<1/3?'NHẸ':ratio<2/3?'VỪA':'MẠNH';
    drawWarningBanner(ctx,`GIÓ SẮP ĐỔI\n${target<0?'←':'→'} GIÓ ${strength}`,640,'#c7f2ff');
  }

  render(ctx) {
    if(this.breezeTime<=0||Math.abs(this.wind)<CONFIG.MAX_WIND_FORCE/3)return;
    const t=1-this.breezeTime/1.05,dir=Math.sign(this.wind);
    ctx.save();ctx.globalAlpha=Math.sin(t*Math.PI)*.22;ctx.strokeStyle='#d6f5ff';ctx.lineWidth=1.2;ctx.lineCap='round';
    for(let i=0;i<4;i++) {
      const x=(dir>0?-80:530)+dir*(t*520+i*35),y=220+i*98+Math.sin(this.breezeAge+i)*7;
      ctx.beginPath();ctx.moveTo(x-dir*45,y);ctx.quadraticCurveTo(x-dir*14,y-6,x,y);ctx.stroke();
    }
    ctx.restore();
  }
}

// Decorative only: meteor positions never enter collision or force calculations.
export class MeteorShower {
  constructor() {
    this.particles = Array.from({length:CONFIG.METEOR_COUNT},()=>({
      x:Math.random()*CONFIG.CANVAS_WIDTH,
      y:Math.random()*CONFIG.CANVAS_HEIGHT,
      length:8+Math.random()*7,
      speed:220+Math.random()*160
    }));
  }

  update(dt) {
    for (const star of this.particles) {
      star.y += star.speed*dt;
      star.x += star.speed*.22*dt;
      if (star.y > CONFIG.CANVAS_HEIGHT+20) {
        star.y = -20;
        star.x = Math.random()*CONFIG.CANVAS_WIDTH;
      }
      if (star.x > CONFIG.CANVAS_WIDTH+20) star.x = -20;
    }
  }

  render(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const star of this.particles) {
      const {x,y,length}=star;
      // Short pale tail and a tiny luminous star head, distinct from collectible stars.
      ctx.strokeStyle='rgba(210,229,255,.27)';ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(x-length*.22,y-length);ctx.lineTo(x,y);ctx.stroke();
      ctx.fillStyle='rgba(249,231,171,.10)';
      ctx.beginPath();ctx.arc(x,y,3.4,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff3c4';
      ctx.beginPath();ctx.moveTo(x,y-2);ctx.lineTo(x+.8,y-.6);ctx.lineTo(x+2,y);
      ctx.lineTo(x+.8,y+.6);ctx.lineTo(x,y+2);ctx.lineTo(x-.8,y+.6);
      ctx.lineTo(x-2,y);ctx.lineTo(x-.8,y-.6);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
}

export class HazardManager {
  constructor() {
    this.seagulls = [];
    this.whirlwinds = [];
    this.storm = new StormSystem();
    this.meteors = new MeteorShower();
    this.seagullTimer = CONFIG.SEAGULL_FIRST_DELAY;
    this.seagullWarning = null;
    this.feedbacks = [];
    this.impacts = new MeteorImpactSystem();
  }

  reset() {
    this.seagulls = [];
    this.whirlwinds = [];
    this.seagullTimer = CONFIG.SEAGULL_FIRST_DELAY;
    this.seagullWarning = null;
    this.feedbacks = [];
    this.storm = new StormSystem();
    this.meteors = new MeteorShower();
    this.impacts.reset();
  }

  setupLevel(level, topBlockY) {
    this.reset();
    if (level === 3) {
      this.whirlwinds.push(new Whirlwind(topBlockY - 110));
    }
  }

  update(dt, level, currentBlock, topBlockY, floor=0, cameraY=0, support=null) {
    const events = [];
    this.feedbacks = this.feedbacks.filter(effect => (effect.life -= dt) > 0);
    if (level === 1) return events;

    if (level === 2) {
      const early = floor < 8;
      if(this.seagullWarning) {
        this.seagullWarning.remaining=Math.max(0,this.seagullWarning.remaining-dt);
        if(this.seagullWarning.remaining===0) {
          this.seagulls.push(this.seagullWarning.bird);this.seagullWarning=null;
          this.seagullTimer=CONFIG.SEAGULL_SPAWN_INTERVAL+Math.random()*1.5;
        }
      } else {
        this.seagullTimer-=dt;
        if(this.seagullTimer<=0 && (!early || (!this.storm.pendingWind && this.storm.transitionTime<=0))) {
          const dir=Math.random()>.5?1:-1;
          const bird=new Seagull(topBlockY-80-Math.random()*60,dir);
          this.seagullWarning={bird,remaining:CONFIG.SEAGULL_WARNING_DURATION};
          events.push('seagullWarning');
        }
      }

      const previousBlock=currentBlock?.isFalling()?{x:currentBlock.x,y:currentBlock.y}:null;
      events.push(...this.storm.update(dt, currentBlock, {
        allowChange: !early || (!this.seagullWarning && this.seagulls.length===0)
      }));
      // Predict the same wind-driven fall used by Game.update, without moving
      // the real block vertically twice. Clip both actors at the landing time.
      const projectedBlock=previousBlock?Object.assign(Object.create(currentBlock),{
        x:currentBlock.x,y:currentBlock.y+currentBlock.dropSpeed*dt
      }):null;
      const contact={time:1};
      if(projectedBlock&&support)projectedBlock.clipToLanding(support,previousBlock,support.x,contact);

      for (let i = this.seagulls.length - 1; i >= 0; i--) {
        const bird = this.seagulls[i];
        const previousBounds=bird.bounds;
        bird.update(dt);

        if (projectedBlock && !bird.hasCollided) {
          const bounds=bird.bounds;
          const collisionBounds={};
          for(const edge of ['left','right','top','bottom']) {
            collisionBounds[edge]=previousBounds[edge]+(bounds[edge]-previousBounds[edge])*contact.time;
          }
          if (sweepsMovingBounds(projectedBlock,previousBlock,collisionBounds,previousBounds)) {
            bird.hasCollided = true;
            const deflectDir = bird.direction;
            currentBlock.applyDrift(deflectDir * CONFIG.SEAGULL_DEFLECTION);
            projectedBlock.x+=deflectDir * CONFIG.SEAGULL_DEFLECTION;
            this.feedbacks.push({x:currentBlock.x+currentBlock.width/2,
              y:currentBlock.y+currentBlock.height/2,direction:deflectDir,life:.6});
            if (this.feedbacks.length > 6) this.feedbacks.shift();
            events.push('seagull');
          }
        }

        if (bird.isOutOfScreen()) {
          this.seagulls.splice(i, 1);
        }
      }

    }

    if (level === 3) {
      for (const w of this.whirlwinds) {
        w.y = topBlockY - 100;
        w.update(dt);
        if (currentBlock) {
          const shift = w.applyForce(currentBlock, dt);
          // One quiet cue per falling block, not one cue per animation frame.
          if (shift && w.soundBlock !== currentBlock) {
            w.soundBlock = currentBlock;
            events.push('whirlwind');
          }
        }
      }
      this.meteors.update(dt);
      events.push(...this.impacts.update(dt,floor,topBlockY,cameraY));
    }
    return events;
  }

  render(ctx, camera, level) {
    if(level===2)this.storm.render(ctx);
    if (level === 3) {
      this.meteors.render(ctx);
      for (const w of this.whirlwinds) w.render(ctx, camera);
    }
  }

  renderFeedback(ctx, camera, level) {
    if (level === 3) {
      for (const w of this.whirlwinds) w.renderFeedback(ctx,camera);
      this.impacts.render(ctx,camera);
      return;
    }
    if (level !== 2) return;
    this.storm.renderWarning(ctx);
    if(this.seagullWarning) {
      const bird=this.seagullWarning.bird;
      drawWarningBanner(ctx,`HẢI ÂU SẮP TỚI\n${bird.direction<0?'← BAY SANG TRÁI':'BAY SANG PHẢI →'}`,682,'#ffe7a6');
      const x=bird.direction>0?24:CONFIG.CANVAS_WIDTH-24;
      const y=Math.max(290,Math.min(CONFIG.CANVAS_HEIGHT-40,bird.y-camera.y));
      ctx.save();ctx.strokeStyle='#ffe7a6';ctx.lineWidth=2.5;
      ctx.beginPath();ctx.moveTo(x-bird.direction*10,y-7);ctx.lineTo(x+bird.direction*2,y);
      ctx.lineTo(x-bird.direction*10,y+7);ctx.stroke();ctx.restore();
    }
    // Keep the small bird readable while it overlaps the block it just pushed.
    for (const bird of this.seagulls) bird.render(ctx,camera);
    for (const effect of this.feedbacks) {
      const alpha = Math.min(1,effect.life/.25);
      ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle='#ffe7a6';ctx.lineWidth=2;
      const y=effect.y-camera.y, radius=10+(1-effect.life/.6)*15;
      ctx.beginPath();ctx.arc(effect.x,y,radius,0,Math.PI*2);ctx.stroke();
      for (let i=0;i<5;i++) {
        const angle=i*Math.PI*2/5;
        ctx.beginPath();ctx.moveTo(effect.x+Math.cos(angle)*(radius+3),y+Math.sin(angle)*(radius+3));
        ctx.lineTo(effect.x+Math.cos(angle)*(radius+8),y+Math.sin(angle)*(radius+8));ctx.stroke();
      }
      ctx.restore();
      drawDirectionCue(ctx,effect.x,y,effect.direction,'HẢI ÂU ĐẨY','#ffe7a6',alpha);
    }
  }
}

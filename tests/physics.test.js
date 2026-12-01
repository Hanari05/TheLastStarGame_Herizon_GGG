import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { Block } from '../js/block.js';
import { Camera } from '../js/camera.js';
import { MemoryStar, StarManager } from '../js/stars.js';
import { ItemManager, FloatingItem } from '../js/items.js';
import { Seagull, Whirlwind, StormSystem, MeteorShower, HazardManager } from '../js/hazards.js';
import { ASSETS, assetLoader } from '../js/assets.js';
import { ParallaxBackground } from '../js/background.js';
import { environment } from './helpers.js';
import { MeteorImpactSystem } from '../js/meteor-impact.js';

describe('physics', () => {
let env;
beforeEach(() => { env = environment(); });
afterEach(() => env.restore());
function star(x, y) { const result = new MemoryStar(y, 1); result.x = x; result.pulse = 0; result.previousY = y; return result; }

test('every centered configured width pair can earn the full ten points', () => {
  for (const level of Object.values(CONFIG.LEVELS)) for (const a of level.blockVariations) for (const b of level.blockVariations) {
    const base = new Block(225 - a.width / 2, 500, a.width, a.height, a.color, true);
    const falling = new Block(225, 0, b.width, b.height, b.color);
    falling.x = 225 - b.width / 2;
    falling.y = 500 - b.height;
    falling.drop();
    const result = falling.checkLanding(base);
    assert.equal(result.score, 10, `${a.width} -> ${b.width}`);
    assert.equal(result.ratio, 1);
  }
});

test('normalized scoring preserves the minimum physical support requirement', () => {
  const base = new Block(215, 500, 20, 40, 'grey', true);
  const block = new Block(225, 0, 140, 40, 'blue');
  block.y = 460;
  block.drop();
  assert.equal(block.checkLanding(base).success, false);
});

test('poor alignment still receives fewer points and a complete miss fails', () => {
  const base = new Block(150, 500, 150, 40, 'grey', true);
  for (const [x, score] of [[157.5, 10], [180, 8], [210, 6], [240, 4], [262.5, 2], [270, 0]]) {
    const block = new Block(225, 0, 150, 40, 'blue');
    block.x = x; block.y = 460; block.drop();
    assert.equal(block.checkLanding(base).score, score, `x=${x}`);
  }
});

for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.1]) {
  test(`stars are collected along the full falling path at dt=${dt}`, () => {
    const stars = new StarManager(); stars.stars = [star(225, 532)];
    const block = new Block(225, 0, 120, 40, 'blue');
    block.y = 460; block.drop();
    while (block.y < 700) {
      const previous = { x: block.x, y: block.y };
      stars.update(dt); block.update(dt); stars.checkCollision(block, previous);
    }
    assert.equal(stars.collectedCount, 1);
    assert.equal(stars.checkCollision(block), 0);
  });
}

test('one delayed frame can collect multiple stars without missing any', () => {
  const manager = new StarManager(); manager.stars = [star(225, 500), star(225, 520), star(225, 540)];
  const block = new Block(225, 0, 120, 40, 'blue'); block.y = 460; block.drop();
  const previous = { x: block.x, y: block.y }; block.update(.1);
  assert.equal(manager.checkCollision(block, previous), 3);
  assert.equal(manager.collectedCount, 3);
});

test('sweeping does not award stars outside a diagonal trajectory', () => {
  const manager = new StarManager(); manager.stars = [star(120, 10)];
  const block = { x: 100, y: 100, width: 10, height: 10 };
  assert.equal(manager.checkCollision(block, { x: 0, y: 0 }), 0);
});

test('the visible star radius and bobbing position are used for collision', () => {
  const manager = new StarManager(); const s = star(170, 530); s.pulse = Math.PI / 2; s.previousY = s.renderY; manager.stars = [s];
  assert.equal(manager.checkCollision({ x: 180, y: 530, width: 100, height: 40 }), 1);
});

test('background always repaints and covers the viewport at any camera position', () => {
  const img = assetLoader.getImage(ASSETS.BACKGROUNDS.map1); img.isLoaded = true;
  const background = new ParallaxBackground();
  for (const y of [300, 0, -300, -5000]) {
    env.calls.length = 0; background.render(env.ctx, { y }, 1, 10);
    assert.deepEqual(env.calls[0], ['fillRect', 0, 0, 450, 800]);
    const draw = env.calls.find(call => call[0] === 'drawImage');
    assert.ok(draw[3] <= 0);
    assert.ok(draw[3] + draw[5] >= 800);
    assert.ok(draw[4] >= 450);
  }
  img.isLoaded = false; env.calls.length = 0; background.render(env.ctx, { y: -300 }, 2, 10);
  assert.deepEqual(env.calls[0], ['fillRect', 0, 0, 450, 800]);
});

test('camera follows the same trajectory after one second at 30 and 144 FPS', () => {
  const a = new Camera(), b = new Camera();
  for (let n = 0; n < 30; n++) a.update(0, 1 / 30);
  for (let n = 0; n < 144; n++) b.update(0, 1 / 144);
  assert.ok(Math.abs(a.y - b.y) < 1e-8);
});

test('wind affects falling blocks and leaves swinging blocks on their arc', () => {
  const storm = new StormSystem(); storm.wind = 100; storm.windTarget = 100; storm.windTimer = 10;
  const block = new Block(225, 0, 120, 40, 'blue');
  const start = block.x; storm.update(1 / 60, block); assert.equal(block.x, start);
  block.drop(); storm.update(1 / 60, block); assert.ok(block.x > start);
});

test('memory stars stay on a reachable supported drop even when the tower leans toward an edge', t => {
  for(const random of [0,.999]) {
    t.mock.method(Math,'random',()=>random);
    for(const [level,config] of Object.entries(CONFIG.LEVELS))for(const variant of config.blockVariations)for(const x of [25,150,285]) {
      const src=ASSETS.BLOCKS[`map${level}`],support=new Block(x,500,120,Block.heightForAsset(120,src,40),'blue',true,src);
      const block=new Block(225,0,variant.width,Block.heightForAsset(variant.width,src,40),'blue',false,src);
      block.setSuspension(support.y,0);
      const stars=new StarManager();stars.setupLevel(config);stars.spawnForFloor(config.starMilestones[0],support.y,{support,block});
      const reach=block.ropeLength*Math.sin(block.maxAngle),anchor=block.width*(block.assetBounds?.anchorX??.5);
      const left=Math.max(Math.max(1,225-reach-anchor),Math.min(Math.min(449-block.width,225+reach-anchor),x+(120-block.width)/2));
      const star=stars.stars[0];assert.ok(star.x>left&&star.x<left+block.width);
      block.x=left;block.y=star.y-block.height-30;block.drop();
      for(let i=0;i<15&&block.isFalling();i++) {
        const previous={x:block.x,y:block.y};stars.update(.02);block.update(.02);block.clipToLanding(support,previous);
        stars.checkCollision(block,previous);block.checkLanding(support);
      }
      assert.equal(stars.collectedCount,1);assert.equal(block.state,'LANDED');
    }
  }
});

test('fast falls cannot tunnel through a bird, and birds below the landing surface do not collide', () => {
  for(const fps of [10,30,60,144]) {
    const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');block.x=170;block.y=300;block.drop();
    hazards.seagullTimer=10;hazards.storm.windTimer=10;
    const bird=new Seagull(375);bird.x=230;bird.speed=0;hazards.seagulls=[bird];
    for(let i=0;i<fps/2;i++){hazards.update(1/fps,2,block,600);block.update(1/fps);}
    assert.equal(bird.hasCollided,true);assert.equal(block.x,205);
  }
  const hazards=new HazardManager(),support=new Block(150,380,150,40,'blue',true),block=new Block(225,0,120,40,'blue');
  block.x=170;block.y=300;block.drop();hazards.seagullTimer=10;hazards.storm.windTimer=10;
  const buried=new Seagull(430);buried.x=230;buried.speed=0;hazards.seagulls=[buried];
  hazards.update(.1,2,block,support.y,0,0,support);assert.equal(buried.hasCollided,false);
});

test('wind streaks are sparse and only appear at medium/strong wind without changing drift', () => {
  const wind=new StormSystem();wind.wind=20;wind.windTarget=20;wind.windTimer=10;wind.breezeCooldown=0;
  wind.update(.1,null);assert.equal(wind.breezeTime,0);
  wind.wind=80;wind.windTarget=80;wind.update(.1,null);assert.ok(wind.breezeTime>0);
  const force=wind.wind;env.calls.length=0;wind.render(env.ctx);
  assert.equal(env.calls.filter(call=>call[0]==='quadraticCurveTo').length,4);assert.equal(wind.wind,force);
  wind.update(1.1,null);assert.equal(wind.breezeTime,0);assert.ok(wind.breezeCooldown>0);
  wind.update(.1,null);assert.equal(wind.breezeTime,0);
  wind.wind=0;wind.windTarget=0;wind.breezeTime=.5;wind.update(.1,null);assert.equal(wind.breezeTime,0);
});

test('large meteors unlock at floor six, warn before impact and use a bounded five-to-ten-second interval', t => {
  t.mock.method(Math,'random',()=>0);
  const impact=new MeteorImpactSystem();
  assert.deepEqual(impact.update(100,5,500),[]);assert.equal(impact.untilNext,null);
  assert.deepEqual(impact.update(0,6,500),[]);assert.equal(impact.untilNext,5);
  assert.deepEqual(impact.update(5.01,6,500),['meteorWarning']);assert.equal(impact.phase,'warning');
  assert.equal(impact.intensity,0);assert.equal(impact.untilNext,5);
  assert.deepEqual(impact.update(1.01,6,500,-200),[]);assert.equal(impact.phase,'falling');
  assert.equal(impact.startY,-260);
  assert.deepEqual(impact.update(.81,6,500,-200),['meteorImpact']);assert.equal(impact.phase,'shock');
  assert.deepEqual(impact.update(.1,6,500),[]);assert.ok(impact.intensity>0&&impact.intensity<=1);
  impact.update(2.5,6,500);assert.equal(impact.intensity,0);assert.equal(impact.phase,'idle');
  impact.reset();t.mock.method(Math,'random',()=>.999999);
  impact.update(0,6,500);assert.ok(impact.untilNext<10&&impact.untilNext>9.99);
});

test('meteor disturbance increases hanging motion within safe edges and never shifts an already falling block', () => {
  const a=new Block(225,0,120,40,'blue'),b=new Block(225,0,120,40,'blue');
  a.setSuspension(600,0);b.setSuspension(600,0);b.disturbance=1;
  a.update(.1);b.update(.1);assert.ok(b.swingTimer>a.swingTimer);
  for(let i=0;i<500;i++){b.update(.016);assert.ok(b.x>=11&&b.x+b.width<=439);}
  b.drop();const x=b.x;b.update(.1);assert.equal(b.x,x);
});

for (const fps of [30,60,144]) test(`successive meteor impacts grow by 25 percent up to a bounded cap at ${fps} FPS`, t => {
  t.mock.method(Math,'random',()=>0);
  const impact=new MeteorImpactSystem(),peaks=[];
  for(let hit=1;hit<=10;hit++) {
    impact.untilNext=0;
    let events=impact.update(1/fps,6,500),peak=0,towerPeak=0;
    assert.deepEqual(events,['meteorWarning']);assert.equal(impact.impactCount,hit-1);
    let impacts=0;
    for(let frame=0;frame<fps*5;frame++) {
      events=impact.update(1/fps,6,500);impacts+=events.filter(e=>e==='meteorImpact').length;
      peak=Math.max(peak,impact.intensity);towerPeak=Math.max(towerPeak,Math.abs(impact.towerOffset));
      if(impact.phase==='idle')break;
    }
    assert.equal(impacts,1);assert.equal(impact.impactCount,hit);
    assert.equal(impact.strength,Math.min(2.5,1+(hit-1)*.25));
    assert.ok(towerPeak>0&&towerPeak<=7.5);assert.equal(impact.intensity,0);assert.equal(impact.towerOffset,0);
    peaks.push(peak);
  }
  for(let n=1;n<7;n++)assert.ok(peaks[n]>peaks[n-1]);
  assert.ok(Math.abs(peaks[6]-peaks[9])<1e-10);
  impact.reset();assert.equal(impact.impactCount,0);assert.equal(impact.strength,1);assert.equal(impact.towerOffset,0);
});

test('landing tracks a moving support and preserves contact and score after the rest of its sway', () => {
  const support=new Block(154,500,120,40,'blue',true);
  const block=new Block(225,0,120,40,'blue');block.drop();
  block.x=153;block.y=470;
  assert.equal(block.clipToLanding(support,{x:150,y:450},150),true);
  const result=block.checkLanding(support);
  assert.equal(result.success,true);assert.equal(result.score,10);
  assert.equal(block.x,support.x);assert.equal(block.y,block.getLandingY(support));
  const offset=new Block(225,0,120,40,'blue');offset.drop();offset.x=190;offset.y=470;
  assert.equal(offset.clipToLanding(support,{x:190,y:450},150),true);
  const partial=offset.checkLanding(support);
  assert.equal(partial.score,6);assert.ok(Math.abs(offset.x-192)<1e-5);
  assert.equal(offset.y,offset.getLandingY(support));
});

test('maximum meteor disturbance increases rope motion without crossing the edges for every map 3 block', () => {
  for (const variant of CONFIG.LEVELS[3].blockVariations) {
    const calm=new Block(225,0,variant.width,variant.height,'blue');
    const strong=new Block(225,0,variant.width,variant.height,'blue');
    calm.setSuspension(600,0);strong.setSuspension(600,0);strong.disturbance=CONFIG.METEOR_IMPACT.maxStrength;
    for(let i=0;i<1500;i++) {
      calm.update(1/60);strong.update(1/60);
      assert.ok(strong.x>=11&&strong.x+strong.width<=439);
    }
    assert.ok(strong.swingTimer>calm.swingTimer);
    strong.drop();const x=strong.x;strong.update(.1);assert.equal(strong.x,x);
  }
});

test('wind indicator reports both directions and three strengths without a false direction near zero', () => {
  const storm=new StormSystem();
  for (const [wind,text] of [[0,'↔ GIÓ NHẸ'],[-1,'↔ GIÓ NHẸ'],[-20,'← GIÓ NHẸ'],[20,'→ GIÓ NHẸ'],[-80,'← GIÓ VỪA'],[80,'→ GIÓ VỪA'],[-136,'← GIÓ MẠNH'],[160,'→ GIÓ MẠNH']]) {
    storm.wind=wind;assert.equal(storm.indicator.text,text);
  }
  storm.wind=-136;assert.match(storm.indicator.description,/mạnh.*trái/);
  storm.wind=80;assert.match(storm.indicator.description,/vừa.*phải/);
});

test('whirlwind only pulls nearby falling blocks and storm state resets', () => {
  const wind = new Whirlwind(600); const block = new Block(225, 0, 120, 40, 'blue');
  block.x = 145; block.y = -10000; block.drop(); wind.applyForce(block, 1 / 60); assert.equal(block.x, 145);
  block.y = 580; wind.applyForce(block, 1 / 60); assert.ok(block.x > 145);
  const hazards = new HazardManager(); hazards.storm.wind = 123; hazards.setupLevel(3, 740);
  assert.equal(hazards.storm.wind, 0); assert.equal(hazards.storm.windTimer, 0);
});

test('seagull feedback keeps the original 35px push, collider and one collision per bird', () => {
  for (const direction of [-1,1]) {
    const hazards=new HazardManager();hazards.seagullTimer=10;
    const block=new Block(225,0,120,40,'blue');block.x=170;block.y=400;
    const bird=new Seagull(420,direction);bird.x=230;hazards.seagulls=[bird];
    assert.equal(bird.width,36);assert.equal(bird.height,18);
    assert.deepEqual(hazards.update(0,2,block,700),[]);assert.equal(block.x,170);
    block.drop();assert.deepEqual(hazards.update(0,2,block,700),['seagull']);
    assert.equal(block.x,170+direction*35);assert.equal(hazards.feedbacks.length,1);
    assert.deepEqual(hazards.update(0,2,block,700),[]);assert.equal(block.x,170+direction*35);
    hazards.render(env.ctx,{y:0,isVisible:()=>true},2);
    hazards.renderFeedback(env.ctx,{y:0,isVisible:()=>true},2);
    assert.equal(block.x,170+direction*35); // Rendering cannot apply an extra push.
    hazards.update(.7,2,block,700);assert.equal(hazards.feedbacks.length,0);
  }
});

test('map 3 celestial attraction preserves fall-only force and radius, with only one sound event per block', () => {
  for (const direction of [-1,1]) {
    const hazards=new HazardManager();hazards.setupLevel(3,600);hazards.seagullTimer=10;
    const wind=hazards.whirlwinds[0];wind.x=225;wind.speed=0;
    const block=new Block(225,0,120,40,'blue');block.x=225-direction*30-60;block.y=480;
    const initial=block.x,dt=1/60;
    assert.deepEqual(hazards.update(dt,3,block,600),[]);assert.equal(block.x,initial);
    block.drop();assert.deepEqual(hazards.update(dt,3,block,600),['whirlwind']);
    assert.ok(Math.abs(block.x-initial-direction*95*(1-30/90)*dt)<1e-10);
    assert.equal(wind.pulling,true);assert.ok(wind.feedbackTime>0);
    for(let i=0;i<5;i++) assert.deepEqual(hazards.update(dt,3,block,600),[]);
    block.x=225+90-60; // Center exactly on boundary: no force.
    assert.deepEqual(hazards.update(dt,3,block,600),[]);assert.equal(block.x,255);
    assert.equal(wind.pulling,false);
    block.x=225-direction*30-60;assert.deepEqual(hazards.update(dt,3,block,600),[]);
    const next=new Block(225,0,120,40,'blue');next.x=initial;next.y=480;next.drop();
    assert.deepEqual(hazards.update(dt,3,next,600),['whirlwind']);
    hazards.reset();assert.equal(hazards.feedbacks.length,0);assert.equal(hazards.whirlwinds.length,0);
  }
});

test('map 2 has birds and wind, while map 3 has attraction and decorative meteors only', () => {
  const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');
  block.drop();hazards.setupLevel(2,600);hazards.seagullTimer=10;
  assert.equal(hazards.whirlwinds.length,0);
  Object.assign(hazards.storm,{wind:-100,windTarget:-100,windTimer:10});
  let x=block.x;const meteorY=hazards.meteors.particles[0].y;
  hazards.update(.1,2,block,600);assert.equal(block.x,x-10);
  assert.equal(hazards.meteors.particles[0].y,meteorY);
  hazards.setupLevel(3,600);assert.equal(hazards.whirlwinds.length,1);
  Object.assign(hazards.storm,{wind:160,windTarget:160,windTimer:10});
  block.y=-5000;x=block.x;
  hazards.update(.1,3,block,600);assert.equal(block.x,x); // No map 3 global wind.
  assert.equal(hazards.seagulls.length,0);
  env.calls.length=0;hazards.renderFeedback(env.ctx,{y:0,isVisible:()=>true},3);
  const field=hazards.whirlwinds[0];field.feedbackTime=.3;field.feedbackX=225;field.feedbackY=500;field.pullDirection=1;
  hazards.renderFeedback(env.ctx,{y:0,isVisible:()=>true},3);
  assert.ok(env.calls.some(call=>call[0]==='fillText'&&call[1].includes('LỰC HÚT')));
});

test('tiny meteors fall diagonally, wrap safely and render star heads without touching physics', () => {
  const shower=new MeteorShower();assert.equal(shower.particles.length,CONFIG.METEOR_COUNT);
  const star=shower.particles[0];Object.assign(star,{x:100,y:100,speed:300});
  shower.update(.1);assert.equal(star.y,130);assert.equal(star.x,106.6);
  Object.assign(star,{x:500,y:900});shower.update(0);
  assert.equal(star.y,-20);assert.ok(star.x>=0&&star.x<=CONFIG.CANVAS_WIDTH);
  env.calls.length=0;shower.render(env.ctx);
  assert.equal(env.calls.filter(call=>call[0]==='closePath').length,CONFIG.METEOR_COUNT);
  assert.equal(env.calls.filter(call=>call[0]==='arc').length,CONFIG.METEOR_COUNT);
});

test('changing item selection consumes only the item actually used', () => {
  const manager = new ItemManager(); manager.selectType('green'); manager.selectType('neon');
  assert.deepEqual(manager.inventory, { green: 1, neon: 1 });
  assert.equal(manager.consumeNextType(), 'neon');
  assert.deepEqual(manager.inventory, { green: 1, neon: 0 });
  assert.equal(manager.consumeNextType(), 'normal');
  manager.selectType('green'); manager.selectType('normal'); manager.consumeNextType();
  assert.equal(manager.inventory.green, 1);
});

test('item spawning is once per milestone and item pickup also uses swept collision', () => {
  const manager = new ItemManager(); manager.spawnItemIfEligible(3, 700); manager.spawnItemIfEligible(3, 700);
  assert.equal(manager.floatingItems.length, 1);
  const item = new FloatingItem(225, 532, 'green'); item.bobAngle = 0; item.previousY = 532;
  manager.floatingItems = [item];
  assert.equal(manager.checkBlockCollision({ x: 165, y: 558, width: 120, height: 40 }, { x: 165, y: 460 }), 'green');
  assert.equal(manager.inventory.green, 2);
  manager.reset(); manager.spawnItemIfEligible(3, 700); assert.equal(manager.floatingItems.length, 1);
});
});

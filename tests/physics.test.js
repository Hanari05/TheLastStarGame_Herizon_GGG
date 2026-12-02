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

test('missed memories return on later drops without duplicating milestones or collected memories', () => {
  const manager=new StarManager();manager.setupLevel(CONFIG.LEVELS[1]);
  const support=new Block(150,500,150,40,'grey',true),block=new Block(225,0,120,40,'blue');
  block.setSuspension(support.y,0);
  manager.spawnForFloor(4,500,{support,block});const first=manager.stars[0];
  const previousY=first.y;
  assert.equal(manager.spawnForFloor(5,420,{support,block}).recovered,true);
  assert.equal(manager.stars[0],first);assert.ok(first.y<previousY);
  assert.equal(first.previousY,first.renderY);
  manager.spawnForFloor(9,300,{support,block});
  assert.equal(manager.stars.length,2);assert.notEqual(manager.stars[0].y,manager.stars[1].y);
  assert.equal(new Set(manager.stars.map(s=>s.index)).size,2);
  first.collected=true;manager.collectedCount=1;const held=first.y;
  manager.spawnForFloor(9,300,{support,block});manager.spawnForFloor(10,200,{support,block});
  assert.equal(manager.stars.length,2);assert.equal(first.y,held);assert.equal(manager.collectedCount,1);
});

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

test('map 2 scenery ascends smoothly by floor, covers the viewport and never draws a memory painting', () => {
  const image=assetLoader.getImage(ASSETS.BACKGROUNDS.map2);
  image.isLoaded=true;image.naturalWidth=724;image.naturalHeight=2172;
  const background=new ParallaxBackground(),positions=[];
  for(const floor of [0,9,19]){
    background.update(10,2,floor);env.calls.length=0;
    background.render(env.ctx,{y:-floor*70},2,floor);
    const images=env.calls.filter(call=>call[0]==='drawImage');
    assert.equal(images.length,1);assert.equal(images[0][1],image);
    const [, ,x,y,w,h]=images[0];assert.ok(x<=0&&y<=0&&x+w>=450&&y+h>=800);
    positions.push(y);
  }
  assert.ok(positions[0]<positions[1]&&positions[1]<positions[2]);
  background.reset();assert.equal(background.ascentProgress,0);
  background.update(100,1,19);assert.equal(background.ascentProgress,0);
  const a=new ParallaxBackground(),b=new ParallaxBackground();
  for(let n=0;n<30;n++)a.update(1/30,2,10);
  for(let n=0;n<144;n++)b.update(1/144,2,10);
  assert.ok(Math.abs(a.ascentProgress-b.ascentProgress)<1e-10);
});

test('map 3 scenery approaches outer space through the whole climb without moving the foundation', () => {
  const image=assetLoader.getImage(ASSETS.BACKGROUNDS.map3);
  image.isLoaded=true;image.naturalWidth=724;image.naturalHeight=2172;
  const background=new ParallaxBackground(),positions=[];
  for(const floor of [0,14,29]){
    background.update(10,3,floor);env.calls.length=0;
    background.render(env.ctx,{y:-floor*70},3,floor);
    const draw=env.calls.find(call=>call[0]==='drawImage');
    assert.equal(draw[1],image);assert.ok(draw[3]<=0&&draw[3]+draw[5]>=800);
    positions.push(draw[3]);
  }
  assert.ok(positions[0]<positions[1]&&positions[1]<positions[2]);
  assert.ok(Math.abs(positions[2])<1e-8);
  background.reset();assert.equal(background.ascentProgress,0);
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

for(const fps of [10,30,60,144]) test(`birds use the block's complete wind-driven path without missed or ghost hits at ${fps} FPS`,()=>{
  const dt=1/fps,dx=160*dt,dy=CONFIG.DROP_SPEED*dt;
  for(const side of [-1,1])for(const hit of [false,true]) {
    const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');
    hazards.seagullTimer=10;hazards.storm.windTimer=10;
    const wind=(hit?side:-side)*160;
    hazards.storm.wind=wind;hazards.storm.windTarget=wind;
    block.x=170;block.y=300;block.drop();
    const bird=new Seagull(hit?300+.8*dy-9:340+.8*dy+9,-side);bird.speed=0;
    bird.x=side>0?(hit?290+.75*dx+18:290-.2*dx+18):(hit?170-.75*dx-18:170+.2*dx-18);
    hazards.seagulls=[bird];
    const events=hazards.update(dt,2,block,600);
    assert.equal(bird.hasCollided,hit,`side ${side}, expected hit ${hit}`);
    assert.deepEqual(events,hit?['seagull']:[]);
    assert.ok(Math.abs(block.x-(170+wind*dt+(hit?-side*CONFIG.SEAGULL_DEFLECTION:0)))<1e-8);
  }
});

test('birds crossing after landing cannot hit a block that already reached its support',()=>{
  for(const [birdX,hit] of [[323,false],[312,true]]) {
    const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');
    const support=new Block(150,380,150,40,'blue',true);
    hazards.seagullTimer=10;hazards.storm.windTimer=10;
    hazards.storm.wind=40;hazards.storm.windTarget=40;
    block.x=170;block.y=300;block.drop();
    const bird=new Seagull(365,-1);bird.x=birdX;bird.speed=-200;hazards.seagulls=[bird];
    assert.deepEqual(hazards.update(.1,2,block,support.y,0,0,support),hit?['seagull']:[]);
    assert.equal(bird.hasCollided,hit);
  }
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

for(const fps of [30,60,144]) test(`wind changes are warned once for 1.2 seconds and never reverse a block mid-fall at ${fps} FPS`,t=>{
  t.mock.method(Math,'random',()=>.999);
  const wind=new StormSystem(),block=new Block(225,0,120,40,'blue');
  Object.assign(wind,{wind:-80,windTarget:-80,windTimer:0});
  assert.deepEqual(wind.update(0,block),['windWarning']);
  assert.ok(wind.pendingWind.target>150);assert.equal(wind.wind,-80);
  env.calls.length=0;wind.renderWarning(env.ctx);
  assert.ok(env.calls.some(call=>call[0]==='fillText'&&call[1]==='GIÓ SẮP ĐỔI'));
  assert.ok(env.calls.some(call=>call[0]==='fillText'&&call[1]==='→ GIÓ MẠNH'));
  for(let n=0;n<Math.floor(1.2*fps)-1;n++) {
    assert.deepEqual(wind.update(1/fps,block),[]);assert.equal(wind.wind,-80);
    assert.ok(wind.pendingWind.remaining>0);
  }
  block.drop();const x=block.x;
  assert.deepEqual(wind.update(.2,block),[]);assert.equal(wind.pendingWind.remaining,0);
  assert.equal(wind.wind,-80);assert.equal(wind.windTarget,-80);assert.ok(Math.abs(block.x-x+16)<1e-9);
  wind.update(.1,block);assert.equal(wind.wind,-80);
  block.state='SWINGING';assert.deepEqual(wind.update(.05,block),[]);
  assert.equal(wind.pendingWind,null);assert.ok(wind.windTarget>150);assert.ok(wind.wind>-80);
  assert.ok(wind.windTimer>=4&&wind.windTimer<=6);
});

for(const fps of [30,60,144]) test(`seagulls are announced at the correct edge before spawning at ${fps} FPS`,t=>{
  for(const random of [.001,.999]) {
    t.mock.method(Math,'random',()=>random);
    const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');
    hazards.setupLevel(2,600);assert.equal(hazards.seagullTimer,3);
    hazards.seagullTimer=0;hazards.storm.windTimer=10;
    assert.deepEqual(hazards.update(0,2,block,600),['seagullWarning']);
    const planned=hazards.seagullWarning.bird;
    assert.equal(hazards.seagulls.length,0);assert.equal(planned.direction,random<.5?-1:1);
    env.calls.length=0;hazards.renderFeedback(env.ctx,{y:0,isVisible:()=>true},2);
    assert.ok(env.calls.some(call=>call[0]==='fillText'&&call[1]==='HẢI ÂU SẮP TỚI'));
    assert.ok(env.calls.some(call=>call[0]==='fillText'&&call[1].includes(planned.direction<0?'SANG TRÁI':'SANG PHẢI')));
    for(let n=0;n<Math.floor(1.2*fps)-1;n++) {
      assert.deepEqual(hazards.update(1/fps,2,block,600),[]);assert.equal(hazards.seagulls.length,0);
    }
    assert.deepEqual(hazards.update(.05,2,block,600),[]);
    assert.equal(hazards.seagullWarning,null);assert.equal(hazards.seagulls.length,1);
    assert.equal(hazards.seagulls[0],planned);assert.equal(planned.hasCollided,false);
    assert.ok(hazards.seagullTimer>=5&&hazards.seagullTimer<=6.5);
    hazards.reset();assert.equal(hazards.seagullWarning,null);assert.equal(hazards.storm.pendingWind,null);
  }
});

test('large meteors unlock at floor six and leave eight to twelve calm seconds between shocks', t => {
  t.mock.method(Math,'random',()=>0);
  const impact=new MeteorImpactSystem();
  assert.deepEqual(impact.update(100,5,500),[]);assert.equal(impact.untilNext,null);
  assert.deepEqual(impact.update(0,6,500),[]);assert.equal(impact.untilNext,8);
  assert.deepEqual(impact.update(8.01,6,500),['meteorWarning']);assert.equal(impact.phase,'warning');
  assert.equal(impact.intensity,0);
  assert.deepEqual(impact.update(1.79,6,500,-200),[]);assert.equal(impact.phase,'warning');
  assert.deepEqual(impact.update(.02,6,500,-200),[]);assert.equal(impact.phase,'falling');
  assert.equal(impact.startY,-260);
  assert.deepEqual(impact.update(1.01,6,500,-200),['meteorImpact']);assert.equal(impact.phase,'shock');
  assert.deepEqual(impact.update(.1,6,500),[]);assert.ok(impact.intensity>0&&impact.intensity<=1);
  impact.update(2.5,6,500);assert.equal(impact.intensity,0);assert.equal(impact.phase,'idle');
  assert.equal(impact.untilNext,8);
  impact.update(7.9,6,500);assert.equal(impact.phase,'idle');
  assert.deepEqual(impact.update(.11,6,500),['meteorWarning']);
  impact.reset();t.mock.method(Math,'random',()=>.999999);
  impact.update(0,6,500);assert.ok(impact.untilNext<12&&impact.untilNext>11.99);
});

test('meteor disturbance increases hanging motion within safe edges and never shifts an already falling block', () => {
  const a=new Block(225,0,120,40,'blue'),b=new Block(225,0,120,40,'blue');
  a.setSuspension(600,0);b.setSuspension(600,0);b.disturbance=1;
  a.update(.1);b.update(.1);assert.ok(b.swingTimer>a.swingTimer);
  for(let i=0;i<500;i++){b.update(.016);assert.ok(b.x>=11&&b.x+b.width<=439);}
  b.drop();const x=b.x;b.update(.1);assert.equal(b.x,x);
});

for (const fps of [30,60,144]) test(`meteor strength follows four-floor bands and is locked at warning time at ${fps} FPS`, t => {
  t.mock.method(Math,'random',()=>0);
  const impact=new MeteorImpactSystem(),peaks=[];
  for(let hit=1;hit<=10;hit++) {
    const floor=[6,6,9,10,14,18,22,26,30,40][hit-1];
    impact.untilNext=0;
    let events=impact.update(1/fps,floor,500),peak=0,towerPeak=0;
    assert.deepEqual(events,['meteorWarning']);assert.equal(impact.impactCount,hit-1);
    let impacts=0;
    for(let frame=0;frame<fps*6;frame++) {
      events=impact.update(1/fps,50,500);impacts+=events.filter(e=>e==='meteorImpact').length;
      peak=Math.max(peak,impact.intensity);towerPeak=Math.max(towerPeak,Math.abs(impact.towerOffset));
      if(impact.phase==='idle')break;
    }
    assert.equal(impacts,1);assert.equal(impact.impactCount,hit);
    assert.equal(impact.strength,Math.min(1.8,1+Math.floor((floor-6)/4)*.12));
    assert.ok(towerPeak>0&&towerPeak<=5.4);assert.equal(impact.intensity,0);assert.equal(impact.towerOffset,0);
    peaks.push(peak);
  }
  assert.equal(peaks[0],peaks[1]);assert.equal(peaks[1],peaks[2]);
  for(let n=3;n<10;n++)assert.ok(peaks[n]>peaks[n-1]);
  impact.reset();assert.equal(impact.impactCount,0);assert.equal(impact.strength,1);assert.equal(impact.towerOffset,0);
});

test('early map 2 separates bird and wind-change warnings while later floors permit combined pressure', t => {
  t.mock.method(Math,'random',()=>.99);
  const hazards=new HazardManager(),block=new Block(225,0,120,40,'blue');
  hazards.setupLevel(2,600);hazards.seagullTimer=0;hazards.storm.windTimer=0;
  assert.deepEqual(hazards.update(.01,2,block,600,0),['seagullWarning']);
  assert.equal(hazards.storm.pendingWind,null);
  hazards.update(1.3,2,block,600,0);assert.equal(hazards.seagulls.length,1);
  assert.equal(hazards.storm.pendingWind,null);
  hazards.seagulls=[];hazards.seagullTimer=10;
  assert.deepEqual(hazards.update(.01,2,block,600,0),['windWarning']);
  hazards.seagullTimer=0;hazards.update(.1,2,block,600,0);
  assert.equal(hazards.seagullWarning,null);
  hazards.update(1.2,2,block,600,0);hazards.update(.1,2,block,600,0);
  assert.equal(hazards.seagullWarning,null);
  hazards.update(.8,2,block,600,0);
  assert.ok(hazards.update(.01,2,block,600,0).includes('seagullWarning'));
  hazards.reset();hazards.seagullTimer=0;hazards.storm.windTimer=0;
  assert.deepEqual(hazards.update(.01,2,block,600,8),['seagullWarning','windWarning']);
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
  assert.equal(hazards.storm.wind, 0); assert.equal(hazards.storm.windTimer, 2);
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

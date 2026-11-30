import { CONFIG } from './config.js';

// Fixed marks keep the ground stable across frames and consume no gameplay RNG.
const craters = [[38,36,20,9],[113,67,31,15],[207,28,13,7],[319,60,38,18],
  [410,32,16,8],[57,127,34,17],[183,137,22,11],[255,103,14,7],
  [363,150,32,15],[430,108,13,6],[277,181,28,14],[120,198,16,8]];

export function renderMoonSurface(ctx, top) {
  if (top >= CONFIG.CANVAS_HEIGHT) return;
  ctx.save();ctx.translate(0,top);
  ctx.beginPath();ctx.moveTo(0,14);ctx.quadraticCurveTo(0,0,18,0);
  ctx.lineTo(432,0);ctx.quadraticCurveTo(450,0,450,14);
  ctx.lineTo(450,CONFIG.CANVAS_HEIGHT-top);ctx.lineTo(0,CONFIG.CANVAS_HEIGHT-top);ctx.closePath();ctx.clip();
  const ground=ctx.createLinearGradient(0,0,0,210);
  ground.addColorStop(0,'#e7dcb5');ground.addColorStop(.45,'#c7bea3');ground.addColorStop(1,'#aaa38f');
  ctx.fillStyle=ground;ctx.fillRect(0,0,450,CONFIG.CANVAS_HEIGHT-top);
  for(let i=0;i<26;i++) {
    const x=(i*137+31)%470,y=(i*73+19)%230;
    ctx.fillStyle=i%2?'rgba(104,101,125,.075)':'rgba(255,243,199,.13)';
    ctx.beginPath();ctx.ellipse(x,y,28+(i%5)*11,10+(i%3)*9,i*.7,0,Math.PI*2);ctx.fill();
  }
  for(const [x,y,rx,ry] of craters) {
    ctx.fillStyle='rgba(248,237,198,.45)';ctx.beginPath();ctx.ellipse(x,y+2,rx+3,ry+2,0,0,Math.PI*2);ctx.fill();
    const shade=ctx.createLinearGradient(x,y-ry,x,y+ry);
    shade.addColorStop(0,'#77778b');shade.addColorStop(.45,'#93919c');shade.addColorStop(1,'#b5afa0');
    ctx.fillStyle=shade;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='rgba(102,100,122,.22)';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,Math.PI,Math.PI*2);ctx.stroke();
  }
  for(let i=0;i<55;i++) {
    ctx.fillStyle=i%3?'rgba(92,91,105,.12)':'rgba(255,246,218,.35)';
    ctx.beginPath();ctx.ellipse((i*97+13)%450,(i*41+11)%230,1+i%3,.7+(i%2)*.7,0,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
}

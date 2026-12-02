import { CONFIG } from './config.js';
import { ASSETS, assetLoader } from './assets.js';
import { renderMoonSurface } from './moon-surface.js';

export class ParallaxBackground {
  constructor() {
    // Tạo sẵn vị trí ngẫu nhiên cho các vì sao ở Level 3
    this.stars = [];
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: Math.random() * CONFIG.CANVAS_WIDTH,
        y: Math.random() * (CONFIG.CANVAS_HEIGHT * 2.5),
        radius: 0.8 + Math.random() * 1.5,
        alpha: 0.3 + Math.random() * 0.7
      });
    }

    // Các tòa nhà bóng mờ (Silhouettes) cho Level 1
    this.buildings = [];
    for (let i = 0; i < 14; i++) {
      this.buildings.push({
        x: i * 35 - 20,
        width: 25 + Math.random() * 20,
        height: 120 + Math.random() * 140
      });
    }
  }

  render(ctx, camera, level, floor) {
    const camY = camera.y;
    const mapAsset = assetLoader.getImage(ASSETS.BACKGROUNDS[`map${level}`]);

    // Every frame covers the viewport, including while an image loads/fails.
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

    if (mapAsset?.isLoaded && mapAsset.naturalWidth > 0 && mapAsset.naturalHeight > 0) {
      const scale = Math.max(CONFIG.CANVAS_WIDTH / mapAsset.naturalWidth,
        CONFIG.CANVAS_HEIGHT / mapAsset.naturalHeight);
      const mapWidth = Math.max(CONFIG.CANVAS_WIDTH, mapAsset.naturalWidth * scale);
      const mapHeight = Math.max(CONFIG.CANVAS_HEIGHT, mapAsset.naturalHeight * scale);
      const groundY = ASSETS.BACKGROUND_GROUND_Y?.[`map${level}`];
      const groundScreenY = ASSETS.BACKGROUND_GROUND_SCREEN_Y?.[`map${level}`] ?? CONFIG.CANVAS_HEIGHT - 16;
      const originY = Number.isFinite(groundY)
        ? groundScreenY - groundY * scale : CONFIG.CANVAS_HEIGHT - mapHeight;
      const mapY = Math.min(0, Math.max(CONFIG.CANVAS_HEIGHT - mapHeight, originY - camY));
      ctx.drawImage(mapAsset, (CONFIG.CANVAS_WIDTH - mapWidth) / 2, mapY, mapWidth, mapHeight);
      if(level===2)this.renderCoast(ctx,camera);
      if(level===3)renderMoonSurface(ctx,groundScreenY-camY);
      return;
    }

    if (level === 1) {
      // --- NỀN LEVEL 1: THÀNH PHỐ ĐÊM DUSK TO NIGHT ---
      const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

      // Lớp nhà xa (Parallax rất chậm: 0.08)
      ctx.fillStyle = '#111827';
      const offsetFar = camY * 0.08;
      for (const b of this.buildings) {
        ctx.fillRect(b.x, CONFIG.CANVAS_HEIGHT - b.height + offsetFar + 40, b.width, b.height);
      }

      // Lớp nhà gần (Parallax: 0.18)
      ctx.fillStyle = '#030712';
      const offsetNear = camY * 0.18;
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        ctx.fillRect(b.x + 15, CONFIG.CANVAS_HEIGHT - (b.height * 0.7) + offsetNear + 50, b.width * 1.1, b.height);
      }

    } else if (level === 2) {
      // --- NỀN LEVEL 2: BIỂN KHƠI & ĐƯỜNG CHÂN TRỜI ---
      const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
      grad.addColorStop(0, '#042f2e');
      grad.addColorStop(0.7, '#0f766e');
      grad.addColorStop(1, '#0e7490');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

      // Mặt biển chân trời (Parallax: 0.15)
      const seaLevelY = CONFIG.CANVAS_HEIGHT * 0.65 + (camY * 0.15);
      if (seaLevelY < CONFIG.CANVAS_HEIGHT) {
        ctx.fillStyle = '#083344';
        ctx.fillRect(0, seaLevelY, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT - seaLevelY);

        // Gợn sóng phản chiếu ánh trăng
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1.5;
        for (let y = seaLevelY + 15; y < CONFIG.CANVAS_HEIGHT; y += 22) {
          ctx.beginPath();
          ctx.moveTo(30, y);
          ctx.lineTo(CONFIG.CANVAS_WIDTH - 30, y);
          ctx.stroke();
        }
      }

      this.renderCoast(ctx,camera);
    } else if (level === 3) {
      // --- NỀN LEVEL 3: KHÍ QUYỂN BÃO TIẾN VÀO KHÔNG GIAN SAO ---
      const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.CANVAS_HEIGHT);
      grad.addColorStop(0, '#020617'); // Đen thẳm vũ trụ
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CONFIG.CANVAS_WIDTH, CONFIG.CANVAS_HEIGHT);

      // Sao lấp lánh (Mật độ và độ sáng tăng dần khi lên cao)
      const starParallax = camY * 0.12;
      for (const s of this.stars) {
        const drawY = s.y + starParallax;
        if (drawY >= 0 && drawY <= CONFIG.CANVAS_HEIGHT) {
          ctx.fillStyle = `rgba(255, 255, 255, ${s.alpha})`;
          ctx.beginPath();
          ctx.arc(s.x, drawY, s.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      renderMoonSurface(ctx,(ASSETS.BACKGROUND_GROUND_SCREEN_Y.map3 ?? 640)-camY);
    }
  }

  renderCoast(ctx, camera) {
    // The right half of the memory painting contains the sea and fishing boats,
    // without the painted Star. It recedes as the real character climbs.
    const rise=Math.max(0,-camera.y),alpha=Math.max(0,1-rise/650);
    if(alpha===0)return;
    const top=300+rise*.35,art=assetLoader.getImage(ASSETS.STORY_IMAGES.page5);
    ctx.save();ctx.globalAlpha=alpha;
    const sea=ctx.createLinearGradient(0,top,0,800);
    sea.addColorStop(0,'#17338b00');sea.addColorStop(.45,'#143d77');sea.addColorStop(1,'#102e59');
    ctx.fillStyle=sea;ctx.fillRect(0,top,450,800-top);
    if(art?.isLoaded&&art.naturalWidth>0&&art.naturalHeight>0) {
      if(this.coastArt!==art) {
        const layer=document.createElement?.('canvas'),brush=layer?.getContext?.('2d');
        if(brush) {
          layer.width=450;layer.height=540;
          brush.drawImage(art,art.naturalWidth*.5,0,art.naturalWidth*.5,art.naturalHeight*.86,0,0,450,540);
          const fade=brush.createLinearGradient(0,0,0,160);
          fade.addColorStop(0,'#fff0');fade.addColorStop(1,'#fff');
          brush.globalCompositeOperation='destination-in';brush.fillStyle=fade;brush.fillRect(0,0,450,540);
          this.coastArt=art;this.coastLayer=layer;
        }
      }
      if(this.coastLayer)ctx.drawImage(this.coastLayer,0,top);
    } else {
      // Lightweight fallback: a horizon and distant lamp-lit boats.
      ctx.strokeStyle='#8ba5c866';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(0,top+210);ctx.lineTo(450,top+210);ctx.stroke();
      for(const [x,y] of [[80,top+250],[330,top+280]]) {
        ctx.fillStyle='#14223f';ctx.beginPath();ctx.moveTo(x-23,y);ctx.lineTo(x+23,y);ctx.lineTo(x+15,y+8);ctx.lineTo(x-15,y+8);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#dcb77c';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-22);ctx.stroke();
        ctx.fillStyle='#ffe39a';ctx.beginPath();ctx.arc(x+8,y-15,3,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#edc47c77';ctx.beginPath();ctx.moveTo(x-8,y+17);ctx.lineTo(x+15,y+17);ctx.stroke();
      }
    }
    ctx.restore();
  }
}

import { BLOCK_SPRITES } from './block-sprites.js';
import { SoundManager } from './audio.js';

// 1. CẤU HÌNH ĐƯỜNG DẪN TÀI NGUYÊN (PLUG & PLAY)
export const ASSETS = {
  CHARACTER: {
    src: 'assets/images/ui/star-character.png',
    crop: { x: 154, y: 123, width: 495, height: 460 }
  },
  UI: {
    logo: 'assets/images/ui/logo.png',
    button: 'assets/images/ui/button-blue.svg',
    settings: 'assets/images/ui/settings.svg',
    arrowLeft: 'assets/images/ui/arrow-left.svg',
    arrowRight: 'assets/images/ui/arrow-right.svg',
    paper: 'assets/images/ui/panel-paper.svg',
    ribbon: 'assets/images/ui/ribbon.svg'
  },
  // Original image fills downloaded from the Figma UI page, without resampling.
  OPENING_PANELS: [
    { src: 'assets/images/story/story-panel-1.png', width: 2070, height: 1028 },
    { src: 'assets/images/story/story-panel-2.png', width: 2070, height: 902 },
    { src: 'assets/images/story/story-panel-3.png', width: 2070, height: 938 },
    { src: 'assets/images/story/story-panel-4.png', width: 2070, height: 939 },
    { src: 'assets/images/story/story-panel-5.png', width: 2070, height: 1149 }
  ],
  // Optional video overrides can be supplied when real files are added.
  // The current intro/outro use the illustrated sequence, not missing MP4 URLs.
  VIDEOS: {},
  STORY_IMAGES: {
    page4: 'assets/images/story/memory-home-v2.png',
    page5: 'assets/images/story/memory-sea-v2.png',
    page6: 'assets/images/story/memory-sky-v1.png'
  },
  OUTRO: {
    sky: 'assets/images/story/outro-sky-v1.png',
    window: 'assets/images/story/outro-window-v1.png'
  },
  BACKGROUNDS: {
    map1: 'assets/images/backgrounds/map_1.png',
    map2: 'assets/images/backgrounds/map_2.png',
    map3: 'assets/images/backgrounds/map_3.png'
  },
  // Source-space ground boundary. Align with the foundation, not mid-screen.
  BACKGROUND_GROUND_Y: { map1: 3273, map3: 5873 },
  BACKGROUND_GROUND_SCREEN_Y: { map1: 640, map3: 640 },
  BLOCKS: {
    map1: 'assets/images/blocks/soil_block.png',
    map2: 'assets/images/blocks/cloud_block.png',
    map3: 'assets/images/blocks/meteor_block.png'
  },
  SPRITE_BOUNDS: BLOCK_SPRITES,
  MUSIC: {
    menu: 'assets/audio/music/menu.mp3',
    map1: 'assets/audio/music/map1.mp3',
    map2: 'assets/audio/music/map2.mp3',
    map3: 'assets/audio/music/map3.mp3'
  },
  SOUNDS: {
    drop: 'assets/audio/sfx/drop.mp3',
    win: 'assets/audio/sfx/win.mp3',
    lose: 'assets/audio/sfx/lose.mp3',
    land: null,
    miss: null,
    star: null
  }
};

// 2. TRÌNH NẠP ẢNH CÓ BẢO VỆ (IMAGE LOADER & CACHE)
class SafeAssetLoader {
  constructor() {
    this.images = new Map();
  }

  getImage(src) {
    if (!src) return null;
    if (this.images.has(src)) return this.images.get(src);

    const img = new Image();
    img.onload = () => { img.isLoaded = true; };
    img.onerror = () => { img.isLoaded = false; };
    img.src = src;
    if (img.complete && img.naturalWidth > 0) img.isLoaded = true;
    this.images.set(src, img);
    return img;
  }
}

// XUẤT ĐỦ 3 BIẾN ĐỂ GAME.JS IMPORT KHÔNG BAO GIỜ BỊ SYNTAXERROR
export const assetLoader = new SafeAssetLoader();
export const soundManager = new SoundManager({ music: ASSETS.MUSIC, sounds: ASSETS.SOUNDS });

import { BLOCK_SPRITES } from './block-sprites.js';
import { SoundManager } from './audio.js';
import { SafeAssetLoader } from './asset-loader.js';

// 1. CẤU HÌNH ĐƯỜNG DẪN TÀI NGUYÊN (PLUG & PLAY)
export const ASSETS = {
  CHARACTER: {
    src: 'assets/images/ui/star-character.webp',
    crop: { x: 154, y: 123, width: 495, height: 460 }
  },
  UI: {
    logo: 'assets/images/ui/logo.webp',
    button: 'assets/images/ui/button-blue.svg',
    settings: 'assets/images/ui/settings.svg',
    arrowLeft: 'assets/images/ui/arrow-left.svg',
    arrowRight: 'assets/images/ui/arrow-right.svg',
    paper: 'assets/images/ui/panel-paper.svg',
    ribbon: 'assets/images/ui/ribbon.svg'
  },
  // Full-resolution runtime copies: no resizing or changes to crop coordinates.
  OPENING_PANELS: [
    { src: 'assets/images/story/story-panel-1.webp', width: 2070, height: 1028 },
    { src: 'assets/images/story/story-panel-2.webp', width: 2070, height: 902 },
    { src: 'assets/images/story/story-panel-3.webp', width: 2070, height: 938 },
    { src: 'assets/images/story/story-panel-4.webp', width: 2070, height: 939 },
    { src: 'assets/images/story/story-panel-5.webp', width: 2070, height: 1149 }
  ],
  // Optional video overrides can be supplied when real files are added.
  // The current intro/outro use the illustrated sequence, not missing MP4 URLs.
  VIDEOS: {},
  STORY_IMAGES: {
    page4: 'assets/images/story/memory-home-v2.webp',
    page5: 'assets/images/story/memory-sea-v2.webp',
    page6: 'assets/images/story/memory-sky-v1.webp'
  },
  OUTRO: {
    sky: 'assets/images/story/outro-sky-v1.webp',
    window: 'assets/images/story/outro-window-v1.webp'
  },
  BACKGROUNDS: {
    map1: 'assets/images/backgrounds/map_1-ingame-v2.webp',
    map2: 'assets/images/backgrounds/map_2-ascent-v2.webp',
    map3: 'assets/images/backgrounds/map_3-ingame-v2.webp'
  },
  MENU_BACKGROUNDS: {
    map1: 'assets/images/backgrounds/map_1.webp',
    map2: 'assets/images/backgrounds/map_2.webp',
    map3: 'assets/images/backgrounds/map_3.webp'
  },
  // Source-space ground boundary. Align with the foundation, not mid-screen.
  BACKGROUND_GROUND_Y: { map1: 1803, map3: 1762 },
  BACKGROUND_GROUND_SCREEN_Y: { map1: 640, map3: 640 },
  BLOCKS: {
    map1: 'assets/images/blocks/soil_block.webp',
    map2: 'assets/images/blocks/cloud_block.webp',
    map3: 'assets/images/blocks/meteor_block.webp'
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

export const assetLoader = new SafeAssetLoader();
export const soundManager = new SoundManager({ music: ASSETS.MUSIC, sounds: ASSETS.SOUNDS });

export function levelImages(level) {
  return [ASSETS.BACKGROUNDS[`map${level}`], ASSETS.BLOCKS[`map${level}`], ASSETS.CHARACTER.src];
}

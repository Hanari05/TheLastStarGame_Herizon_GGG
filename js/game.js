import { CONFIG, rankSTarget } from './config.js';
import { Camera } from './camera.js';
import { Block, BlockState } from './block.js';
import { HazardManager } from './hazards.js';
import { StarManager } from './stars.js';
import { ParallaxBackground } from './background.js';
import { ASSETS, assetLoader, levelImages, soundManager } from './assets.js';
import { StorageManager } from './storage.js';
import { SettingsStore } from './settings.js';
import { StarClimber } from './star-climber.js';
import { NARRATIVE } from './narrative.js';
import { OutroSequence } from './outro.js';

export class Game {
  constructor(canvas, { initialScene = 'start' } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CONFIG.CANVAS_WIDTH * pixelRatio;
    canvas.height = CONFIG.CANVAS_HEIGHT * pixelRatio;
    this.ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    this.camera = new Camera();
    this.hazards = new HazardManager();
    this.stars = new StarManager();
    this.bg = new ParallaxBackground();
    this.character = new StarClimber({ reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true });
    this.outro = new OutroSequence({ reducedMotion: this.character.reducedMotion });
    this.storage = new StorageManager();
    this.settings = new SettingsStore();
    this.selectedLevel = this.storage.getContinueLevel();
    this.storyIndex = 0;
    this.currentLevel = 1;
    this.landedBlocks = [];
    this.currentBlock = null;
    this.lives = CONFIG.MAX_LIVES;
    this.score = 0;
    this.floor = 0;
    this.cumulativeInstability = 0;
    this.towerShift = 0;
    this.videoToken = 0;
    this.runResults = {};
    this.setState(initialScene);
    this.memoryTexts = NARRATIVE.memories;
    this.container = document.getElementById('game-container');
    const ids = {
      floor: 'floor-counter', target: 'target-counter', score: 'score-counter',
      hearts: 'heart-counter', stars: 'star-counter', levelTitle: 'level-title', wind: 'wind-indicator', hazardHint: 'hazard-hint',
      feedback: 'combo-feedback', narration: 'map-narration', edgeOverlay: 'edge-warning-overlay',
      floorLabel: 'floor-label', floorProgress: 'floor-progress',
      startScreen: 'start-screen', btnStartGame: 'btn-start-game',
      memoryModal: 'memory-modal', memoryImg: 'memory-img', memoryFallback: 'memory-fallback',
      memoryTitle: 'memory-title', memoryDesc: 'memory-desc', btnCloseMemory: 'btn-close-memory',
      endModal: 'level-end-modal', endTitle: 'end-title', endStars: 'end-stars-display',
      endScore: 'end-score-info', endRunScope: 'end-run-scope', endRankProgress: 'end-rank-progress', endHint: 'end-memory-status', btnReplay: 'btn-replay-map',
      btnNext: 'btn-next-map', pauseOverlay: 'pause-overlay',
      btnResume: 'btn-resume', videoOverlay: 'video-overlay', video: 'story-video', btnSkipVideo: 'btn-skip-video',
      btnSettings: 'btn-settings', settingsModal: 'settings-modal', btnCloseSettings: 'btn-close-settings',
      musicVolume: 'music-volume', musicVolumeValue: 'music-volume-value',
      sfxVolume: 'sfx-volume', sfxVolumeValue: 'sfx-volume-value', hud: 'hud',
      introScreen: 'intro-screen', btnIntro: 'btn-intro-continue', btnSkipIntro: 'btn-skip-intro',
      storyScreen: 'story-screen', btnStoryNext: 'btn-story-next', btnStoryBack: 'btn-story-back',
      btnStorySkip: 'btn-story-skip', storyImage: 'story-image', storyCaption: 'story-caption', storyCounter: 'story-counter',
      btnPrevMap: 'btn-prev-map', btnNextMap: 'btn-next-map-preview', mapName: 'menu-map-name', mapDescription: 'menu-map-description',
      menuBackground: 'menu-background', btnStoryReplay: 'btn-story-replay',
      loseModal: 'lose-modal', loseScore: 'lose-score', btnLoseReplay: 'btn-lose-replay', btnLoseHome: 'btn-lose-home',
      btnResultHome: 'btn-result-home', btnSupport: 'btn-support', helpContent: 'help-content',
      btnRestartSettings: 'btn-restart-settings',
      btnExit: 'btn-exit', quitModal: 'quit-modal', btnCancelQuit: 'btn-cancel-quit', btnConfirmQuit: 'btn-confirm-quit',
      outroScreen: 'outro-screen', outroCaption: 'outro-caption', outroCounter: 'outro-counter',
      btnSkipOutro: 'btn-skip-outro', btnNextOutro: 'btn-next-outro',
      loadingScreen: 'loading-screen', loadingProgress: 'loading-progress',
      loadingStatus: 'loading-status', btnRetryLoad: 'btn-retry-load', btnCancelLoad: 'btn-cancel-load'
    };
    this.ui = Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, document.getElementById(id)]));
    this.setupEvents();
    this.applyAudioSettings();
    if (initialScene === 'start') this.updateMenu();
    this.setState(initialScene);
    this.frame = this.loop.bind(this);
    requestAnimationFrame(this.frame);
  }

  setState(state) {
    const previous = this.state;
    if (previous === 'loading' && state !== 'loading') this.assetRequest++;
    const finalMemory=state==='memory'&&this.currentLevel===3&&this.outro.done;
    if (previous === 'outro' && state !== 'outro' && state !== 'victory' && !finalMemory) this.outro.cancel();
    this.state = state;
    if (this.container) this.container.dataset.state = state;
    if (this.ui) {
      const underlay = ['settings', 'quit'].includes(state) ? this.settingsReturnState : state;
      for (const [key, screen] of [['introScreen', 'intro'], ['storyScreen', 'story'], ['startScreen', 'start'], ['loseModal', 'gameover'], ['quitModal', 'quit'], ['outroScreen', 'outro'], ['loadingScreen', 'loading']]) {
        this.ui[key]?.classList[underlay === screen || state === screen ? 'remove' : 'add']('hidden');
      }
      this.ui.hud?.classList[['playing', 'paused', 'result', 'gameover'].includes(underlay) ? 'remove' : 'add']('hidden');
    }
    if (this.ui?.btnSettings) {
      const hidden = ['intro', 'story', 'video', 'outro', 'loading'].includes(state);
      this.ui.btnSettings.classList[hidden ? 'add' : 'remove']('hidden');
      this.ui.btnSettings.disabled = hidden || ['gameover', 'quit'].includes(state);
    }
    if (state !== 'settings') {
      this.ui?.settingsModal?.classList.add('hidden');
      this.ui?.btnSettings?.setAttribute('aria-expanded', 'false');
    }
    const scene = ['settings', 'quit'].includes(state) ? this.settingsReturnState : state;
    const inMap = ['playing', 'paused', 'result', 'gameover', 'memory', 'victory', 'outro'].includes(scene);
    soundManager.setMusic(scene === 'video' ? null : scene === 'loading' ? `map${this.loadingLevel}` : inMap ? `map${this.currentLevel}` : 'menu', { preload: scene !== 'intro' });
    soundManager.setMusicLevel(state === 'outro' ? .28 : finalMemory || ['settings', 'quit', 'paused', 'result', 'gameover', 'victory'].includes(state) ? .15 : .34);
    if (scene === 'start') soundManager.prepareMusic(`map${this.selectedLevel}`);
    else if (scene === 'playing' || scene === 'gameover') soundManager.prepareMusic('menu');
    else if (scene === 'result' || scene === 'memory') soundManager.prepareMusic(this.currentLevel < 3 ? `map${this.currentLevel + 1}` : 'menu');
    if (scene === 'result' && this.currentLevel < 3) assetLoader.warm([
      ...levelImages(this.currentLevel + 1), ASSETS.STORY_IMAGES[`page${this.currentLevel + 4}`]
    ]);
    if (previous !== state && ['start', 'playing', 'intro', 'story', 'video', 'memory', 'outro'].includes(state)) soundManager.stopEffects();
    if (previous === 'playing' && ['result', 'outro', 'gameover'].includes(state)) soundManager.play(state === 'gameover' ? 'lose' : 'win');
  }

  setupEvents() {
    this.ui.btnCancelLoad?.addEventListener('click', () => this.showMainMenu());
    this.ui.btnRetryLoad?.addEventListener('click', () => this.startLevel(this.loadingLevel));
    const unlockAudio = event => {
      if (event.isTrusted && !event.repeat) soundManager.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { capture: true });
    window.addEventListener('keydown', unlockAudio, { capture: true });
    // Native click covers mouse, touch and keyboard activation exactly once.
    // Bubble after the action, so scene changes cannot cancel its feedback.
    this.container.addEventListener('click', event => {
      const button = event.target?.closest?.('button');
      if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') soundManager.play('click');
    });
    this.ui.btnStartGame.addEventListener('click', () => this.startJourney(this.selectedLevel));
    for (const level of Object.keys(CONFIG.LEVELS).map(Number)) {
      document.getElementById(`btn-level-${level}`)?.addEventListener('click', () => this.selectMap(level));
    }
    this.ui.btnCloseMemory.addEventListener('click', () => {
      if (this.state !== 'memory') return;
      if(this.currentLevel===3&&this.outro.done&&this.pendingNextLevel===null) {
        this.showVictoryScreen();return;
      }
      if(!this.pendingNextLevel)return;
      this.startLevel(this.pendingNextLevel);
    });
    this.canvas.addEventListener('pointerdown', event => {
      // A second finger or a secondary mouse/pen button must not drop a block.
      if (event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
      event.preventDefault();
      this.dropBlock();
    });
    const pauseForRotation = () => {
      if (this.state === 'playing') this.togglePause();
      this.lastTime = null;
    };
    window.addEventListener('orientationchange', pauseForRotation);
    window.screen?.orientation?.addEventListener('change', pauseForRotation);
    window.addEventListener('keydown', event => {
      const runSettings = ['playing', 'paused'].includes(this.settingsReturnState);
      const dialogControls = {
        settings: [this.ui.sfxVolume, this.ui.musicVolume, this.ui.btnCloseSettings,
          runSettings ? this.ui.btnRestartSettings : this.ui.btnSupport, this.ui.btnExit],
        quit: [this.ui.btnCancelQuit, this.ui.btnConfirmQuit],
        gameover: [this.ui.btnLoseReplay, this.ui.btnLoseHome],
        paused: [this.ui.btnResume],
        memory: [this.ui.btnCloseMemory],
        result: [this.ui.btnNext, this.ui.btnReplay, this.ui.btnResultHome],
        victory: [this.ui.btnNext, this.ui.btnReplay, this.ui.btnResultHome],
        outro: [this.ui.btnSkipOutro, this.ui.btnNextOutro],
        loading: [this.ui.btnRetryLoad, this.ui.btnCancelLoad]
      };
      if (event.code === 'Tab' && dialogControls[this.state]) {
        const controls = dialogControls[this.state].filter(control => control && !control.disabled && !control.classList.contains('hidden'));
        const index = controls.indexOf(document.activeElement);
        const next = event.shiftKey ? (index <= 0 ? controls.length - 1 : index - 1) : (index + 1) % controls.length;
        event.preventDefault();
        controls[next].focus();
        return;
      }
      if (event.code === 'Escape' && this.state === 'settings') {
        event.preventDefault();
        this.closeSettings();
        return;
      }
      if (event.code === 'Escape' && this.state === 'quit') {
        event.preventDefault(); this.ui.btnCancelQuit.click(); return;
      }
      if (event.code === 'Escape' && this.state === 'outro') {
        event.preventDefault(); this.finishOutro(); return;
      }
      if(event.code==='Escape' && ['playing','paused'].includes(this.state)) {
        if(!event.repeat){event.preventDefault();this.togglePause();}return;
      }
      if (event.repeat || event.target?.closest?.('button, input, textarea, select, [contenteditable="true"]')) return;
      if (this.state === 'outro' && ['Space', 'ArrowRight', 'Enter'].includes(event.code)) {
        event.preventDefault(); this.nextOutro(); return;
      }
      if (event.code === 'Space' && this.state === 'playing') {
        event.preventDefault();
        this.dropBlock();
      }
      if (event.code === 'Escape') this.togglePause();
      if (CONFIG.DEBUG && ['1', '2', '3'].includes(event.key)) {
        this.startLevel(Number(event.key), { debug: true });
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.togglePause();
      if (this.state === 'outro') this.lastTime = null;
      soundManager.setHidden(document.hidden);
    });
    this.ui.btnResume?.addEventListener('click', () => this.togglePause());
    this.ui.btnSettings?.addEventListener('click', () => {
      if (this.state === 'settings') this.closeSettings();
      else this.openSettings();
    });
    this.ui.btnCloseSettings?.addEventListener('click', () => this.closeSettings());
    for (const key of ['musicVolume','sfxVolume']) this.ui[key]?.addEventListener('input', () => {
      const volume = Number(this.ui[key].value);
      if (!Number.isFinite(volume)) return;
      this.settings[key] = Math.max(0, Math.min(1, volume / 100));
      this.settings.save(); this.applyAudioSettings();
    });
    this.ui.btnReplay.addEventListener('click', () => {
      if (['result', 'victory'].includes(this.state)) this.startLevel(this.currentLevel);
    });
    this.ui.btnNext.addEventListener('click', () => this.advanceLevel());
    this.ui.btnSkipVideo?.addEventListener('click', () => this.finishVideo(this.videoToken));
    this.ui.btnSkipOutro?.addEventListener('click', () => this.finishOutro());
    this.ui.btnNextOutro?.addEventListener('click', () => this.nextOutro());
    this.ui.btnIntro?.addEventListener('click', () => this.showOpeningStory());
    this.ui.btnSkipIntro?.addEventListener('click', () => this.completeOpening());
    this.ui.btnStoryNext?.addEventListener('click', () => {
      if (this.state !== 'story') return;
      if (this.storyIndex === 4) this.completeOpening();
      else this.showStoryPanel(this.storyIndex + 1);
    });
    this.ui.btnStoryBack?.addEventListener('click', () => this.state === 'story' && this.showStoryPanel(this.storyIndex - 1));
    this.ui.btnStorySkip?.addEventListener('click', () => this.completeOpening());
    this.ui.btnStoryReplay?.addEventListener('click', () => this.showOpeningStory());
    this.ui.btnPrevMap?.addEventListener('click', () => this.selectMap(this.selectedLevel === 1 ? 3 : this.selectedLevel - 1));
    this.ui.btnNextMap?.addEventListener('click', () => this.selectMap(this.selectedLevel === 3 ? 1 : this.selectedLevel + 1));
    this.ui.btnLoseReplay?.addEventListener('click', () => this.state === 'gameover' && this.startLevel(this.currentLevel));
    this.ui.btnLoseHome?.addEventListener('click', () => this.state === 'gameover' && this.showMainMenu());
    this.ui.btnResultHome?.addEventListener('click', () => ['result', 'victory'].includes(this.state) && this.showMainMenu());
    this.ui.btnSupport?.addEventListener('click', () => {
      if (this.state !== 'settings' || ['playing', 'paused', 'start'].includes(this.settingsReturnState)) return;
      const open = this.ui.helpContent.classList.contains('hidden');
      this.ui.helpContent.classList[open ? 'remove' : 'add']('hidden');
      this.ui.btnSupport.setAttribute('aria-expanded', String(open));
    });
    this.ui.btnRestartSettings?.addEventListener('click', () => {
      if (this.state !== 'settings' || !['playing', 'paused'].includes(this.settingsReturnState)) return;
      this.startLevel(this.currentLevel);
    });
    this.ui.btnExit?.addEventListener('click', () => {
      if (this.state !== 'settings' || this.settingsReturnState === 'start') return;
      this.setState('quit'); this.ui.btnCancelQuit.focus();
    });
    this.ui.btnCancelQuit?.addEventListener('click', () => {
      if (this.state !== 'quit') return;
      this.setState('settings'); this.ui.settingsModal.classList.remove('hidden');
      this.ui.btnSettings.setAttribute('aria-expanded', 'true'); this.ui.btnCloseSettings.focus();
    });
    this.ui.btnConfirmQuit?.addEventListener('click', () => this.state === 'quit' && this.showMainMenu());
  }

  updateMenu() {
    const next = this.selectedLevel;
    const unlocked = this.storage.isLevelUnlocked(next);
    this.ui.btnStartGame.textContent = !unlocked ? 'CHƯA MỞ KHÓA' : next > 1 ? `TIẾP TỤC MAP ${next}` : 'CHƠI';
    this.ui.btnStartGame.disabled = !unlocked;
    if (this.ui.menuBackground) {
      this.ui.menuBackground.style.backgroundImage = `url('${ASSETS.MENU_BACKGROUNDS[`map${next}`]}')`;
      this.ui.menuBackground.classList[unlocked ? 'remove' : 'add']('map-locked');
    }
    if (this.ui.mapName) this.ui.mapName.textContent = `MAP ${next} · ${CONFIG.LEVELS[next].name}`;
    if (this.ui.mapDescription) this.ui.mapDescription.textContent = unlocked
      ? `${CONFIG.LEVELS[next].targetBlocks} tầng · 3 sao ký ức · Kỷ lục ${this.storage.data.bestRanks[next]}`
      : 'Thu đủ 3 sao ở map trước để mở khóa.';
    for (const level of Object.keys(CONFIG.LEVELS).map(Number)) {
      const button = document.getElementById(`btn-level-${level}`);
      if (!button) continue;
      button.disabled = !this.storage.isLevelUnlocked(level);
      button.textContent = button.disabled ? `🔒 MAP ${level}` : `MAP ${level} · ${this.storage.data.bestRanks[level]}`;
      button.setAttribute('aria-label', `Map ${level}: ${CONFIG.LEVELS[level].name}${button.disabled ? ' (đang khóa)' : ''}`);
      button.setAttribute('aria-pressed', String(level === next));
    }
  }

  selectMap(level) {
    if (this.state !== 'start' || !CONFIG.LEVELS[level]) return;
    this.selectedLevel = level;
    this.updateMenu();
    soundManager.prepareMusic(`map${level}`);
    assetLoader.warm(levelImages(level));
  }

  showIntro() {
    this.clearRunTimers(); this.cancelStoryVideo();
    this.setState('intro');
    this.ui.btnIntro?.focus();
    const cover = document.getElementById('intro-cover');
    const prepareStory = () => assetLoader.warm([ASSETS.OPENING_PANELS[0].src]);
    if (cover?.complete) prepareStory();
    else cover?.addEventListener('load', prepareStory, { once: true });
  }

  showOpeningStory() {
    if (!['intro', 'start'].includes(this.state)) return;
    this.setState('story');
    this.showStoryPanel(0);
    this.ui.btnStoryNext.focus();
  }

  showStoryPanel(index) {
    if (this.state !== 'story') return;
    this.storyIndex = Math.max(0, Math.min(4, index));
    const captions = NARRATIVE.opening;
    const panel = ASSETS.OPENING_PANELS[this.storyIndex];
    this.ui.storyImage.width = panel.width;
    this.ui.storyImage.height = panel.height;
    this.ui.storyImage.src = panel.src;
    this.ui.storyCaption.textContent = captions[this.storyIndex];
    this.ui.storyImage.alt = `Khung ${this.storyIndex + 1}: ${captions[this.storyIndex]}`;
    this.ui.storyCounter.textContent = `${this.storyIndex + 1} / 5`;
    this.ui.btnStoryBack.disabled = this.storyIndex === 0;
    this.ui.btnStoryNext.textContent = this.storyIndex === 4 ? 'VÀO CHỌN MAP' : 'TIẾP THEO';
    const next = ASSETS.OPENING_PANELS[this.storyIndex + 1];
    if (next) assetLoader.warm([next.src]);
  }

  completeOpening() {
    if (!['intro', 'story'].includes(this.state)) return;
    this.storage.markIntroSeen();
    this.showMainMenu();
  }

  showMainMenu() {
    this.outro.cancel();
    this.clearRunTimers(); this.cancelStoryVideo();
    this.ui.endModal.classList.add('hidden');
    this.ui.memoryModal.classList.add('hidden');
    this.ui.pauseOverlay?.classList.add('hidden');
    this.ui.helpContent?.classList.add('hidden');
    this.ui.btnSupport?.setAttribute('aria-expanded', 'false');
    this.memoryRequestId = (this.memoryRequestId || 0) + 1;
    this.pendingNextLevel = null;
    this.selectedLevel = this.storage.getContinueLevel();
    this.setState('start'); this.updateMenu();
    assetLoader.warm(levelImages(this.selectedLevel));
    this.ui.btnStartGame.focus();
  }

  applyAudioSettings() {
    soundManager.setMusicVolume(this.settings.musicVolume);
    soundManager.setSfxVolume(this.settings.sfxVolume);
    if (this.ui.video) {
      this.ui.video.muted = this.settings.musicVolume === 0;
      this.ui.video.volume = this.settings.musicVolume;
    }
    for (const key of ['musicVolume','sfxVolume']) {
      const percent = Math.round(this.settings[key]*100);
      if (this.ui[key]) {
        this.ui[key].value = String(percent);
        this.ui[key].setAttribute('aria-valuetext',`${percent}%`);
      }
      if (this.ui[`${key}Value`]) this.ui[`${key}Value`].textContent = `${percent}%`;
    }
  }

  openSettings() {
    if (['settings', 'intro', 'story', 'outro', 'video', 'gameover', 'quit', 'loading'].includes(this.state)) return;
    this.settingsReturnState = this.state;
    const inRun = ['playing', 'paused'].includes(this.state);
    const onHome = this.state === 'start';
    this.ui.btnRestartSettings?.classList[inRun ? 'remove' : 'add']('hidden');
    this.ui.btnSupport?.classList[inRun || onHome ? 'add' : 'remove']('hidden');
    this.ui.btnExit?.classList[onHome ? 'add' : 'remove']('hidden');
    this.ui.helpContent?.classList.add('hidden');
    this.ui.btnSupport?.setAttribute('aria-expanded', 'false');
    this.setState('settings');
    this.ui.settingsModal.classList.remove('hidden');
    this.ui.btnSettings.setAttribute('aria-expanded', 'true');
    this.ui.sfxVolume.focus();
  }

  closeSettings() {
    if (this.state !== 'settings') return;
    const state = this.settingsReturnState === 'playing' && document.hidden ? 'paused' : this.settingsReturnState;
    this.setState(state);
    this.lastTime = null;
    if (state === 'paused') this.ui.pauseOverlay?.classList.remove('hidden');
    if(state==='playing')this.canvas.focus();
    else if(state==='paused')this.ui.btnResume.focus();
    else this.ui.btnSettings.focus();
  }

  startJourney(level) {
    if (this.state !== 'start' || !this.storage.isLevelUnlocked(level)) return;
    this.runResults = {};
    this.ui.startScreen.classList.add('hidden');
    const begin = () => {
      this.storage.markIntroSeen();
      this.startLevel(level);
    };
    if (level === 1 && !this.storage.data.introSeen) this.playStoryVideo('intro', begin);
    else begin();
  }

  startLevel(level, { debug = false } = {}) {
    if (!Number.isInteger(level) || !CONFIG.LEVELS[level] ||
        (!this.storage.isLevelUnlocked(level) && !(CONFIG.DEBUG && debug))) return false;
    if (!assetLoader.ready(levelImages(level))) {
      this.loadLevelImages(level, { debug });
      return true;
    }
    this.outro.cancel();
    if (level === 3) this.outro.preload();
    this.clearRunTimers();
    this.cancelStoryVideo();
    this.currentLevel = level;
    this.pendingNextLevel = null;
    this.memoryRequestId = (this.memoryRequestId || 0) + 1;
    for (const modal of [this.ui.startScreen, this.ui.endModal, this.ui.memoryModal, this.ui.pauseOverlay, this.ui.loseModal, this.ui.quitModal]) {
      modal?.classList.add('hidden');
    }
    this.container.classList.remove('shake-screen');
    this.ui.edgeOverlay?.classList.remove('show');
    this.landedBlocks = [];
    this.camera.reset();
    this.bg.reset();
    this.lives = CONFIG.MAX_LIVES;
    this.score = 0;
    this.floor = 0;
    this.cumulativeInstability = 0;
    this.instabilityHintShown = false;
    this.instabilityHintTime = 0;
    this.lastTime = null;
    this.towerShift = 0;
    this.setState('playing');
    const src = ASSETS.BLOCKS[`map${level}`];
    const baseHeight = Block.heightForAsset(150, src, 45);
    const foundationBottom = CONFIG.LEVELS[level].foundationBottom ?? CONFIG.CANVAS_HEIGHT - 16;
    const base = new Block((CONFIG.CANVAS_WIDTH - 150) / 2, foundationBottom - baseHeight,
      150, baseHeight, '#475569', true, src);
    this.landedBlocks.push(base);
    this.character.reset(base);
    this.stars.setupLevel(CONFIG.LEVELS[level], base.y);
    this.hazards.setupLevel(level, base.y);
    this.hazardHintTime = level === 2 || level === 3 ? 8 : 0;
    this.memoryHintTime = level === 1 ? 10 : 0;
    this.memoryHintText = 'Thả khối qua sao,\nrồi đáp lên tháp.';
    this.updateHazardHint();
    this.spawnNextBlock();
    this.updateHUD();
    this.showNarration(NARRATIVE.mapLeads[level]);
    this.canvas.focus();
    assetLoader.warm([ASSETS.STORY_IMAGES[`page${level + 3}`]]);
    if (document.hidden) this.togglePause();
    return true;
  }

  loadLevelImages(level, options) {
    this.clearRunTimers(); this.cancelStoryVideo(); this.outro.cancel();
    this.loadingLevel = level;
    const request = this.assetRequest = (this.assetRequest || 0) + 1;
    for (const key of ['endModal', 'memoryModal', 'pauseOverlay', 'loseModal', 'quitModal']) this.ui[key]?.classList.add('hidden');
    this.setState('loading');
    this.ui.btnRetryLoad.classList.add('hidden');
    this.ui.btnCancelLoad.focus();
    const active = () => this.state === 'loading' && request === this.assetRequest;
    const loading = assetLoader.preload(levelImages(level), {
      priority: 'high',
      onProgress: (loaded, total) => {
        if (!active()) return;
        this.ui.loadingProgress.value = loaded;
        this.ui.loadingProgress.max = total;
        this.ui.loadingStatus.textContent = `Đang chuẩn bị Map ${level}… ${Math.round(loaded / total * 100)}%`;
      }
    });
    this.levelLoading = loading.then(() => {
      if (active()) this.startLevel(level, options);
    }).catch(() => {
      if (!active()) return;
      this.ui.loadingStatus.textContent = 'Chưa tải được hình ảnh. Kiểm tra kết nối và thử lại nhé.';
      this.ui.btnRetryLoad.classList.remove('hidden');
      this.ui.btnRetryLoad.focus();
    });
  }

  spawnNextBlock() {
    const variants = CONFIG.LEVELS[this.currentLevel].blockVariations;
    const variant = variants[Math.floor(Math.random() * variants.length)];
    const top = this.landedBlocks[this.landedBlocks.length - 1];
    const src = ASSETS.BLOCKS[`map${this.currentLevel}`];
    this.currentBlock = new Block(CONFIG.CANVAS_WIDTH / 2, this.camera.y + CONFIG.ROPE_PIVOT_SCREEN_Y,
      variant.width, Block.heightForAsset(variant.width, src, variant.height), variant.color, false, src);
    this.currentBlock.setSuspension(top.y, this.camera.y);
    this.currentBlock.setInstability(this.cumulativeInstability);
    const memories = this.stars.spawnForFloor(this.floor + 1, top.y, {support:top,block:this.currentBlock});
    if (memories?.recovered || (this.floor === 3 && this.currentLevel === 1)) {
      this.memoryHintTime = 8;
      this.memoryHintText = memories.recovered ? 'Sao lỡ đã trở lại.\nThả khối đi qua sao.' : 'Cho khối đi qua sao\nđể nhặt ký ức.';
    }
    if (this.floor >= CONFIG.LEVELS[this.currentLevel].targetBlocks && this.stars.collectedCount < 3) {
      this.memoryHintTime = 10;
      this.memoryHintText = 'Đủ tầng! Nhặt sao còn lỡ.\nKhông cộng thêm điểm.';
    }
    this.updateHazardHint();
  }

  evaluateRank(score, maxScore) {
    if (score >= rankSTarget(maxScore) && maxScore > 0) return 'S';
    const ratio = maxScore > 0 ? score / maxScore : 0;
    for (const rank of ['A', 'B']) if (ratio >= CONFIG.RANK_THRESHOLDS[rank]) return rank;
    return 'C';
  }

  dropBlock() {
    if (this.state === 'playing' && this.currentBlock?.state === BlockState.SWINGING) {
      this.currentBlock.drop();
      this.character.prepareJump();
      soundManager.play('drop');
    }
  }

  loop(timestamp) {
    const elapsed = this.lastTime == null ? 0 : Math.max(0, (timestamp - this.lastTime) / 1000);
    // Only physics needs a small step cap. A cinematic follows wall time even
    // on slow frames; visibilitychange resets the origin when returning to tab.
    const dt = this.state === 'outro' ? elapsed : Math.min(elapsed, .1);
    this.lastTime = timestamp;
    this.update(dt);
    this.render();
    requestAnimationFrame(this.frame);
  }

  update(dt) {
    if (this.state === 'outro') {
      if (!document.hidden) {
        this.outro.update(dt); this.syncOutroUI();
        if (this.outro.done) this.finishOutro();
      }
      return;
    }
    if (this.state !== 'playing') {
      // Finish the last celebratory hop beneath the result; settings/pause freeze it.
      if (['result', 'victory'].includes(this.state)) this.character.update(dt);
      return;
    }
    this.character.update(dt);
    const top = this.landedBlocks[this.landedBlocks.length - 1];
    const block = this.currentBlock;
    if (!top || !block) return;
    const previous = { x: block.x, y: block.y };
    const previousTargetX = top.x;
    for (const cue of this.hazards.update(dt, this.currentLevel, block, top.y, this.floor, this.camera.y, top) || []) soundManager.play(cue);
    this.applyTowerSway();
    block.disturbance=this.currentLevel===3?this.hazards.impacts.intensity:0;
    this.hazardHintTime = Math.max(0,(this.hazardHintTime || 0)-dt);
    this.memoryHintTime = Math.max(0,(this.memoryHintTime || 0)-dt);
    this.instabilityHintTime = Math.max(0,(this.instabilityHintTime || 0)-dt);
    this.narrationTime = Math.max(0,(this.narrationTime || 0)-dt);
    if (this.narrationTime === 0) this.ui.narration.classList.remove('show');
    this.updateHazardHint();
    this.updateWindHUD();
    this.stars.update(dt);
    if (block.state === BlockState.SWINGING) block.pivotY = this.camera.y + CONFIG.ROPE_PIVOT_SCREEN_Y;
    block.update(dt);
    if (block.isFalling()) {
      // Stop the swept path at the landing plane: never collect through the tower.
      block.clipToLanding(top, previous, previousTargetX);
      if (block.x <= 0 || block.x + block.width >= CONFIG.CANVAS_WIDTH) {
        this.handleMiss('CHẠM VIỀN! (-1 TIM)', true);
        return;
      }
      const collected = this.stars.checkCollision(block, previous);
      if (collected) {
        soundManager.play('star');
        this.showFeedback(`+${collected} SAO KÝ ỨC! ⭐`);
        this.updateHUD();
      }
      const landing = block.checkLanding(top);
      if (landing?.success) {
        soundManager.play('land');
        this.showFeedback(`${landing.feedback} (${Math.round(landing.ratio * 100)}%)`);
        this.landedBlocks.push(block);
        this.character.jumpTo(block);
        const target = CONFIG.LEVELS[this.currentLevel].targetBlocks;
        const scoring = this.floor < target;
        if (scoring) this.floor++;
        if(this.currentLevel===3&&this.floor===CONFIG.METEOR_IMPACT.startFloor)this.hazardHintTime=6;
        if (scoring) this.score += landing.score;
        if (scoring) this.cumulativeInstability += Math.max(0, 0.95 - landing.ratio) * 0.4;
        if (this.floor >= target && this.stars.collectedCount === 3) this.handleLevelCompletion();
        else this.spawnNextBlock();
        this.updateHUD();
      } else if (landing) this.handleMiss('TRƯỢT ĐẾ! (-1 TIM)');
    }
    this.camera.update(this.landedBlocks[this.landedBlocks.length - 1].y, dt);
    this.bg.update(dt,this.currentLevel,this.floor);
    if (this.currentBlock?.state === BlockState.SWINGING) {
      this.currentBlock.pivotY = this.camera.y + CONFIG.ROPE_PIVOT_SCREEN_Y;
      this.currentBlock.calculateArcPosition();
    }
  }

  handleLevelCompletion() {
    if (this.state !== 'playing') return;
    const maxScore = CONFIG.LEVELS[this.currentLevel].targetBlocks * 10;
    const rank = this.evaluateRank(this.score, maxScore);
    const stars = this.stars.collectedCount;
    this.runResults[this.currentLevel] = { score: this.score, rank, stars };
    const saved = this.storage.recordMapResult(this.currentLevel, this.score, rank, stars);
    this.lastResultSaved = saved;
    if (this.currentLevel === 3 && stars === 3 && this.floor >= CONFIG.LEVELS[3].targetBlocks) {
      this.startOutro();
      return;
    }
    this.setState('result');
    this.ui.endRunScope.classList.add('hidden');
    this.ui.btnResultHome.classList.remove('hidden');
    this.ui.endTitle.textContent = rank === 'S' && stars === 3
      ? `HOÀN THÀNH XUẤT SẮC MAP ${this.currentLevel}!` : `KẾT THÚC MAP ${this.currentLevel}`;
    this.ui.endStars.innerHTML = `<div class="end-star-icons">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <div>XẾP HẠNG: <span class="rank-badge rank-${rank.toLowerCase()}">${rank}</span></div>`;
    const displayedPercent = Math.round(this.score / maxScore * 1000) / 10;
    this.ui.endScore.textContent = `Điểm kỹ năng: ${this.score}/${maxScore} (${String(displayedPercent).replace('.', ',')}%)`;
    this.showRankProgress(this.currentLevel, this.score);
    const message = stars === 3
      ? (rank === 'S' ? 'Đã đạt hạng S và thu đủ 3/3 Sao Ký Ức!' : 'Đủ 3/3 sao để tiếp tục hành trình.')
      : `Bạn có ${stars}/3 sao. Cần đủ 3 sao để tiếp tục; hạng S được ghi nhận riêng.`;
    this.ui.endHint.textContent = saved ? message : `${message} Trình duyệt chưa lưu được tiến trình; bạn vẫn có thể chơi tiếp trong phiên này.`;
    this.ui.btnNext.disabled = stars !== 3;
    this.ui.btnNext.classList[stars === 3 ? 'remove' : 'add']('disabled');
    this.ui.btnNext.textContent = stars !== 3 ? 'CẦN THU ĐỦ 3 SAO 🔒'
      : this.currentLevel < 3 ? `SANG MAP ${this.currentLevel + 1} ❯` : 'XEM KẾT THÚC';
    this.ui.btnReplay.textContent = rank === 'S' ? 'CHƠI LẠI MÀN NÀY' : 'CHƠI LẠI ĐỂ LẤY HẠNG S';
    this.ui.endModal.classList.remove('hidden');
    this.updateMenu();
    (this.ui.btnNext.disabled?this.ui.btnReplay:this.ui.btnNext).focus();
  }

  advanceLevel() {
    if (this.state === 'victory') {
      this.runResults = {};
      this.showMainMenu();
      return;
    }
    if (this.state !== 'result' || this.stars.collectedCount !== 3) return;
    const next = this.currentLevel + 1;
    if (this.currentLevel < 3) {
      if (!this.storage.isLevelUnlocked(next)) return;
      this.showMemory(next);
    } else {
      this.startOutro();
    }
  }

  startOutro() {
    if (!['playing', 'result'].includes(this.state) || this.currentLevel !== 3 || this.stars.collectedCount !== 3 || this.floor < CONFIG.LEVELS[3].targetBlocks) return;
    this.clearRunTimers(); this.cancelStoryVideo();
    this.ui.endModal.classList.add('hidden');
    this.ui.feedback.classList.remove('show');
    this.outro.start(); this.outroCaptionIndex = -1; this.lastTime = null;
    this.setState('outro'); this.syncOutroUI(); this.ui.btnSkipOutro?.focus();
  }

  syncOutroUI() {
    const { index } = this.outro.phase;
    if (this.outroCaptionIndex !== index) {
      this.outroCaptionIndex = index;
      if (this.ui.outroCaption) this.ui.outroCaption.textContent = this.outro.captions[index];
      if (this.ui.outroCounter) this.ui.outroCounter.textContent = `${index + 1} / 5`;
      if (this.ui.btnNextOutro) this.ui.btnNextOutro.textContent = index === 4 ? 'KẾT THÚC' : 'TIẾP';
    }
    if (this.ui.outroCaption) this.ui.outroCaption.style.opacity = String(this.outro.captionOpacity);
  }

  nextOutro() {
    if (this.state !== 'outro') return;
    this.outro.next(); this.syncOutroUI();
    if (this.outro.done) this.finishOutro();
  }

  finishOutro() {
    if (this.state !== 'outro') return;
    this.outro.finish(); this.showMemory();
  }

  showMemory(next = null) {
    this.pendingNextLevel = next;
    this.setState('memory');
    this.ui.endModal.classList.add('hidden');
    const memory = this.memoryTexts[this.currentLevel];
    this.ui.memoryTitle.textContent = memory.title;
    this.ui.memoryDesc.textContent = memory.desc;
    this.ui.memoryImg.classList.add('hidden');
    this.ui.memoryFallback.classList.remove('hidden');
    const request = this.memoryRequestId;
    const active=()=>request===this.memoryRequestId && (this.state==='memory'
      || ['settings','quit'].includes(this.state)&&this.settingsReturnState==='memory');
    this.ui.memoryImg.onload = () => {
      if (!active()) return;
      this.ui.memoryImg.classList.remove('hidden');
      this.ui.memoryFallback.classList.add('hidden');
    };
    this.ui.memoryImg.onerror = () => {
      if (!active()) return;
      this.ui.memoryImg.classList.add('hidden');
      this.ui.memoryFallback.classList.remove('hidden');
    };
    const image = ASSETS.STORY_IMAGES[this.currentLevel === 1 ? 'page4' : this.currentLevel===2 ? 'page5' : 'page6'];
    this.ui.btnCloseMemory.textContent=this.currentLevel===3?'XEM TỔNG KẾT':'TIẾP TỤC HÀNH TRÌNH';
    this.ui.memoryImg.alt = memory.alt;
    if (image) this.ui.memoryImg.src = image;
    else this.ui.memoryImg.removeAttribute('src');
    if(image && this.ui.memoryImg.complete && this.ui.memoryImg.naturalWidth>0)this.ui.memoryImg.onload();
    this.ui.memoryModal.classList.remove('hidden');
    this.ui.btnCloseMemory.focus();
  }

  showVictoryScreen() {
    this.ui.memoryModal.classList.add('hidden');
    this.setState('victory');
    const levels = Object.keys(CONFIG.LEVELS).map(Number).filter(level => this.runResults[level]).sort((a,b)=>a-b);
    const allS = levels.length === Object.keys(CONFIG.LEVELS).length && levels.every(level => this.runResults[level].rank === 'S');
    this.ui.endTitle.textContent = allS ? 'HOÀN THÀNH HẠNG S TẤT CẢ MAP!' : 'ĐÃ ĐI HẾT HÀNH TRÌNH!';
    const result = this.runResults[3];
    const rank = result?.rank || this.evaluateRank(this.score, CONFIG.LEVELS[3].targetBlocks * 10);
    this.ui.endStars.innerHTML = `<div class="end-star-icons">⭐⭐⭐</div><div>MAP 3 · ${result?.score ?? this.score}/300 ĐIỂM</div><div>XẾP HẠNG: <span class="rank-badge rank-${rank.toLowerCase()}">${rank}</span></div>`;
    const total = levels.reduce((sum, level) => sum + this.runResults[level].score, 0);
    const maxTotal = levels.reduce((sum, level) => sum + CONFIG.LEVELS[level].targetBlocks * 10, 0);
    this.ui.endScore.textContent = `Tổng điểm lượt chơi: ${total}/${maxTotal}`;
    this.ui.endRunScope.textContent = levels.length === 3
      ? 'Đã chơi đủ 3/3 map trong lượt này.'
      : `Đã chơi ${levels.length}/3 map: ${levels.map(level=>`Map ${level}`).join(', ')}.\nTổng điểm chỉ tính các map đã chơi.`;
    this.ui.endRunScope.classList.remove('hidden');
    this.showRankProgress(3, result?.score ?? this.score, 'Map 3 · ');
    this.ui.endHint.textContent = this.lastResultSaved === false
      ? `${NARRATIVE.finalLine}\nTrình duyệt chưa lưu được tiến trình; kết quả vẫn còn trong phiên này.` : NARRATIVE.finalLine;
    this.ui.btnReplay.textContent = rank === 'S' ? 'CHƠI LẠI MAP 3' : 'MAP 3 · CHƠI LẠI LẤY HẠNG S';
    this.ui.btnResultHome.classList.add('hidden');
    this.ui.btnNext.textContent = 'VỀ CHỌN MAP';
    this.ui.btnNext.disabled = false;
    this.ui.btnNext.classList.remove('disabled');
    this.ui.endModal.classList.remove('hidden');
    this.ui.btnNext.focus();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.setState('paused');
      this.ui.pauseOverlay?.classList.remove('hidden');
      this.ui.btnResume?.focus();
    } else if (this.state === 'paused' && !document.hidden) {
      this.setState('playing');
      this.lastTime = null;
      this.ui.pauseOverlay?.classList.add('hidden');
      this.canvas.focus();
    }
  }

  // Optional video support also preserves the Hanari05 intro/outro flow.
  playStoryVideo(type, onComplete) {
    this.cancelStoryVideo();
    const src = ASSETS.VIDEOS?.[type];
    if (!src || !this.ui.video || !this.ui.videoOverlay) {
      onComplete();
      return;
    }
    const token = this.videoToken;
    this.videoCallback = onComplete;
    this.setState('video');
    this.ui.videoOverlay.classList.remove('hidden');
    this.videoEndHandler = () => this.finishVideo(token);
    this.ui.video.addEventListener('ended', this.videoEndHandler);
    this.ui.video.addEventListener('error', this.videoEndHandler);
    this.videoAbort = new AbortController();
    this.videoTimeout = setTimeout(() => this.finishVideo(token), 8000);
    fetch(src, { method: 'HEAD', signal: this.videoAbort.signal }).then(response => {
      if (token !== this.videoToken || !this.videoCallback) return;
      if (!response.ok) return this.finishVideo(token);
      this.ui.video.src = src;
      return this.ui.video.play().then(() => {
        if (token === this.videoToken) clearTimeout(this.videoTimeout);
      });
    }).catch(() => this.finishVideo(token));
  }

  finishVideo(token) {
    if (token !== this.videoToken || !this.videoCallback) return;
    const callback = this.videoCallback;
    this.cancelStoryVideo();
    callback();
  }

  cancelStoryVideo() {
    this.videoToken++;
    this.videoCallback = null;
    clearTimeout(this.videoTimeout);
    this.videoAbort?.abort();
    if (this.ui?.video) {
      if (this.videoEndHandler) {
        this.ui.video.removeEventListener('ended', this.videoEndHandler);
        this.ui.video.removeEventListener('error', this.videoEndHandler);
      }
      this.ui.video.pause();
      this.ui.video.removeAttribute('src');
    }
    this.ui?.videoOverlay?.classList.add('hidden');
  }

  clearRunTimers() {
    for (const timer of [this.feedbackTimer, this.shakeTimer, this.edgeTimer]) clearTimeout(timer);
    this.narrationTime = 0;
    this.ui.narration.classList.remove('show');
  }

  showRankProgress(level, score, prefix = '') {
    const maxScore = CONFIG.LEVELS[level].targetBlocks * 10;
    const target = rankSTarget(maxScore), missing = Math.max(0, target - score);
    this.ui.endRankProgress.textContent = prefix + (missing > 0
      ? `Còn thiếu ${missing} điểm để đạt hạng S · Mốc ${target}/${maxScore}`
      : `Đã đạt hạng S · Mốc ${target}/${maxScore} điểm`);
    this.ui.endRankProgress.classList.remove('hidden');
    this.ui.endRankProgress.classList[missing === 0 ? 'add' : 'remove']('rank-achieved');
  }

  showNarration(text, duration = 3400) {
    this.ui.narration.textContent = text.split(/\r?\n/).map(line=>line.replace(/\s+/g,' ').trim()).join('\n').trim();
    this.narrationTime = duration / 1000;
    this.ui.narration.classList.add('show');
  }

  showFeedback(text, duration = 650) {
    this.ui.feedback.textContent = text.replace(/\s+/g, ' ').trim();
    this.ui.feedback.classList.add('show');
    clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => this.ui.feedback.classList.remove('show'), duration);
  }

  updateHUD() {
    const recovering = this.floor >= CONFIG.LEVELS[this.currentLevel].targetBlocks && this.stars.collectedCount < 3;
    this.ui.floorLabel.textContent = recovering ? 'ĐỦ TẦNG' : 'TẦNG';
    this.ui.floorProgress.classList[recovering ? 'add' : 'remove']('hidden');
    this.ui.floor.textContent = this.floor;
    this.ui.target.textContent = CONFIG.LEVELS[this.currentLevel].targetBlocks;
    this.ui.score.textContent = this.score;
    this.ui.hearts.textContent = '❤️'.repeat(Math.max(0, this.lives));
    this.ui.stars.textContent = `${this.stars.collectedCount}/3`;
    this.ui.levelTitle.textContent = `MAP ${this.currentLevel}: ${CONFIG.LEVELS[this.currentLevel].name.toUpperCase()}`;
    this.updateWindHUD();
    this.updateHazardHint();
  }

  updateWindHUD() {
    const element = this.ui.wind;
    if (!element) return;
    element.classList[this.currentLevel === 2 ? 'remove' : 'add']('hidden');
    if (this.currentLevel !== 2) return;
    const indicator = this.hazards.storm.indicator;
    if (element.textContent !== indicator.text) {
      element.textContent = indicator.text;
      element.setAttribute('aria-label', indicator.description);
      element.setAttribute('title', indicator.description);
    }
  }

  updateHazardHint() {
    const hint = this.ui.hazardHint;
    if (!hint) return;
    const recovering = this.floor >= CONFIG.LEVELS[this.currentLevel].targetBlocks && this.stars.collectedCount < 3;
    const memory = this.memoryHintTime > 0;
    if (!this.instabilityHintShown && this.cumulativeInstability >= .4 && !memory && !recovering && this.hazardHintTime <= 0) {
      this.instabilityHintShown = true;
      this.instabilityHintTime = 6;
    }
    const unstable = this.instabilityHintTime > 0;
    hint.classList[recovering || memory || unstable || ([2,3].includes(this.currentLevel) && this.hazardHintTime > 0) ? 'remove' : 'add']('hidden');
    const copy = recovering ? `ĐÃ ĐỦ TẦNG · CÒN ${3-this.stars.collectedCount} SAO\nXếp tiếp để nhặt · Không cộng điểm.`
      : memory ? this.memoryHintText : unstable ? 'Xếp lệch làm dây lắc nhanh hơn.\nCăn thẳng để giữ nhịp.' : this.currentLevel === 3
      ? (this.floor>=CONFIG.METEOR_IMPACT.startFloor
        ? 'Rung tăng theo tầng.\nChờ nhịp dịu rồi thả.'
        : 'Lực hút kéo về tâm.\nSao băng từ tầng 6.')
      : 'Gió lệch đường rơi.\nHải âu đẩy khối.';
    if (hint.textContent !== copy) hint.textContent = copy;
  }

  render() {
    const scene=['settings','quit'].includes(this.state)?this.settingsReturnState:this.state;
    // These full-screen views are opaque; do not redraw a hidden game underneath.
    if(['intro','story','start','loading'].includes(scene))return;
    if (this.state === 'outro' || (this.outro.done && ['memory','victory'].includes(scene))) {
      this.outro.render(this.ctx); return;
    }
    this.bg.render(this.ctx, this.camera, this.currentLevel, this.floor);
    this.hazards.render(this.ctx, this.camera, this.currentLevel);
    this.stars.render(this.ctx, this.camera);
    for (const block of this.landedBlocks) block.render(this.ctx, this.camera);
    if(this.currentBlock?.state!==BlockState.LANDED)this.currentBlock?.render(this.ctx, this.camera);
    this.character.render(this.ctx, this.camera);
    this.hazards.renderFeedback(this.ctx, this.camera, this.currentLevel);
  }

  applyTowerSway() {
    if (this.currentLevel !== 3 || !this.landedBlocks.length) return;
    const oldShift = this.towerShift || 0;
    // Move the tower as one body: preserve all existing overlaps and keep it
    // inside the canvas. This is real support motion, shared by drawing and collision.
    const minShift = Math.max(...this.landedBlocks.map(b => 1 - (b.x - oldShift)));
    const maxShift = Math.min(...this.landedBlocks.map(b => CONFIG.CANVAS_WIDTH - 1 - (b.x - oldShift + b.width)));
    const shift = Math.max(minShift, Math.min(maxShift, this.hazards.impacts.towerOffset));
    const dx = shift - oldShift;
    if (dx === 0) return;
    for (const block of this.landedBlocks) block.x += dx;
    for (const point of new Set([this.character.position, this.character.from, this.character.target])) point.x += dx;
    this.towerShift = shift;
  }

  handleMiss(reason, isWallHit = false) {
    if (this.state !== 'playing') return;
    soundManager.play('miss');
    clearTimeout(this.shakeTimer);
    this.container.classList.remove('shake-screen');
    void this.container.offsetWidth;
    this.container.classList.add('shake-screen');
    this.shakeTimer = setTimeout(() => this.container.classList.remove('shake-screen'), 360);
    if (isWallHit) {
      this.ui.edgeOverlay.classList.add('show');
      clearTimeout(this.edgeTimer);
      this.edgeTimer = setTimeout(() => this.ui.edgeOverlay.classList.remove('show'), 450);
    }
    this.lives--;
    this.showFeedback(reason);
    this.updateHUD();
    if (this.lives > 0) this.spawnNextBlock();
    else {
      this.setState('gameover');
      this.showFeedback('THẤT BẠI - HẾT MẠNG!');
      if (this.ui.loseScore) this.ui.loseScore.textContent = `Map ${this.currentLevel} · ${this.floor} tầng · ${this.score} điểm · ${this.stars.collectedCount}/3 sao`;
      this.ui.btnLoseReplay?.focus();
    }
  }
}

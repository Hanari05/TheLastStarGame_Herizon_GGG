// Share downloads between Canvas rendering, scene preparation and DOM images.
export class SafeAssetLoader {
  constructor() {
    this.images = new Map();
    this.pending = new Map();
  }

  getImage(src, { priority = 'auto' } = {}) {
    if (!src) return null;
    if (this.images.has(src)) {
      const image = this.images.get(src);
      if (priority === 'high') image.fetchPriority = 'high';
      return image;
    }
    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = priority;
    let finish;
    const pending = new Promise(resolve => { finish = resolve; });
    this.images.set(src, image);
    this.pending.set(src, pending);
    image.onload = async () => {
      // Download completion alone does not mean the pixels are ready to draw.
      try { await image.decode?.(); } catch { /* onload already confirmed a valid image. */ }
      image.isLoaded = true;
      finish(true);
    };
    image.onerror = () => { image.isLoaded = false; image.assetError = true; finish(false); };
    image.src = src;
    if (image.complete && image.naturalWidth > 0) {
      if (image.decode) void image.onload();
      else { image.isLoaded = true; finish(true); }
    }
    return image;
  }

  ready(sources) {
    return sources.every(src => this.getImage(src)?.isLoaded);
  }

  async preload(sources, { priority = 'low', onProgress = () => {}, timeout = 15000 } = {}) {
    const unique = [...new Set(sources.filter(Boolean))];
    let loaded = 0;
    onProgress(0, unique.length);
    await Promise.all(unique.map(async src => {
      if (this.images.get(src)?.assetError) this.images.delete(src);
      const image = this.getImage(src, { priority });
      if (!image.isLoaded) {
        let timer;
        try {
          const ok = await Promise.race([
            this.pending.get(src),
            new Promise(resolve => { timer = setTimeout(() => resolve(false), timeout); })
          ]);
          if (!ok) throw new Error(`Image unavailable: ${src}`);
        } finally { clearTimeout(timer); }
      }
      onProgress(++loaded, unique.length);
    }));
  }

  warm(sources) {
    void this.preload(sources).catch(() => {});
  }
}

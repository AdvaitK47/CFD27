export type SfxKey =
  | 'btn_click'
  | 'advance_click'
  | 'date_tick'
  | 'news_alert'
  | 'match_win'
  | 'match_loss'
  | 'season_end';

const MUSIC_PREF_KEY = 'cfd_audio_music_enabled_v1';
const SFX_PREF_KEY = 'cfd_audio_sfx_enabled_v1';

const CREATOR_BGM_VOLUME = 0.25;
const DEFAULT_SFX_VOLUME = 0.6;

const SFX_PATHS: Record<SfxKey, { src: string; volume: number }> = {
  btn_click: { src: '/sounds/btn_click.mp3', volume: 0.55 },
  advance_click: { src: '/sounds/advance_click.mp3', volume: 0.65 },
  date_tick: { src: '/sounds/date_tick.mp3', volume: 0.42 },
  news_alert: { src: '/sounds/news_alert.mp3', volume: 0.62 },
  match_win: { src: '/sounds/match_win.mp3', volume: 0.65 },
  match_loss: { src: '/sounds/match_loss.mp3', volume: 0.6 },
  season_end: { src: '/sounds/season_end.mp3', volume: 0.68 },
};

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function writeBoolPref(key: string, val: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, String(val));
    }
  } catch {
    // Ignore storage restriction
  }
}

class SoundManager {
  private musicEnabled: boolean = readBoolPref(MUSIC_PREF_KEY, true);
  private sfxEnabled: boolean = readBoolPref(SFX_PREF_KEY, true);

  private bgmAudio: HTMLAudioElement | null = null;
  private bgmBroken = false;
  private shouldPlayCreatorBgm = false;
  private fadeTimer: number | null = null;

  private sfxCache = new Map<SfxKey, HTMLAudioElement>();
  private brokenSfx = new Set<SfxKey>();
  private preloaded = false;
  private unlocked = false;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupUnlockHandlers();
    }
  }

  private setupUnlockHandlers(): void {
    const unlock = () => {
      this.unlocked = true;
      this.ensurePreloaded();
      if (this.shouldPlayCreatorBgm && this.musicEnabled) {
        this.playCreatorBgmNow();
      }
    };

    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  }

  private ensurePreloaded(): void {
    if (this.preloaded || typeof Audio === 'undefined') return;
    this.preloaded = true;

    try {
      const bgm = new Audio('/sounds/bgm_creator.mp3');
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.volume = CREATOR_BGM_VOLUME;
      bgm.addEventListener('error', () => {
        this.bgmBroken = true;
      });
      this.bgmAudio = bgm;
    } catch {
      this.bgmBroken = true;
    }

    (Object.keys(SFX_PATHS) as SfxKey[]).forEach((key) => {
      try {
        const cfg = SFX_PATHS[key];
        const el = new Audio(cfg.src);
        el.preload = 'auto';
        el.volume = cfg.volume ?? DEFAULT_SFX_VOLUME;
        el.addEventListener('error', () => {
          this.brokenSfx.add(key);
        });
        this.sfxCache.set(key, el);
      } catch {
        this.brokenSfx.add(key);
      }
    });
  }

  private notify(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // Ignore subscriber error
      }
    });
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  setMusicEnabled(enabled: boolean): void {
    if (this.musicEnabled === enabled) return;
    this.musicEnabled = enabled;
    writeBoolPref(MUSIC_PREF_KEY, enabled);

    if (!enabled) {
      this.clearFadeTimer();
      try {
        this.bgmAudio?.pause();
      } catch {
        // Ignore
      }
    } else if (this.shouldPlayCreatorBgm) {
      this.playCreatorBgmNow();
    }
    this.notify();
  }

  setSfxEnabled(enabled: boolean): void {
    if (this.sfxEnabled === enabled) return;
    this.sfxEnabled = enabled;
    writeBoolPref(SFX_PREF_KEY, enabled);
    this.notify();
  }

  toggleMusic(): void {
    this.setMusicEnabled(!this.musicEnabled);
  }

  toggleSfx(): void {
    this.setSfxEnabled(!this.sfxEnabled);
  }

  private clearFadeTimer(): void {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private playCreatorBgmNow(): void {
    this.ensurePreloaded();
    if (!this.musicEnabled || this.bgmBroken || !this.bgmAudio) return;

    this.clearFadeTimer();
    const bgm = this.bgmAudio;
    if (!bgm.paused) {
      bgm.volume = CREATOR_BGM_VOLUME;
      return;
    }

    try {
      bgm.volume = 0.04;
      const playPromise = bgm.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this.unlocked = true;
            this.fadeVolumeTo(CREATOR_BGM_VOLUME, 450);
          })
          .catch(() => {
            // Autoplay blocked until first interaction; unlock listener will retry
          });
      } else {
        this.fadeVolumeTo(CREATOR_BGM_VOLUME, 450);
      }
    } catch {
      // Fail silently
    }
  }

  private fadeVolumeTo(target: number, durationMs: number, onDone?: () => void): void {
    if (!this.bgmAudio || typeof window === 'undefined') {
      onDone?.();
      return;
    }
    this.clearFadeTimer();
    const bgm = this.bgmAudio;
    const startVol = bgm.volume;
    const steps = Math.max(1, Math.round(durationMs / 40));
    let step = 0;

    this.fadeTimer = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      bgm.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * t));
      if (t >= 1) {
        this.clearFadeTimer();
        onDone?.();
      }
    }, 40);
  }

  startCreatorBgm(): void {
    this.shouldPlayCreatorBgm = true;
    this.ensurePreloaded();
    if (!this.musicEnabled) return;
    if (this.unlocked || typeof document === 'undefined') {
      this.playCreatorBgmNow();
    } else {
      // Attempt immediately in case browser permits autoplay; fallback unlock handles first click
      this.playCreatorBgmNow();
    }
  }

  stopCreatorBgm(): void {
    this.shouldPlayCreatorBgm = false;
    if (!this.bgmAudio || this.bgmAudio.paused) {
      this.clearFadeTimer();
      return;
    }

    this.fadeVolumeTo(0, 420, () => {
      try {
        if (this.bgmAudio) {
          this.bgmAudio.pause();
          this.bgmAudio.currentTime = 0;
          this.bgmAudio.volume = CREATOR_BGM_VOLUME;
        }
      } catch {
        // Ignore
      }
    });
  }

  playSfx(key: SfxKey): void {
    if (!this.sfxEnabled || this.brokenSfx.has(key) || typeof Audio === 'undefined') return;
    this.ensurePreloaded();

    const base = this.sfxCache.get(key);
    if (!base || this.brokenSfx.has(key)) return;

    const targetVol = SFX_PATHS[key].volume ?? DEFAULT_SFX_VOLUME;

    try {
      // Clone node for overlapping rapid sounds (clicks / calendar ticks)
      const shouldClone = key === 'btn_click' || key === 'date_tick' || key === 'advance_click';
      if (shouldClone) {
        const instance = base.cloneNode(true) as HTMLAudioElement;
        instance.volume = targetVol;
        instance.addEventListener('error', () => {
          this.brokenSfx.add(key);
        });
        const p = instance.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      } else {
        base.pause();
        base.currentTime = 0;
        base.volume = targetVol;
        const p = base.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    } catch {
      // Fail silently
    }
  }
}

export const soundManager = new SoundManager();

// Unified playback engine.
//
// Plays full-length tracks through MusicKit JS once the user connects their
// Apple Music account; otherwise (or if full playback fails) falls back to the
// 30-second catalog preview via a plain HTML5 <audio> element. State is exposed
// to React through useSyncExternalStore.

import { useSyncExternalStore } from "react";

import { configureMusicKit, type MusicKitInstance, type Track } from "./apple-music";

export type RepeatMode = "off" | "all" | "one";

export interface PlayerState {
  queue: Track[];
  index: number;
  isPlaying: boolean;
  isLoading: boolean;
  positionMs: number;
  durationMs: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Authorized to Apple Music (full playback available). */
  connected: boolean;
  /** Current track is playing full-length via MusicKit (vs a 30s preview). */
  fullPlayback: boolean;
}

type MkStateEvent = { state?: number };

// MusicKit PlaybackStates we care about.
const MK_PLAYING = 2;
const MK_PAUSED = 3;
const MK_STOPPED = 4;
const MK_ENDED = 5;
const MK_COMPLETED = 10;

const initialState: PlayerState = {
  queue: [],
  index: -1,
  isPlaying: false,
  isLoading: false,
  positionMs: 0,
  durationMs: 0,
  volume: 0.8,
  shuffle: false,
  repeat: "off",
  connected: false,
  fullPlayback: false,
};

class PlayerEngine {
  private state: PlayerState = initialState;
  private listeners = new Set<() => void>();
  private audio: HTMLAudioElement | null = null;
  private music: MusicKitInstance | null = null;
  private mkListenersAttached = false;
  private usingMusicKit = false;

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  };

  getSnapshot = (): PlayerState => this.state;

  private set(patch: Partial<PlayerState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    const audio = new Audio();
    audio.volume = this.state.volume;
    audio.addEventListener("timeupdate", () => {
      if (!this.usingMusicKit) this.set({ positionMs: audio.currentTime * 1000 });
    });
    audio.addEventListener("loadedmetadata", () => {
      if (!this.usingMusicKit) this.set({ durationMs: audio.duration * 1000 });
    });
    audio.addEventListener("play", () => {
      if (!this.usingMusicKit) this.set({ isPlaying: true });
    });
    audio.addEventListener("pause", () => {
      if (!this.usingMusicKit && !audio.ended) this.set({ isPlaying: false });
    });
    audio.addEventListener("ended", () => {
      if (!this.usingMusicKit) this.handleEnded();
    });
    this.audio = audio;
    return audio;
  }

  private attachMusicKitListeners(): void {
    if (this.mkListenersAttached || !this.music) return;
    const m = this.music;
    m.addEventListener("playbackTimeDidChange", () => {
      if (this.usingMusicKit) {
        this.set({
          positionMs: m.currentPlaybackTime * 1000,
          durationMs: m.currentPlaybackDuration * 1000,
        });
      }
    });
    m.addEventListener("playbackStateDidChange", (e: unknown) => {
      if (!this.usingMusicKit) return;
      const state = (e as MkStateEvent)?.state;
      if (state === MK_PLAYING) this.set({ isPlaying: true, isLoading: false });
      else if (state === MK_PAUSED || state === MK_STOPPED) this.set({ isPlaying: false });
      else if (state === MK_COMPLETED || state === MK_ENDED) this.handleEnded();
    });
    this.mkListenersAttached = true;
  }

  playQueue(tracks: Track[], startIndex = 0): void {
    this.set({ queue: tracks, index: startIndex });
    void this.playCurrent();
  }

  private async playCurrent(): Promise<void> {
    const track = this.state.queue[this.state.index];
    if (!track) return;
    this.set({ isLoading: true, positionMs: 0, durationMs: 0 });

    // Stop whichever engine was previously active.
    if (this.music) {
      try {
        this.music.stop();
      } catch {
        /* ignore */
      }
    }
    if (this.audio) this.audio.pause();

    if (this.state.connected && this.music) {
      try {
        await this.music.setQueue({ song: track.id, startPlaying: false });
        await this.music.play();
        this.usingMusicKit = true;
        this.set({ isLoading: false, fullPlayback: true, isPlaying: true });
        return;
      } catch {
        // Subscription missing or playback blocked — fall back to preview.
      }
    }

    this.usingMusicKit = false;
    if (!track.previewUrl) {
      this.set({ isLoading: false, isPlaying: false, fullPlayback: false });
      return;
    }
    const audio = this.ensureAudio();
    audio.src = track.previewUrl;
    audio.currentTime = 0;
    try {
      await audio.play();
      this.set({ isLoading: false, fullPlayback: false });
    } catch {
      this.set({ isLoading: false, isPlaying: false });
    }
  }

  togglePlay(): void {
    if (this.state.index < 0) return;
    if (this.usingMusicKit && this.music) {
      if (this.state.isPlaying) {
        this.music.pause();
        this.set({ isPlaying: false });
      } else {
        void this.music.play();
        this.set({ isPlaying: true });
      }
      return;
    }
    const audio = this.audio;
    if (!audio) {
      void this.playCurrent();
      return;
    }
    if (this.state.isPlaying) audio.pause();
    else void audio.play();
  }

  seek(ms: number): void {
    if (this.usingMusicKit && this.music) {
      void this.music.seekToTime(ms / 1000);
      this.set({ positionMs: ms });
      return;
    }
    if (this.audio) {
      this.audio.currentTime = ms / 1000;
      this.set({ positionMs: ms });
    }
  }

  setVolume(volume: number): void {
    const v = Math.min(1, Math.max(0, volume));
    this.set({ volume: v });
    if (this.audio) this.audio.volume = v;
    if (this.music) this.music.volume = v;
  }

  toggleShuffle(): void {
    this.set({ shuffle: !this.state.shuffle });
  }

  cycleRepeat(): void {
    const order: RepeatMode[] = ["off", "all", "one"];
    const next = order[(order.indexOf(this.state.repeat) + 1) % order.length];
    this.set({ repeat: next });
  }

  private pickNextIndex(auto: boolean): number | null {
    const n = this.state.queue.length;
    if (n === 0) return null;
    if (this.state.shuffle) {
      if (n === 1) return 0;
      let r = this.state.index;
      while (r === this.state.index) r = Math.floor(Math.random() * n);
      return r;
    }
    const next = this.state.index + 1;
    if (next < n) return next;
    if (this.state.repeat === "all") return 0;
    return auto ? null : 0;
  }

  next(auto = false): void {
    const idx = this.pickNextIndex(auto);
    if (idx === null) {
      this.set({ isPlaying: false });
      return;
    }
    this.set({ index: idx });
    void this.playCurrent();
  }

  prev(): void {
    if (this.state.positionMs > 3000) {
      this.seek(0);
      return;
    }
    const prev = this.state.index - 1;
    const idx = prev >= 0 ? prev : this.state.repeat === "all" ? this.state.queue.length - 1 : 0;
    this.set({ index: idx });
    void this.playCurrent();
  }

  private handleEnded(): void {
    if (this.state.repeat === "one") {
      this.seek(0);
      void this.playCurrent();
      return;
    }
    this.next(true);
  }

  async connect(): Promise<void> {
    const music = await configureMusicKit();
    await music.authorize();
    this.music = music;
    this.attachMusicKitListeners();
    music.volume = this.state.volume;
    this.set({ connected: true });
  }
}

export const player = new PlayerEngine();

export function usePlayer(): PlayerState & { currentTrack: Track | null } {
  const state = useSyncExternalStore(player.subscribe, player.getSnapshot, player.getSnapshot);
  return { ...state, currentTrack: state.index >= 0 ? (state.queue[state.index] ?? null) : null };
}

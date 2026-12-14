// 統一的播放器介面：本機 <audio>/<video> 或 YouTube
export interface MediaController {
  getTime(): number;
  getDuration(): number;
  isPlaying(): boolean;
  play(): void;
  pause(): void;
  seek(t: number): void;
  /** 0~1 */
  setVolume(v: number): void;
  getVolume(): number;
}

export function htmlController(el: HTMLMediaElement): MediaController {
  return {
    getTime: () => el.currentTime,
    getDuration: () => (isFinite(el.duration) ? el.duration : 0),
    isPlaying: () => !el.paused && !el.ended,
    play: () => void el.play().catch(() => {}),
    pause: () => el.pause(),
    seek: (t) => {
      el.currentTime = Math.max(0, t);
    },
    setVolume: (v) => {
      el.volume = Math.min(1, Math.max(0, v));
    },
    getVolume: () => el.volume,
  };
}

// ---- YouTube IFrame API ----
/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytReady: Promise<any> | null = null;
export function loadYouTubeApi(): Promise<any> {
  if (ytReady) return ytReady;
  ytReady = new Promise((resolve) => {
    if (window.YT?.Player) return resolve(window.YT);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytReady;
}

export function youtubeController(player: any): MediaController {
  let vol = 1;
  return {
    getTime: () => player.getCurrentTime?.() ?? 0,
    getDuration: () => player.getDuration?.() ?? 0,
    isPlaying: () => player.getPlayerState?.() === 1,
    play: () => player.playVideo?.(),
    pause: () => player.pauseVideo?.(),
    seek: (t) => player.seekTo?.(Math.max(0, t), true),
    setVolume: (v) => {
      vol = Math.min(1, Math.max(0, v));
      player.setVolume?.(Math.round(vol * 100));
    },
    getVolume: () => vol,
  };
}

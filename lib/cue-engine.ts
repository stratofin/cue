// 播放引擎：處理段落跳轉、切換時機、段落播完後的動作、淡出淡入
import type { MediaController } from "./media.ts";
import type { Section, Song, SwitchMode } from "./types.ts";
import { EPS, effectiveSwitchMode, neighbour, nextGridTime, sectionAt, sectionEnd } from "./engine.ts";

interface Pending {
  targetId: string;
  mode: SwitchMode;
  /** beat / bar / sectionEnd：媒體時間到這裡就切換 */
  at?: number;
  /** delay：performance.now() 到這裡就切換 */
  wallAt?: number;
}

export interface EngineSnapshot {
  currentSectionId: string | null;
  pendingSectionId: string | null;
  pendingLabel: string | null;
  playing: boolean;
  time: number;
  duration: number;
}

const MODE_LABEL: Record<SwitchMode, string> = {
  immediate: "立即",
  sectionEnd: "本段結束後",
  beat: "下一拍",
  bar: "下一小節",
  delay: "延遲",
};

export class CueEngine {
  private ctl: MediaController | null = null;
  private song: Song | null = null;
  private activeId: string | null = null;
  private pending: Pending | null = null;
  private fading = false;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private baseVolume = 1;

  setController(ctl: MediaController | null) {
    this.ctl = ctl;
    this.pending = null;
    this.activeId = null;
    this.stopFade();
  }

  setSong(song: Song | null) {
    const changed = song?.id !== this.song?.id;
    this.song = song;
    if (changed) {
      this.pending = null;
      this.activeId = null;
    } else if (this.activeId && !song?.sections.some((s) => s.id === this.activeId)) {
      this.activeId = null;
    }
  }

  private section(id: string | null | undefined): Section | null {
    if (!id || !this.song) return null;
    return this.song.sections.find((s) => s.id === id) ?? null;
  }

  private duration() {
    return this.ctl?.getDuration() ?? 0;
  }

  private fadeHalf() {
    return this.ctl?.isPlaying() ? Math.max(0, (this.song?.fadeSec ?? 0) / 2) : 0;
  }

  current(): Section | null {
    if (!this.song || !this.ctl) return null;
    return this.section(this.activeId) ?? sectionAt(this.song, this.ctl.getTime(), this.duration());
  }

  snapshot(): EngineSnapshot {
    const ctl = this.ctl;
    let pendingLabel: string | null = null;
    if (this.pending) {
      pendingLabel = MODE_LABEL[this.pending.mode];
      if (this.pending.mode === "delay" && this.pending.wallAt) {
        pendingLabel = `${Math.max(0, (this.pending.wallAt - performance.now()) / 1000).toFixed(1)} 秒後`;
      }
    }
    return {
      currentSectionId: this.current()?.id ?? null,
      pendingSectionId: this.pending?.targetId ?? null,
      pendingLabel,
      playing: ctl?.isPlaying() ?? false,
      time: ctl?.getTime() ?? 0,
      duration: this.duration(),
    };
  }

  // ---------- 指令 ----------

  /** 按下段落按鈕 */
  request(targetId: string) {
    const ctl = this.ctl;
    const song = this.song;
    const target = this.section(targetId);
    if (!ctl || !song || !target) return;

    // 已在等待同一段 → 再按一次 = 立刻跳
    if (this.pending?.targetId === targetId) return this.executeNow();

    // 沒在播放 → 直接跳過去開始播
    if (!ctl.isPlaying()) {
      this.pending = null;
      ctl.seek(target.start);
      this.activeId = target.id;
      ctl.play();
      return;
    }

    const mode = effectiveSwitchMode(song, target);
    const t = ctl.getTime();
    switch (mode) {
      case "immediate":
        this.pending = null;
        this.execute(target.id);
        return;
      case "sectionEnd": {
        const cur = this.current();
        if (!cur) return this.execute(target.id);
        this.pending = { targetId, mode, at: sectionEnd(song, cur, this.duration()) };
        return;
      }
      case "beat":
      case "bar": {
        const beats = mode === "bar" ? song.beatsPerBar : 1;
        let at = nextGridTime(t, song.bpm, song.beatOffset, beats);
        // 若離下一拍太近來不及淡出，就再等一格
        if (at - this.fadeHalf() < t) at += (60 / song.bpm) * beats;
        this.pending = { targetId, mode, at };
        return;
      }
      case "delay":
        this.pending = { targetId, mode, wallAt: performance.now() + Math.max(0, song.delaySec) * 1000 };
        return;
    }
  }

  executeNow() {
    if (!this.pending) return;
    const id = this.pending.targetId;
    this.pending = null;
    this.execute(id);
  }

  cancel() {
    this.pending = null;
  }

  next() {
    if (!this.song) return;
    const n = neighbour(this.song, this.current()?.id ?? null, 1);
    if (n) this.request(n.id);
  }

  prev() {
    if (!this.song) return;
    const n = neighbour(this.song, this.current()?.id ?? null, -1);
    if (n) this.request(n.id);
  }

  /** 回到目前段落開頭 */
  restart() {
    const cur = this.current();
    if (cur) {
      this.pending = null;
      this.execute(cur.id, false);
    }
  }

  play() {
    this.ctl?.play();
  }

  pause() {
    this.ctl?.pause();
  }

  toggle() {
    if (!this.ctl) return;
    if (this.ctl.isPlaying()) this.ctl.pause();
    else this.ctl.play();
  }

  /** 使用者拖動進度條 / 快轉 */
  seek(t: number) {
    if (!this.ctl || !this.song) return;
    this.pending = null;
    this.ctl.seek(t);
    this.activeId = sectionAt(this.song, t, this.duration())?.id ?? null;
  }

  // ---------- 內部 ----------

  private execute(targetId: string, allowFade = true) {
    const ctl = this.ctl;
    const target = this.section(targetId);
    if (!ctl || !target) return;
    const half = allowFade ? this.fadeHalf() : 0;
    if (half <= 0 || this.fading) {
      ctl.seek(target.start);
      this.activeId = target.id;
      if (!ctl.isPlaying()) ctl.play();
      return;
    }
    this.fading = true;
    this.baseVolume = ctl.getVolume() || 1;
    this.ramp(this.baseVolume, 0, half, () => {
      ctl.seek(target.start);
      this.activeId = target.id;
      this.ramp(0, this.baseVolume, half, () => {
        this.fading = false;
      });
    });
  }

  private ramp(from: number, to: number, seconds: number, done: () => void) {
    const ctl = this.ctl;
    if (!ctl) return;
    const start = performance.now();
    this.stopFade();
    this.fadeTimer = setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / (seconds * 1000));
      ctl.setVolume(from + (to - from) * p);
      if (p >= 1) {
        this.stopFade();
        done();
      }
    }, 20);
  }

  private stopFade() {
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    this.fadeTimer = null;
    if (this.fading && this.ctl) this.ctl.setVolume(this.baseVolume);
    this.fading = false;
  }

  /** 每 ~20ms 呼叫一次 */
  tick() {
    const ctl = this.ctl;
    const song = this.song;
    if (!ctl || !song || this.fading) return;
    const t = ctl.getTime();
    const dur = this.duration();
    const playing = ctl.isPlaying();

    // 1) 等待中的切換
    if (this.pending) {
      const p = this.pending;
      const half = this.fadeHalf();
      if (p.mode === "delay") {
        if (performance.now() >= (p.wallAt ?? 0)) this.executeNow();
        return;
      }
      if (!playing) return;
      if (p.at !== undefined && t >= p.at - half - EPS / 2) this.executeNow();
      return;
    }

    // 媒體播到最後會自動停止，仍要處理最後一段的「循環 / 接下一段」
    const atMediaEnd = dur > 0 && t >= dur - 0.1;
    if (!playing && !atMediaEnd) return;

    // 2) 目前段落播完後的動作
    let cur = this.section(this.activeId);
    if (cur) {
      const end = sectionEnd(song, cur, dur);
      // 使用者在別處拖動了進度 → 重新判斷所在段落
      if (t < cur.start - 0.5 || t > end + 0.5) {
        this.activeId = null;
        cur = null;
      }
    }
    if (!cur) {
      cur = sectionAt(song, t, dur);
      this.activeId = cur?.id ?? null;
      if (!cur) return;
    }

    const end = sectionEnd(song, cur, dur);
    if (!isFinite(end) || t < end - EPS) return;

    switch (cur.afterAction) {
      case "loop":
        this.execute(cur.id, false);
        break;
      case "stop":
        ctl.pause();
        ctl.seek(end);
        this.activeId = null;
        break;
      case "next": {
        const n = neighbour(song, cur.id, 1);
        if (n) this.execute(n.id, false);
        else this.activeId = null;
        break;
      }
      case "jump": {
        const target = this.section(cur.jumpTargetId);
        if (target) this.execute(target.id, false);
        else this.activeId = null;
        break;
      }
      default:
        this.activeId = null;
    }
  }
}

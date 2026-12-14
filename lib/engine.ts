// 段落時間計算（純函式，可測試）
import type { Section, Song, SwitchMode } from "./types.ts";

export const EPS = 0.04;

export function sortedSections(song: Pick<Song, "sections">): Section[] {
  return [...song.sections].sort((a, b) => a.start - b.start);
}

/** 段落的實際終點：有設定就用設定值，否則接到下一段起點或媒體結尾 */
export function sectionEnd(song: Pick<Song, "sections">, section: Section, duration: number): number {
  if (section.end != null && section.end > section.start) return section.end;
  const sorted = sortedSections(song);
  const next = sorted.find((s) => s.start > section.start + EPS);
  if (next) return next.start;
  return duration > 0 ? duration : Number.POSITIVE_INFINITY;
}

/** 依時間找出所在段落（後開始的優先） */
export function sectionAt(song: Pick<Song, "sections">, time: number, duration: number): Section | null {
  const sorted = sortedSections(song);
  let found: Section | null = null;
  for (const s of sorted) {
    if (time + EPS >= s.start && time < sectionEnd(song, s, duration) - EPS / 2) found = s;
  }
  return found;
}

export function effectiveSwitchMode(song: Song, target: Section): SwitchMode {
  return target.switchMode === "default" ? song.defaultSwitchMode : target.switchMode;
}

/** 下一拍或下一小節的時間點（媒體時間軸） */
export function nextGridTime(time: number, bpm: number, offset: number, beats: number): number {
  const len = (60 / Math.max(1, bpm)) * Math.max(1, beats);
  if (time < offset) return offset;
  const n = Math.floor((time - offset) / len + 1e-6) + 1;
  return offset + n * len;
}

/** 依順序的下一段 / 上一段 */
export function neighbour(song: Pick<Song, "sections">, id: string | null, dir: 1 | -1): Section | null {
  const sorted = sortedSections(song);
  if (sorted.length === 0) return null;
  const idx = id ? sorted.findIndex((s) => s.id === id) : -1;
  if (idx === -1) return dir === 1 ? sorted[0] : sorted[sorted.length - 1];
  const n = idx + dir;
  if (n < 0 || n >= sorted.length) return null;
  return sorted[n];
}

/** 解析 "1:23.5"、"83.5"、"1:02:03" 這類時間字串 */
export function parseTime(input: string): number | null {
  const t = input.trim();
  if (!t) return null;
  const parts = t.split(":").map((p) => p.trim());
  if (parts.some((p) => p === "" || isNaN(Number(p)))) return null;
  let total = 0;
  for (const p of parts) total = total * 60 + Number(p);
  return total >= 0 ? total : null;
}

export function formatTime(sec: number, withFraction = true): string {
  if (!isFinite(sec) || sec < 0) return "--:--";
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const ss = withFraction ? s.toFixed(1).padStart(4, "0") : String(Math.floor(s)).padStart(2, "0");
  return `${m}:${ss}`;
}

export function youtubeId(url: string): string | null {
  const u = url.trim();
  if (/^[\w-]{11}$/.test(u)) return u;
  const m =
    u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/) ?? null;
  return m ? m[1] : null;
}

export const PALETTE = [
  "#3b82f6", "#ef4444", "#22c55e", "#f59e0b", "#a855f7",
  "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#64748b",
];

export const PRESET_NAMES = ["前奏", "主歌", "導歌", "副歌", "橋段", "間奏", "尾奏"];

export function presetColor(name: string, index: number): string {
  const map: Record<string, string> = {
    前奏: "#64748b", 主歌: "#3b82f6", 導歌: "#06b6d4", 副歌: "#ef4444",
    橋段: "#a855f7", 間奏: "#f59e0b", 尾奏: "#22c55e",
  };
  return map[name] ?? PALETTE[index % PALETTE.length];
}

export function uid(prefix = ""): string {
  return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

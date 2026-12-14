"use client";

import { useRef, useState } from "react";
import { formatTime, parseTime } from "@/lib/engine";
import type { AfterAction, Section, Song, SwitchMode } from "@/lib/types";

const SWITCH_OPTIONS: { value: SwitchMode; label: string }[] = [
  { value: "immediate", label: "立即跳" },
  { value: "sectionEnd", label: "等本段播完" },
  { value: "beat", label: "下一拍" },
  { value: "bar", label: "下一小節" },
  { value: "delay", label: "延遲秒數" },
];

const AFTER_OPTIONS: { value: AfterAction; label: string }[] = [
  { value: "continue", label: "繼續往下播" },
  { value: "loop", label: "循環本段" },
  { value: "stop", label: "停住" },
  { value: "next", label: "接下一段" },
  { value: "jump", label: "接指定段落…" },
];

interface Props {
  song: Song;
  ordered: Section[];
  currentTime: () => number;
  updateSong: (patch: Partial<Song> | ((s: Song) => Partial<Song>)) => void;
  onPreview: (id: string) => void;
}

export default function SectionEditor({ song, ordered, currentTime, updateSong, onPreview }: Props) {
  const patchSection = (id: string, patch: Partial<Section>) =>
    updateSong((s) => ({ sections: s.sections.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const removeSection = (id: string) =>
    updateSong((s) => ({
      sections: s.sections
        .filter((x) => x.id !== id)
        .map((x) => (x.jumpTargetId === id ? { ...x, afterAction: "continue" as const, jumpTargetId: undefined } : x)),
    }));

  return (
    <div className="section-editor">
      <div className="song-settings">
        <label>
          歌名
          <input value={song.title} onChange={(e) => updateSong({ title: e.target.value })} />
        </label>
        <label>
          預設切換時機
          <select value={song.defaultSwitchMode} onChange={(e) => updateSong({ defaultSwitchMode: e.target.value as SwitchMode })}>
            {SWITCH_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </label>
        <label>
          延遲秒數
          <NumberInput value={song.delaySec} step={0.1} min={0} onChange={(v) => updateSong({ delaySec: v })} />
        </label>
        <label>
          淡出淡入（秒）
          <NumberInput value={song.fadeSec} step={0.1} min={0} onChange={(v) => updateSong({ fadeSec: v })} />
        </label>
        <label>
          BPM
          <NumberInput value={song.bpm} step={1} min={20} onChange={(v) => updateSong({ bpm: v })} />
        </label>
        <TapTempo onBpm={(bpm) => updateSong({ bpm })} />
        <label>
          每小節拍數
          <NumberInput value={song.beatsPerBar} step={1} min={1} onChange={(v) => updateSong({ beatsPerBar: Math.round(v) })} />
        </label>
        <label>
          第一拍位置
          <TimeInput value={song.beatOffset} onChange={(v) => updateSong({ beatOffset: v ?? 0 })} />
        </label>
        <button className="btn small ghost" onClick={() => updateSong({ beatOffset: round(currentTime()) })}>
          現在是第一拍
        </button>
      </div>

      {ordered.length === 0 ? (
        <p className="muted">
          播放音樂，聽到段落開始時按上面的「＋主歌」「＋副歌」等按鈕，就會在當下時間新增段落；也可以之後再手動輸入秒數。
        </p>
      ) : (
        <table className="sections">
          <thead>
            <tr>
              <th>#</th>
              <th>顏色</th>
              <th>名稱</th>
              <th>起點</th>
              <th>終點（空白＝到下一段）</th>
              <th>切換時機</th>
              <th>播完後</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ordered.map((s, i) => (
              <tr key={s.id}>
                <td>
                  <button className="btn small ghost" title="試聽" onClick={() => onPreview(s.id)}>
                    {(i + 1) % 10}▶
                  </button>
                </td>
                <td>
                  <input type="color" value={s.color} onChange={(e) => patchSection(s.id, { color: e.target.value })} />
                </td>
                <td>
                  <input className="name-input" value={s.name} onChange={(e) => patchSection(s.id, { name: e.target.value })} />
                </td>
                <td className="time-cell">
                  <TimeInput value={s.start} onChange={(v) => v != null && patchSection(s.id, { start: v })} />
                  <button className="btn tiny" title="設為目前時間" onClick={() => patchSection(s.id, { start: round(currentTime()) })}>
                    現在
                  </button>
                </td>
                <td className="time-cell">
                  <TimeInput value={s.end} allowEmpty onChange={(v) => patchSection(s.id, { end: v })} />
                  <button className="btn tiny" title="設為目前時間" onClick={() => patchSection(s.id, { end: round(currentTime()) })}>
                    現在
                  </button>
                </td>
                <td>
                  <select
                    value={s.switchMode}
                    onChange={(e) => patchSection(s.id, { switchMode: e.target.value as Section["switchMode"] })}
                  >
                    <option value="default">預設（{SWITCH_OPTIONS.find((o) => o.value === song.defaultSwitchMode)?.label}）</option>
                    {SWITCH_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    value={s.afterAction}
                    onChange={(e) => patchSection(s.id, { afterAction: e.target.value as AfterAction })}
                  >
                    {AFTER_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  {s.afterAction === "jump" && (
                    <select
                      value={s.jumpTargetId ?? ""}
                      onChange={(e) => patchSection(s.id, { jumpTargetId: e.target.value || undefined })}
                    >
                      <option value="">選擇段落</option>
                      {ordered
                        .filter((x) => x.id !== s.id)
                        .map((x) => (
                          <option key={x.id} value={x.id}>{x.name}（{formatTime(x.start)}）</option>
                        ))}
                    </select>
                  )}
                </td>
                <td>
                  <button className="btn tiny ghost" title="刪除段落" onClick={() => removeSection(s.id)}>
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const round = (t: number) => Math.round(t * 100) / 100;

function TimeInput({
  value, onChange, allowEmpty,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  allowEmpty?: boolean;
}) {
  const shown = value == null ? "" : formatTime(value).replace(/\.0$/, "");
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft == null) return;
    const v = parseTime(draft);
    if (v != null) onChange(round(v));
    else if (allowEmpty && draft.trim() === "") onChange(null);
    setDraft(null);
  };
  return (
    <input
      className="time-input"
      value={draft ?? shown}
      placeholder={allowEmpty ? "自動" : "0:00"}
      onFocus={() => setDraft(shown)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

function NumberInput({ value, onChange, step, min }: { value: number; onChange: (v: number) => void; step: number; min: number }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      className="num-input"
      step={step}
      min={min}
      value={draft ?? String(value)}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== "" && !isNaN(v) && v >= min) onChange(v);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function TapTempo({ onBpm }: { onBpm: (bpm: number) => void }) {
  const taps = useRef<number[]>([]);
  return (
    <button
      className="btn small ghost"
      title="跟著音樂點幾下來算 BPM"
      onClick={() => {
        const now = performance.now();
        taps.current = [...taps.current.filter((t) => now - t < 3000), now].slice(-8);
        const t = taps.current;
        if (t.length >= 3) {
          const avg = (t[t.length - 1] - t[0]) / (t.length - 1);
          onBpm(Math.round(60000 / avg));
        }
      }}
    >
      點拍算 BPM
    </button>
  );
}

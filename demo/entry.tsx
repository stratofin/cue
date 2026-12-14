// 給 Claude 側邊預覽用：同一頁同時顯示播放端與手機遙控器
import { createRoot } from "react-dom/client";
import PlayerApp from "@/components/PlayerApp";
import RemoteApp from "@/components/RemoteApp";
import { putBlob } from "@/lib/storage";
import type { Library, Section } from "@/lib/types";

const ROOM = "DEMO01";
const BLOB = "demo-song";

/** 產生一段 64 秒、120 BPM 的示範音樂：每段不同和弦 + 每拍鼓點 */
function demoWav(): Blob {
  const rate = 22050, secs = 64, n = rate * secs;
  const chords = [
    [220, 277.2, 329.6], // 前奏 A
    [196, 246.9, 293.7], // 主歌 G
    [261.6, 329.6, 392], // 副歌 C
    [174.6, 220, 261.6], // 橋段 F
    [220, 277.2, 329.6], // 尾奏 A
  ];
  const bounds = [0, 8, 24, 40, 56, 64];
  const data = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const sec = bounds.findIndex((b, k) => t >= b && t < bounds[k + 1]);
    const ch = chords[Math.max(0, sec)];
    let v = 0;
    for (const f of ch) v += Math.sin(2 * Math.PI * f * t) * 0.12;
    const beat = t % 0.5;
    v += Math.sin(2 * Math.PI * 60 * beat) * Math.exp(-beat * 30) * 0.6;
    if (Math.floor(t * 2) % 4 === 0) v += Math.sin(2 * Math.PI * 1200 * beat) * Math.exp(-beat * 80) * 0.15;
    data[i] = Math.max(-1, Math.min(1, v)) * 32000;
  }
  const buf = new ArrayBuffer(44 + data.byteLength);
  const dv = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
  w(0, "RIFF"); dv.setUint32(4, 36 + data.byteLength, true); w(8, "WAVE"); w(12, "fmt ");
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  w(36, "data"); dv.setUint32(40, data.byteLength, true);
  new Int16Array(buf, 44).set(data);
  return new Blob([buf], { type: "audio/wav" });
}

function seed(): Library {
  const mk = (id: string, name: string, color: string, start: number, extra: Partial<Section> = {}): Section => ({
    id, name, color, start, end: null, switchMode: "default", afterAction: "continue", ...extra,
  });
  return {
    version: 1,
    currentSongId: "demo",
    songs: [
      {
        id: "demo",
        title: "示範歌曲（120 BPM）",
        source: { kind: "file", fileName: "示範音樂.wav", mime: "audio/wav", blobKey: BLOB },
        bpm: 120, beatsPerBar: 4, beatOffset: 0,
        defaultSwitchMode: "bar", delaySec: 1, fadeSec: 0,
        sections: [
          mk("intro", "前奏", "#64748b", 0),
          mk("verse", "主歌", "#3b82f6", 8),
          mk("chorus", "副歌", "#ef4444", 24, { afterAction: "loop" }),
          mk("bridge", "橋段", "#a855f7", 40),
          mk("outro", "尾奏", "#22c55e", 56, { afterAction: "stop" }),
        ],
        updatedAt: Date.now(),
      },
    ],
  };
}

async function main() {
  await putBlob(BLOB, demoWav());
  createRoot(document.getElementById("root")!).render(
    <div className="demo">
      <div className="demo-player">
        <PlayerApp seed={seed} fixedRoom={ROOM} />
      </div>
      <aside className="demo-side">
        <p className="demo-label">手機遙控器（同頁模擬）</p>
        <div className="phone">
          <RemoteApp fixedRoom={ROOM} />
        </div>
      </aside>
    </div>,
  );
}
void main();

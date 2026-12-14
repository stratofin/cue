"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import SectionGrid from "./SectionGrid";
import SectionEditor from "./SectionEditor";
import { CueEngine, type EngineSnapshot } from "@/lib/cue-engine";
import { htmlController, loadYouTubeApi, youtubeController } from "@/lib/media";
import {
  deleteBlob, emptyLibrary, exportLibrary, getBlob, getRoomCode, importLibrary,
  loadLibrary, newRoomCode, newSong, putBlob, saveLibrary, setRoomCode,
} from "@/lib/storage";
import { connect, realtimeConfigured, type ConnStatus, type Transport } from "@/lib/transport";
import { formatTime, presetColor, PRESET_NAMES, sortedSections, uid, youtubeId } from "@/lib/engine";
import type { Library, Message, PlayerState, RemoteCommand, Section, Song } from "@/lib/types";

const EMPTY_SNAP: EngineSnapshot = {
  currentSectionId: null, pendingSectionId: null, pendingLabel: null, playing: false, time: 0, duration: 0,
};

export default function PlayerApp({ seed, fixedRoom }: { seed?: () => Library; fixedRoom?: string } = {}) {
  const [lib, setLib] = useState<Library>(emptyLibrary);
  const [loaded, setLoaded] = useState(false);
  const [room, setRoom] = useState("");
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [snap, setSnap] = useState<EngineSnapshot>(EMPTY_SNAP);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [missingFile, setMissingFile] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qr, setQr] = useState("");
  const [ytInput, setYtInput] = useState("");
  const [remotesSeen, setRemotesSeen] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null); // 需要再按一次確認的按鈕
  const [customName, setCustomName] = useState<string | null>(null);

  const engine = useRef(new CueEngine());
  const transport = useRef<Transport | null>(null);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const ytBox = useRef<HTMLDivElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const importInput = useRef<HTMLInputElement | null>(null);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 4000);
  }, []);
  /** 第一次按：要求確認；3 秒內再按一次才執行 */
  const confirmTwice = (key: string, action: () => void) => {
    if (armed === key) {
      setArmed(null);
      action();
    } else {
      setArmed(key);
      setTimeout(() => setArmed((a) => (a === key ? null : a)), 3000);
    }
  };

  const song = useMemo(() => lib.songs.find((s) => s.id === lib.currentSongId) ?? null, [lib]);
  const ordered = useMemo(() => (song ? sortedSections(song) : []), [song]);

  // ---------- 載入 / 儲存 ----------
  useEffect(() => {
    let l = loadLibrary();
    if (l.songs.length === 0 && seed) l = seed();
    if (l.songs.length === 0) {
      const s = newSong("第一首歌");
      l.songs.push(s);
      l.currentSongId = s.id;
    }
    if (!l.currentSongId || !l.songs.some((s) => s.id === l.currentSongId)) l.currentSongId = l.songs[0].id;
    setLib(l);
    setRoom(fixedRoom ?? getRoomCode());
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded) saveLibrary(lib);
  }, [lib, loaded]);

  useEffect(() => {
    engine.current.setSong(song);
  }, [song]);

  const updateSong = useCallback((patch: Partial<Song> | ((s: Song) => Partial<Song>)) => {
    setLib((l) => ({
      ...l,
      songs: l.songs.map((s) =>
        s.id === l.currentSongId ? { ...s, ...(typeof patch === "function" ? patch(s) : patch), updatedAt: Date.now() } : s,
      ),
    }));
  }, []);

  // ---------- 媒體來源 ----------
  const sourceKey = song ? `${song.id}|${JSON.stringify(song.source)}` : "";
  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    let ytPlayer: { destroy(): void } | null = null;
    engine.current.setController(null);
    setMediaUrl(null);
    setMissingFile(false);
    if (!song) return;
    const src = song.source;
    if (src.kind === "file") {
      getBlob(src.blobKey).then((blob) => {
        if (cancelled) return;
        if (!blob) return setMissingFile(true);
        url = URL.createObjectURL(blob);
        setMediaUrl(url);
      });
    } else if (src.kind === "youtube") {
      loadYouTubeApi().then((YT) => {
        if (cancelled || !ytBox.current) return;
        const holder = document.createElement("div");
        ytBox.current.innerHTML = "";
        ytBox.current.appendChild(holder);
        const p = new YT.Player(holder, {
          videoId: src.videoId,
          playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
          events: {
            onReady: () => {
              if (!cancelled) engine.current.setController(youtubeController(p));
            },
          },
        });
        ytPlayer = p;
      });
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      ytPlayer?.destroy();
      engine.current.setController(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  const onMediaReady = () => {
    if (mediaRef.current) engine.current.setController(htmlController(mediaRef.current));
  };

  const pickFile = async (file: File) => {
    if (!song) return;
    const blobKey = `${song.id}:${Date.now()}`;
    await putBlob(blobKey, file);
    if (song.source.kind === "file") void deleteBlob(song.source.blobKey);
    updateSong((s) => ({
      source: { kind: "file", fileName: file.name, mime: file.type, blobKey },
      title: s.title === "新歌曲" || s.title === "第一首歌" ? file.name.replace(/\.[^.]+$/, "") : s.title,
    }));
  };

  const setYouTube = () => {
    const id = youtubeId(ytInput);
    if (!id) return flash("看不懂這個 YouTube 連結");
    if (song?.source.kind === "file") void deleteBlob(song.source.blobKey);
    updateSong({ source: { kind: "youtube", url: ytInput.trim(), videoId: id } });
    setYtInput("");
  };

  // ---------- 引擎迴圈 ----------
  useEffect(() => {
    const tick = setInterval(() => engine.current.tick(), 20);
    const ui = setInterval(() => setSnap(engine.current.snapshot()), 100);
    return () => {
      clearInterval(tick);
      clearInterval(ui);
    };
  }, []);

  // ---------- 指令 ----------
  const libRef = useRef(lib);
  libRef.current = lib;

  const run = useCallback((c: RemoteCommand) => {
    const e = engine.current;
    switch (c.cmd) {
      case "jump": return e.request(c.sectionId);
      case "play": return e.play();
      case "pause": return e.pause();
      case "toggle": return e.toggle();
      case "next": return e.next();
      case "prev": return e.prev();
      case "restart": return e.restart();
      case "now": return e.executeNow();
      case "cancel": return e.cancel();
      case "seekBy": return e.seek(e.snapshot().time + c.seconds);
      case "loadSong":
        if (libRef.current.songs.some((s) => s.id === c.songId)) setLib((l) => ({ ...l, currentSongId: c.songId }));
        return;
    }
  }, []);

  // ---------- 遙控連線 ----------
  const stateRef = useRef<() => PlayerState>(() => ({}) as PlayerState);
  stateRef.current = () => {
    const s = engine.current.snapshot();
    return {
      songId: song?.id ?? null,
      title: song?.title ?? "",
      songs: lib.songs.map((x) => ({ id: x.id, title: x.title })),
      sections: ordered.map((x) => ({ id: x.id, name: x.name, color: x.color })),
      ...s,
      sentAt: Date.now(),
    };
  };

  useEffect(() => {
    if (!room) return;
    const t = connect(
      room,
      (msg: Message) => {
        if (msg.type === "hello") {
          setRemotesSeen(Date.now());
          t.send({ type: "state", state: stateRef.current() });
        } else if (msg.type === "command") {
          setRemotesSeen(Date.now());
          run(msg.command);
          setTimeout(() => t.send({ type: "state", state: stateRef.current() }), 60);
        }
      },
      setStatus,
    );
    transport.current = t;
    return () => {
      t.close();
      transport.current = null;
    };
  }, [room, run]);

  // 狀態有變就推送；播放中每秒推一次時間
  const sig = JSON.stringify([
    song?.id, song?.title, ordered.map((s) => [s.id, s.name, s.color]), lib.songs.map((s) => s.title),
    snap.currentSectionId, snap.pendingSectionId, snap.pendingLabel, snap.playing,
  ]);
  useEffect(() => {
    transport.current?.send({ type: "state", state: stateRef.current() });
  }, [sig]);
  useEffect(() => {
    const iv = setInterval(() => {
      if (engine.current.snapshot().playing) transport.current?.send({ type: "state", state: stateRef.current() });
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  // ---------- QR code ----------
  const remoteUrl = typeof window !== "undefined" && room ? `${window.location.origin}/remote?room=${room}` : "";
  useEffect(() => {
    if (remoteUrl) QRCode.toDataURL(remoteUrl, { margin: 1, width: 320 }).then(setQr);
  }, [remoteUrl]);

  // ---------- 段落編輯 ----------
  const addSection = useCallback(
    (name: string, at?: number) => {
      const time = at ?? engine.current.snapshot().time;
      updateSong((s) => ({
        sections: [
          ...s.sections,
          {
            id: uid("sec_"),
            name,
            color: presetColor(name, s.sections.length),
            start: Math.round(time * 100) / 100,
            end: null,
            switchMode: "default",
            afterAction: "continue",
          } satisfies Section,
        ],
      }));
    },
    [updateSong],
  );

  // ---------- 鍵盤 / 藍牙翻頁器 ----------
  const orderedRef = useRef(ordered);
  orderedRef.current = ordered;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const k = e.key;
      if (/^[0-9]$/.test(k)) {
        const idx = k === "0" ? 9 : Number(k) - 1;
        const s = orderedRef.current[idx];
        if (s) run({ cmd: "jump", sectionId: s.id });
      } else if (k === " ") run({ cmd: "toggle" });
      else if (k === "ArrowRight" || k === "PageDown") run({ cmd: "next" });
      else if (k === "ArrowLeft" || k === "PageUp") run({ cmd: "prev" });
      else if (k === "Enter") run({ cmd: "now" });
      else if (k === "Escape") run({ cmd: "cancel" });
      else if (k === "r" || k === "R") run({ cmd: "restart" });
      else if (k === "m" || k === "M") addSection(`段落 ${orderedRef.current.length + 1}`);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, addSection]);

  // ---------- 歌曲管理 ----------
  const addSong = () => {
    const s = newSong();
    setLib((l) => ({ ...l, songs: [...l.songs, s], currentSongId: s.id }));
  };
  const removeSong = () => {
    if (!song) return;
    if (song.source.kind === "file") void deleteBlob(song.source.blobKey);
    setLib((l) => {
      let songs = l.songs.filter((s) => s.id !== song.id);
      if (songs.length === 0) songs = [newSong()];
      return { ...l, songs, currentSongId: songs[0].id };
    });
  };
  const doExport = () => {
    const blob = new Blob([exportLibrary(lib)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `cue-設定-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const doImport = async (file: File) => {
    try {
      const next = importLibrary(await file.text(), lib);
      setLib(next);
      flash("匯入完成。若歌曲使用本機檔案，請重新選擇該檔案。");
    } catch (e) {
      flash(`匯入失敗：${(e as Error).message}`);
    }
  };

  // ---------- 畫面 ----------
  const dur = snap.duration;
  const isVideo = song?.source.kind === "file" && song.source.mime.startsWith("video");
  const remoteOnline = Date.now() - remotesSeen < 10000;

  if (!loaded || !song) return <main className="player" />;

  return (
    <main className="player">
      <header className="player-head">
        <h1 className="logo small">cue</h1>
        <div className="song-bar">
          <select value={song.id} onChange={(e) => setLib((l) => ({ ...l, currentSongId: e.target.value }))}>
            {lib.songs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <button className="btn small" onClick={addSong}>＋ 新歌曲</button>
          <button className={`btn small ${armed === "del" ? "warn" : "ghost"}`} onClick={() => confirmTwice("del", removeSong)}>
            {armed === "del" ? "再按一次刪除" : "刪除"}
          </button>
          <button className="btn small ghost" onClick={doExport}>匯出</button>
          <button className="btn small ghost" onClick={() => importInput.current?.click()}>匯入</button>
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void doImport(f);
              e.target.value = "";
            }}
          />
        </div>
        <button className="room-chip" onClick={() => setShowQr(true)} title="手機遙控">
          <span className={`dot ${status === "error" ? "bad" : remoteOnline ? "ok" : "wait"}`} />
          房號 <strong>{room}</strong> · 📱 遙控
        </button>
      </header>

      {!realtimeConfigured && (
        <div className="banner">
          尚未設定 Supabase：手機遙控暫時只能在同一台電腦的另一個分頁測試。鍵盤快捷鍵可正常使用。設定方式見 README。
        </div>
      )}

      <section className="stage">
        <div className={`media ${isVideo || song.source.kind === "youtube" ? "video" : "audio"}`}>
          {song.source.kind === "file" && mediaUrl && (
            <video
              key={mediaUrl}
              ref={mediaRef}
              src={mediaUrl}
              playsInline
              preload="auto"
              onLoadedMetadata={onMediaReady}
            />
          )}
          {song.source.kind === "youtube" && <div className="yt" ref={ytBox} />}
          {song.source.kind === "file" && !isVideo && mediaUrl && (
            <div className="audio-face">🎵 {song.source.fileName}</div>
          )}
          {(song.source.kind === "none" || missingFile) && (
            <div className="media-empty">
              {missingFile && <p className="warn">找不到之前的檔案「{song.source.kind === "file" ? song.source.fileName : ""}」，請重新選擇。</p>}
              <button className="btn primary big" onClick={() => fileInput.current?.click()}>
                選擇音樂 / 影片檔
              </button>
              <p className="muted">檔案只在這台電腦的瀏覽器播放，不會上傳。</p>
              <div className="yt-row">
                <input value={ytInput} onChange={(e) => setYtInput(e.target.value)} placeholder="或貼上 YouTube 連結" />
                <button className="btn" onClick={setYouTube}>載入</button>
              </div>
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="audio/*,video/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pickFile(f);
              e.target.value = "";
            }}
          />
        </div>

        <div className="transport">
          <button className="btn round" onClick={() => run({ cmd: "prev" })} title="上一段 (←)">⏮</button>
          <button className="btn round" onClick={() => run({ cmd: "restart" })} title="本段重來 (R)">↺</button>
          <button className="btn round primary" onClick={() => run({ cmd: "toggle" })} title="播放/暫停 (空白鍵)">
            {snap.playing ? "⏸" : "▶"}
          </button>
          <button className="btn round" onClick={() => run({ cmd: "next" })} title="下一段 (→)">⏭</button>
          <span className="clock">
            {formatTime(snap.time)} / {formatTime(dur)}
          </span>
          {snap.pendingSectionId && (
            <span className="pending-info">
              等待切換（{snap.pendingLabel}）
              <button className="btn small warn" onClick={() => run({ cmd: "now" })}>立即</button>
              <button className="btn small ghost" onClick={() => run({ cmd: "cancel" })}>取消</button>
            </span>
          )}
          {song.source.kind !== "none" && (
            <span className="change-src">
              <button className="btn small ghost" onClick={() => fileInput.current?.click()}>換檔案</button>
              <button className="btn small ghost" onClick={() => updateSong({ source: { kind: "none" } })}>換 YouTube</button>
            </span>
          )}
        </div>

        <Timeline
          sections={ordered}
          song={song}
          time={snap.time}
          duration={dur}
          currentId={snap.currentSectionId}
          onSeek={(t) => engine.current.seek(t)}
        />

        <SectionGrid
          sections={ordered}
          currentId={snap.currentSectionId}
          pendingId={snap.pendingSectionId}
          pendingLabel={snap.pendingLabel}
          onPress={(id) => run({ cmd: "jump", sectionId: id })}
          showKeys
        />
      </section>

      <section className="editor">
        <div className="quick-add">
          <span className="label">在目前時間 {formatTime(snap.time)} 新增：</span>
          {PRESET_NAMES.map((n) => (
            <button key={n} className="chip" style={{ ["--c" as string]: presetColor(n, 0) }} onClick={() => addSection(n)}>
              ＋{n}
            </button>
          ))}
          {customName == null ? (
            <button className="chip" onClick={() => setCustomName(`段落 ${ordered.length + 1}`)}>
              ＋自訂…
            </button>
          ) : (
            <form
              className="custom-add"
              onSubmit={(e) => {
                e.preventDefault();
                if (customName.trim()) addSection(customName.trim());
                setCustomName(null);
              }}
            >
              <input autoFocus value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="段落名稱" />
              <button className="btn small primary" type="submit">新增</button>
              <button className="btn small ghost" type="button" onClick={() => setCustomName(null)}>取消</button>
            </form>
          )}
        </div>
        <SectionEditor
          song={song}
          ordered={ordered}
          currentTime={() => engine.current.snapshot().time}
          updateSong={updateSong}
          onPreview={(id) => run({ cmd: "jump", sectionId: id })}
        />
        <p className="muted shortcuts">
          快捷鍵：1–9、0 跳段落 · 空白鍵 播放/暫停 · ← → 或翻頁器 上/下一段 · Enter 立即執行等待中的切換 · Esc 取消 · R 本段重來 · M 在目前時間加段落
        </p>
      </section>

      {notice && <div className="toast">{notice}</div>}

      {showQr && (
        <div className="modal" onClick={() => setShowQr(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>用手機 / iPad 遙控</h2>
            {qr && <img src={qr} alt="遙控 QR code" className="qr" />}
            <p>
              掃描 QR code，或在手機開 <code>{remoteUrl.replace(/\?.*/, "")}</code> 輸入房號
            </p>
            <div className="big-code">{room}</div>
            {!realtimeConfigured && <p className="warn">尚未設定 Supabase，手機目前無法連線（只能同一瀏覽器測試）。</p>}
            <div className="row">
              <button
                className={`btn ${armed === "room" ? "warn" : "ghost"}`}
                onClick={() =>
                  confirmTwice("room", () => {
                    const c = newRoomCode();
                    setRoomCode(c);
                    setRoom(c);
                  })
                }
              >
                {armed === "room" ? "舊遙控器要重掃，再按一次確定" : "換新房號"}
              </button>
              <button className="btn primary" onClick={() => setShowQr(false)}>
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Timeline({
  sections, song, time, duration, currentId, onSeek,
}: {
  sections: Section[];
  song: Song;
  time: number;
  duration: number;
  currentId: string | null;
  onSeek: (t: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const total = duration > 0 ? duration : Math.max(60, ...sections.map((s) => (s.end ?? s.start) + 10));
  const pct = (t: number) => `${Math.min(100, Math.max(0, (t / total) * 100))}%`;
  return (
    <div
      className="timeline"
      ref={ref}
      onPointerDown={(e) => {
        const r = ref.current!.getBoundingClientRect();
        onSeek(((e.clientX - r.left) / r.width) * total);
      }}
    >
      {sections.map((s, i) => {
        const end = s.end ?? sections[i + 1]?.start ?? total;
        return (
          <div
            key={s.id}
            className={`tl-seg${s.id === currentId ? " current" : ""}`}
            style={{ left: pct(s.start), width: `calc(${pct(end)} - ${pct(s.start)})`, background: s.color }}
            title={`${s.name} ${formatTime(s.start)}–${formatTime(end)}`}
          >
            <span>{s.name}</span>
          </div>
        );
      })}
      {song.bpm > 0 && duration > 0 && <BarTicks song={song} total={total} />}
      <div className="tl-head" style={{ left: pct(time) }} />
    </div>
  );
}

function BarTicks({ song, total }: { song: Song; total: number }) {
  const bar = (60 / song.bpm) * song.beatsPerBar;
  if (total / bar > 400) return null;
  const ticks: number[] = [];
  for (let t = song.beatOffset; t < total; t += bar) ticks.push(t);
  return (
    <>
      {ticks.map((t) => (
        <div key={t} className="tl-tick" style={{ left: `${(t / total) * 100}%` }} />
      ))}
    </>
  );
}

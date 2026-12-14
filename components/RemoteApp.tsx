"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SectionGrid from "./SectionGrid";
import { connect, realtimeConfigured, type ConnStatus, type Transport } from "@/lib/transport";
import type { Message, PlayerState, RemoteCommand } from "@/lib/types";
import { formatTime } from "@/lib/engine";
import { safeGet, safeSet } from "@/lib/storage";

const LAST_ROOM = "cue.remote.room";

export default function RemoteApp({ fixedRoom }: { fixedRoom?: string } = {}) {
  const [room, setRoom] = useState<string | null>(fixedRoom ?? null);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [state, setState] = useState<PlayerState | null>(null);
  const [lastSeen, setLastSeen] = useState(0);
  const [now, setNow] = useState(0);
  const transport = useRef<Transport | null>(null);
  const lastSeenRef = useRef(0);
  lastSeenRef.current = lastSeen;

  // 從網址 ?room= 或上次的房號開始
  useEffect(() => {
    if (fixedRoom) return;
    const q = new URLSearchParams(window.location.search).get("room");
    const saved = safeGet(LAST_ROOM);
    if (q) setRoom(q.toUpperCase());
    else if (saved) setInput(saved);
  }, []);

  useEffect(() => {
    if (!room) return;
    safeSet(LAST_ROOM, room);
    const t = connect(
      room,
      (msg: Message) => {
        if (msg.type === "state") {
          setState(msg.state);
          setLastSeen(Date.now());
        }
      },
      setStatus,
    );
    transport.current = t;
    const hello = () => t.send({ type: "hello", from: "remote" });
    hello();
    const iv = setInterval(() => {
      // 沒收到播放端狀態時持續打招呼
      if (Date.now() - lastSeenRef.current > 2500) hello();
    }, 1500);
    return () => {
      clearInterval(iv);
      t.close();
      transport.current = null;
    };
  }, [room]);

  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(iv);
  }, []);

  // 保持螢幕常亮
  useEffect(() => {
    if (!room) return;
    let lock: { release(): Promise<void> } | null = null;
    const req = async () => {
      try {
        lock = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen") ?? null;
      } catch {
        /* 不支援就算了 */
      }
    };
    void req();
    const onVis = () => document.visibilityState === "visible" && void req();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, [room]);

  const send = useCallback((command: RemoteCommand) => {
    transport.current?.send({ type: "command", command });
  }, []);

  if (!room) {
    return (
      <main className="remote join">
        <h1 className="logo">cue</h1>
        <p>輸入電腦播放端顯示的房號</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = input.trim().toUpperCase();
            if (code) {
              history.replaceState(null, "", `?room=${code}`);
              setRoom(code);
            }
          }}
        >
          <input
            className="room-input"
            value={input}
            onChange={(e) => setInput(e.target.value.toUpperCase())}
            placeholder="例如 K7QX2M"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={12}
          />
          <button className="btn primary big" type="submit">
            連線
          </button>
        </form>
        {!realtimeConfigured && (
          <p className="warn">
            尚未設定 Supabase，目前只能在「同一台電腦的同一個瀏覽器」測試遙控。請依 README 設定後即可用手機遙控。
          </p>
        )}
      </main>
    );
  }

  const online = state && now - lastSeen < 5000;
  const playerTime = state ? state.time + (state.playing ? Math.max(0, (now - lastSeen) / 1000) : 0) : 0;

  return (
    <main className="remote">
      <header className="remote-head">
        <div className="remote-title">
          {state && state.songs.length > 1 ? (
            <select
              className="song-select"
              value={state.songId ?? ""}
              onChange={(e) => send({ cmd: "loadSong", songId: e.target.value })}
            >
              {state.songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          ) : (
            <strong>{state?.title ?? "等待播放端…"}</strong>
          )}
        </div>
        <div className="remote-meta">
          <span className={`dot ${status === "error" ? "bad" : online ? "ok" : "wait"}`} />
          <span>{room}</span>
          {!fixedRoom && (<button
            className="btn ghost small"
            onClick={() => {
              history.replaceState(null, "", "/remote");
              setRoom(null);
              setState(null);
              setInput(room);
            }}
          >
            換房
          </button>)}
        </div>
      </header>

      {!online && (
        <div className="banner">
          {status === "error" ? "連線失敗，請檢查網路" : "正在等待電腦播放端…請確認電腦已開啟播放端頁面、房號相同。"}
        </div>
      )}

      <div className="remote-time">
        {state ? `${formatTime(Math.min(playerTime, state.duration || playerTime), false)} / ${formatTime(state.duration, false)}` : ""}
      </div>

      <SectionGrid
        big
        sections={state?.sections ?? []}
        currentId={state?.currentSectionId ?? null}
        pendingId={state?.pendingSectionId ?? null}
        pendingLabel={state?.pendingLabel ?? null}
        onPress={(id) => send({ cmd: "jump", sectionId: id })}
      />

      {state?.pendingSectionId && (
        <div className="pending-bar">
          <button className="btn warn big" onPointerDown={() => send({ cmd: "now" })}>
            立即跳
          </button>
          <button className="btn ghost big" onPointerDown={() => send({ cmd: "cancel" })}>
            取消
          </button>
        </div>
      )}

      <nav className="remote-controls">
        <button className="ctrl" onPointerDown={() => send({ cmd: "prev" })}>
          ⏮<small>上一段</small>
        </button>
        <button className="ctrl" onPointerDown={() => send({ cmd: "restart" })}>
          ↺<small>本段重來</small>
        </button>
        <button className="ctrl main" onPointerDown={() => send({ cmd: "toggle" })}>
          {state?.playing ? "⏸" : "▶"}
          <small>{state?.playing ? "暫停" : "播放"}</small>
        </button>
        <button className="ctrl" onPointerDown={() => send({ cmd: "next" })}>
          ⏭<small>下一段</small>
        </button>
      </nav>
    </main>
  );
}

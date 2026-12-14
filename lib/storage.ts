// 歌曲設定存在 localStorage；本機媒體檔存在 IndexedDB
import type { Library, Song } from "./types.ts";
import { uid } from "./engine.ts";

const KEY = "cue.library.v1";
const ROOM_KEY = "cue.room";

export function emptyLibrary(): Library {
  return { version: 1, songs: [], currentSongId: null };
}

export function loadLibrary(): Library {
  if (typeof window === "undefined") return emptyLibrary();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyLibrary();
    const lib = JSON.parse(raw) as Library;
    if (!Array.isArray(lib.songs)) return emptyLibrary();
    return lib;
  } catch {
    return emptyLibrary();
  }
}

export function saveLibrary(lib: Library) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib));
  } catch (e) {
    console.warn("無法儲存設定", e);
  }
}

export function newSong(title = "新歌曲"): Song {
  return {
    id: uid("s_"),
    title,
    source: { kind: "none" },
    bpm: 120,
    beatsPerBar: 4,
    beatOffset: 0,
    defaultSwitchMode: "immediate",
    delaySec: 1,
    fadeSec: 0,
    sections: [],
    updatedAt: Date.now(),
  };
}

/** 匯出：媒體檔本身不匯出，只匯出設定 */
export function exportLibrary(lib: Library): string {
  return JSON.stringify(lib, null, 2);
}

export function importLibrary(json: string, current: Library): Library {
  const data = JSON.parse(json);
  const incoming: Song[] = Array.isArray(data) ? data : Array.isArray(data?.songs) ? data.songs : data?.id ? [data] : [];
  if (incoming.length === 0) throw new Error("檔案裡沒有歌曲設定");
  const byId = new Map(current.songs.map((s) => [s.id, s]));
  for (const s of incoming) {
    if (!s || typeof s.id !== "string" || !Array.isArray(s.sections)) continue;
    byId.set(s.id, { ...s, updatedAt: Date.now() });
  }
  return { ...current, songs: [...byId.values()] };
}

export function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* 瀏覽器不允許儲存時略過 */
  }
}

export function getRoomCode(): string {
  let code = safeGet(ROOM_KEY);
  if (!code) {
    code = newRoomCode();
    safeSet(ROOM_KEY, code);
  }
  return code;
}

export function setRoomCode(code: string) {
  safeSet(ROOM_KEY, code);
}

export function newRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const arr = new Uint32Array(6);
  crypto.getRandomValues(arr);
  for (const n of arr) s += chars[n % chars.length];
  return s;
}

// ---- IndexedDB：存放本機音樂/影片檔，下次開啟不用重選 ----
const DB = "cue-media";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// IndexedDB 不能用時（例如無痕模式），退回只存在記憶體
const memory = new Map<string, Blob>();

export async function putBlob(key: string, blob: Blob): Promise<void> {
  memory.set(key, blob);
  try {
    await putBlobDb(key, blob);
  } catch (e) {
    console.warn("IndexedDB 無法使用，檔案只保留到關閉頁面", e);
  }
}

export async function getBlob(key: string): Promise<Blob | null> {
  if (memory.has(key)) return memory.get(key)!;
  try {
    return await getBlobDb(key);
  } catch {
    return null;
  }
}

async function putBlobDb(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

async function getBlobDb(key: string): Promise<Blob | null> {
  const db = await openDb();
  const result = await new Promise<Blob | null>((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return result;
}

export async function deleteBlob(key: string): Promise<void> {
  memory.delete(key);
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    /* 略過 */
  }
}

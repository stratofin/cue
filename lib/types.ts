// 核心資料型別

/** 切換時機：按下段落按鈕後，何時真正跳過去 */
export type SwitchMode =
  | "immediate" // 立即跳
  | "sectionEnd" // 等目前段落播完再接
  | "beat" // 下一拍
  | "bar" // 下一小節
  | "delay"; // 自訂延遲秒數

/** 段落播完之後要做什麼 */
export type AfterAction =
  | "continue" // 繼續往下播（不干預）
  | "loop" // 循環本段
  | "stop" // 停住
  | "next" // 接下一段
  | "jump"; // 接指定段落

export interface Section {
  id: string;
  name: string;
  color: string;
  /** 起點秒數 */
  start: number;
  /** 終點秒數；null = 到下一個段落起點（或媒體結尾） */
  end: number | null;
  /** 進入本段時使用的切換時機；"default" = 使用歌曲預設 */
  switchMode: SwitchMode | "default";
  afterAction: AfterAction;
  /** afterAction === "jump" 時的目標段落 */
  jumpTargetId?: string;
}

export type MediaSource =
  | { kind: "file"; fileName: string; mime: string; blobKey: string }
  | { kind: "youtube"; url: string; videoId: string }
  | { kind: "none" };

export interface Song {
  id: string;
  title: string;
  source: MediaSource;
  /** 每分鐘拍數，用於「下一拍/下一小節」 */
  bpm: number;
  /** 每小節幾拍 */
  beatsPerBar: number;
  /** 第一拍（第一小節第一拍）所在秒數 */
  beatOffset: number;
  defaultSwitchMode: SwitchMode;
  /** 自訂延遲秒數（switchMode = delay 時） */
  delaySec: number;
  /** 淡出淡入總秒數；0 = 不淡 */
  fadeSec: number;
  sections: Section[];
  updatedAt: number;
}

export interface Library {
  version: 1;
  songs: Song[];
  currentSongId: string | null;
}

/** 播放端廣播給遙控端的狀態 */
export interface PlayerState {
  songId: string | null;
  title: string;
  songs: { id: string; title: string }[];
  sections: { id: string; name: string; color: string }[];
  currentSectionId: string | null;
  pendingSectionId: string | null;
  pendingLabel: string | null;
  playing: boolean;
  time: number;
  duration: number;
  sentAt: number;
}

/** 遙控端送給播放端的指令 */
export type RemoteCommand =
  | { cmd: "jump"; sectionId: string }
  | { cmd: "play" }
  | { cmd: "pause" }
  | { cmd: "toggle" }
  | { cmd: "next" }
  | { cmd: "prev" }
  | { cmd: "restart" }
  | { cmd: "now" } // 立刻執行等待中的切換
  | { cmd: "cancel" } // 取消等待中的切換
  | { cmd: "loadSong"; songId: string }
  | { cmd: "seekBy"; seconds: number };

export type Message =
  | { type: "hello"; from: "remote" }
  | { type: "state"; state: PlayerState }
  | { type: "command"; command: RemoteCommand };

// 播放端 ↔ 遙控端 的即時連線
// 有設定 Supabase 環境變數 → 使用 Supabase Realtime（跨裝置）
// 沒設定 → 使用 BroadcastChannel（只限同一台電腦、同一個瀏覽器的分頁，方便測試）
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import type { Message } from "./types.ts";

export type TransportKind = "supabase" | "local";
export type ConnStatus = "connecting" | "connected" | "error";

export interface Transport {
  kind: TransportKind;
  send(msg: Message): void;
  close(): void;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const realtimeConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;
function getClient(): SupabaseClient {
  if (!client) {
    client = createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }
  return client;
}

export function connect(
  room: string,
  onMessage: (msg: Message) => void,
  onStatus: (s: ConnStatus) => void,
): Transport {
  const name = `cue-room-${room.toUpperCase()}`;

  if (realtimeConfigured) {
    const sb = getClient();
    const channel: RealtimeChannel = sb.channel(name, { config: { broadcast: { self: false, ack: false } } });
    channel.on("broadcast", { event: "msg" }, ({ payload }) => onMessage(payload as Message));
    onStatus("connecting");
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") onStatus("connected");
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") onStatus("error");
      else if (status === "CLOSED") onStatus("connecting");
    });
    return {
      kind: "supabase",
      send(msg) {
        void channel.send({ type: "broadcast", event: "msg", payload: msg });
      },
      close() {
        void sb.removeChannel(channel);
      },
    };
  }

  const bc = new BroadcastChannel(name);
  bc.onmessage = (e) => onMessage(e.data as Message);
  onStatus("connected");
  return {
    kind: "local",
    send(msg) {
      bc.postMessage(msg);
    },
    close() {
      bc.close();
    },
  };
}

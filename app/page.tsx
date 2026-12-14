import Link from "next/link";

export default function Home() {
  return (
    <main className="home">
      <h1 className="logo">cue</h1>
      <p className="tagline">舞台段落遙控器：標記主歌、副歌、橋段，手機一按就跳過去。</p>
      <div className="home-cards">
        <Link href="/player" className="home-card">
          <span className="home-icon">💻</span>
          <strong>播放端</strong>
          <span>在電腦開啟，載入音樂或影片、設定段落</span>
        </Link>
        <Link href="/remote" className="home-card">
          <span className="home-icon">📱</span>
          <strong>遙控器</strong>
          <span>在手機或 iPad 開啟，輸入房號或掃 QR code</span>
        </Link>
      </div>
    </main>
  );
}

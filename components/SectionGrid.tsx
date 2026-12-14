"use client";

export interface GridSection {
  id: string;
  name: string;
  color: string;
}

interface Props {
  sections: GridSection[];
  currentId: string | null;
  pendingId: string | null;
  pendingLabel: string | null;
  onPress: (id: string) => void;
  showKeys?: boolean;
  big?: boolean;
}

export default function SectionGrid({ sections, currentId, pendingId, pendingLabel, onPress, showKeys, big }: Props) {
  if (sections.length === 0) {
    return <div className="empty-grid">還沒有段落。請在播放端新增段落。</div>;
  }
  return (
    <div className={`section-grid${big ? " big" : ""}`}>
      {sections.map((s, i) => {
        const cls = ["section-btn"];
        if (s.id === currentId) cls.push("current");
        if (s.id === pendingId) cls.push("pending");
        return (
          <button
            key={s.id}
            className={cls.join(" ")}
            style={{ ["--c" as string]: s.color }}
            onPointerDown={(e) => {
              e.preventDefault();
              navigator.vibrate?.(15);
              onPress(s.id);
            }}
          >
            {showKeys && i < 10 && <span className="key-hint">{(i + 1) % 10}</span>}
            <span className="section-name">{s.name}</span>
            {s.id === pendingId && pendingLabel && <span className="pending-tag">{pendingLabel}</span>}
            {s.id === currentId && s.id !== pendingId && <span className="now-tag">播放中</span>}
          </button>
        );
      })}
    </div>
  );
}

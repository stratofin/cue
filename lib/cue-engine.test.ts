import { test } from "node:test";
import assert from "node:assert/strict";
import { CueEngine } from "./cue-engine.ts";
import type { MediaController } from "./media.ts";
import type { Section, Song } from "./types.ts";

function fakeMedia(duration = 120) {
  const m = { t: 0, playing: false, vol: 1 };
  const ctl: MediaController = {
    getTime: () => m.t, getDuration: () => duration, isPlaying: () => m.playing,
    play: () => { m.playing = true; }, pause: () => { m.playing = false; },
    seek: (t) => { m.t = t; }, setVolume: (v) => { m.vol = v; }, getVolume: () => m.vol,
  };
  return { m, ctl };
}
const sec = (id: string, start: number, extra: Partial<Section> = {}): Section => ({
  id, name: id, color: "#000", start, end: null, switchMode: "default", afterAction: "continue", ...extra,
});
const mkSong = (sections: Section[], extra: Partial<Song> = {}): Song => ({
  id: "song", title: "t", source: { kind: "none" }, bpm: 120, beatsPerBar: 4, beatOffset: 0,
  defaultSwitchMode: "immediate", delaySec: 1, fadeSec: 0, sections, updatedAt: 0, ...extra,
});
function setup(song: Song) {
  const e = new CueEngine();
  const f = fakeMedia();
  e.setController(f.ctl);
  e.setSong(song);
  return { e, ...f };
}
/** 模擬播放 seconds 秒，每 20ms tick 一次 */
function advance(e: CueEngine, m: { t: number; playing: boolean }, seconds: number) {
  for (let i = 0; i < Math.round(seconds / 0.02); i++) {
    if (m.playing) m.t += 0.02;
    e.tick();
  }
}

test("pressing a section while paused jumps and plays", () => {
  const { e, m } = setup(mkSong([sec("verse", 10), sec("chorus", 30)]));
  e.request("chorus");
  assert.equal(m.t, 30);
  assert.equal(m.playing, true);
  assert.equal(e.snapshot().currentSectionId, "chorus");
});

test("pressing the same section again returns to its start", () => {
  const { e, m } = setup(mkSong([sec("verse", 10), sec("chorus", 30)]));
  e.request("chorus");
  advance(e, m, 5);
  e.request("chorus");
  assert.equal(m.t, 30);
});

test("loop after-action repeats the section", () => {
  const { e, m } = setup(mkSong([sec("verse", 10, { afterAction: "loop" }), sec("chorus", 20)]));
  e.request("verse");
  advance(e, m, 10.5);
  assert.ok(m.t >= 10 && m.t < 11.5, `t=${m.t}`);
});

test("stop after-action pauses at the end", () => {
  const { e, m } = setup(mkSong([sec("verse", 10, { afterAction: "stop" }), sec("chorus", 20)]));
  e.request("verse");
  advance(e, m, 11);
  assert.equal(m.playing, false);
  assert.ok(Math.abs(m.t - 20) < 0.05);
});

test("jump after-action goes to chosen section", () => {
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 10, { afterAction: "jump", jumpTargetId: "a" }), sec("c", 20)]));
  e.request("b");
  advance(e, m, 10.1);
  assert.ok(m.t < 1, `t=${m.t}`);
});

test("sectionEnd mode waits until the current section ends", () => {
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 10), sec("c", 20)], { defaultSwitchMode: "sectionEnd" }));
  e.request("a");
  advance(e, m, 2);
  e.request("c");
  assert.equal(e.snapshot().pendingSectionId, "c");
  advance(e, m, 7);
  assert.ok(m.t > 8 && m.t < 10, "still in a");
  advance(e, m, 1.1);
  assert.ok(m.t >= 20 && m.t < 20.3, `t=${m.t}`);
  assert.equal(e.snapshot().pendingSectionId, null);
});

test("bar mode lands on the next bar line", () => {
  // 120 BPM, 4/4 → 2s per bar
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 30)], { defaultSwitchMode: "bar" }));
  e.request("a");
  advance(e, m, 2.5); // t≈2.5, next bar at 4
  e.request("b");
  advance(e, m, 1.4);
  assert.ok(m.t < 4, "not yet");
  advance(e, m, 0.2);
  assert.ok(m.t >= 30 && m.t < 30.2, `t=${m.t}`);
});

test("pressing a pending section again executes immediately; cancel clears", () => {
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 30)], { defaultSwitchMode: "sectionEnd" }));
  e.request("a");
  advance(e, m, 1);
  e.request("b");
  e.cancel();
  assert.equal(e.snapshot().pendingSectionId, null);
  e.request("b");
  e.request("b");
  assert.equal(m.t, 30);
});

test("per-section switch mode overrides song default", () => {
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 30, { switchMode: "sectionEnd" })]));
  e.request("a");
  advance(e, m, 1);
  e.request("b");
  assert.equal(e.snapshot().pendingSectionId, "b");
});

test("next/prev walk through sections", () => {
  const { e, m } = setup(mkSong([sec("a", 0), sec("b", 10), sec("c", 20)]));
  e.request("b");
  e.next();
  assert.equal(m.t, 20);
  e.prev();
  assert.equal(m.t, 10);
});

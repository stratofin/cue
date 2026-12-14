import { test } from "node:test";
import assert from "node:assert/strict";
import { nextGridTime, parseTime, sectionAt, sectionEnd, neighbour, youtubeId } from "./engine.ts";
import type { Section } from "./types.ts";

const sec = (id: string, start: number, end: number | null = null): Section => ({
  id, name: id, color: "#000", start, end, switchMode: "default", afterAction: "continue",
});
const song = { sections: [sec("b", 30), sec("a", 0), sec("c", 60, 75)] };

test("sectionEnd falls back to next section start or duration", () => {
  assert.equal(sectionEnd(song, song.sections[1], 100), 30);
  assert.equal(sectionEnd(song, song.sections[2], 100), 75);
  assert.equal(sectionEnd({ sections: [sec("x", 10)] }, sec("x", 10), 100), 100);
});

test("sectionAt finds the section containing a time", () => {
  assert.equal(sectionAt(song, 5, 100)?.id, "a");
  assert.equal(sectionAt(song, 45, 100)?.id, "b");
  assert.equal(sectionAt(song, 70, 100)?.id, "c");
  assert.equal(sectionAt(song, 80, 100), null);
});

test("nextGridTime snaps to next beat / bar", () => {
  // 120 BPM → 0.5s per beat
  assert.equal(nextGridTime(1.2, 120, 0, 1), 1.5);
  assert.equal(nextGridTime(1.5, 120, 0, 1), 2.0);
  assert.equal(nextGridTime(1.2, 120, 0, 4), 2.0);
  assert.equal(nextGridTime(0.1, 120, 0.25, 4), 0.25);
});

test("neighbour walks sections in time order", () => {
  assert.equal(neighbour(song, "a", 1)?.id, "b");
  assert.equal(neighbour(song, "c", 1), null);
  assert.equal(neighbour(song, null, 1)?.id, "a");
});

test("parseTime handles mm:ss and seconds", () => {
  assert.equal(parseTime("1:23.5"), 83.5);
  assert.equal(parseTime("42"), 42);
  assert.equal(parseTime("1:00:00"), 3600);
  assert.equal(parseTime("abc"), null);
});

test("youtubeId extracts ids", () => {
  assert.equal(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("nope"), null);
});

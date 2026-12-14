import * as esbuild from "esbuild";
import fs from "node:fs";
const root = "/home/user/cue";
await esbuild.build({
  entryPoints: [`${root}/demo/entry.tsx`],
  bundle: true, minify: true, format: "iife", outfile: "/tmp/esb/out/app.js",
  jsx: "automatic", target: "es2020", logLevel: "warning",
  alias: { "@supabase/supabase-js": "/tmp/esb/sb-stub.js" },
  tsconfig: `${root}/tsconfig.json`,
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_SUPABASE_URL": '""', "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": '""' },
  nodePaths: [`${root}/node_modules`],
});
const js = fs.readFileSync("/tmp/esb/out/app.js", "utf8").replace(/<\/script/gi, "<\\/script");
const css = fs.readFileSync(`${root}/app/globals.css`, "utf8") + fs.readFileSync(`${root}/demo/demo.css`, "utf8");
const html = `<!DOCTYPE html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>cue 舞台段落遙控器預覽</title>
<meta name="claude:search" content="cue 的互動預覽：左邊是電腦播放端，可載入音樂、標記主歌副歌橋段等段落並設定切換時機；右邊是模擬的手機遙控器，大按鈕按下就跳段或循環。深色舞台風格的音樂段落控制器與遙控器。">
<style>${css}</style></head>
<body><div id="root"><p style="padding:24px;color:#8b93a7">載入中…</p></div>
<script>${js}</script></body></html>`;
fs.mkdirSync("/tmp/esb/site", { recursive: true });
fs.writeFileSync("/tmp/esb/site/index.html", html);
console.log("bytes", html.length);

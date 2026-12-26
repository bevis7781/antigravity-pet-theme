#!/usr/bin/env node
/**
 * Unified builder for Mist Lake & Moonlit Owl:
 *  1. Bundles plugins/mist-lake-owl/companion/server.mjs (zero external node_modules)
 *  2. Bundles plugins/mist-lake-owl/companion/app.html (MCP side-pane panel)
 *  3. Bundles plugins/mist-lake-owl/companion/overlay.html (frameless transparent 60fps overlay)
 *  4. Optionally builds & copies .NET 10 MistLakeOverlay into plugins/mist-lake-owl/sidecars/overlay_host/
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLUGIN_DIR = path.join(ROOT, 'plugins', 'mist-lake-owl');
const ASSETS_COMP = path.join(PLUGIN_DIR, 'assets', 'companion');
const CLIPS_DIR = path.join(ASSETS_COMP, 'clips');
const OUT_COMP = path.join(PLUGIN_DIR, 'companion');
const OUT_SIDECAR = path.join(PLUGIN_DIR, 'sidecars', 'overlay_host');

function toDataUri(filePath, mime) {
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function loadClips() {
  const clips = {};
  if (fs.existsSync(CLIPS_DIR)) {
    for (const file of fs.readdirSync(CLIPS_DIR)) {
      if (!file.toLowerCase().endsWith('.webm')) continue;
      const key = path.basename(file, '.webm').toLowerCase();
      clips[key] = toDataUri(path.join(CLIPS_DIR, file), 'video/webm');
    }
  }
  return clips;
}

async function buildServer() {
  fs.mkdirSync(OUT_COMP, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'companion', 'server-entry.js')],
    outfile: path.join(OUT_COMP, 'server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    minify: true,
    banner: {
      js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
    },
  });
  const kb = (fs.statSync(path.join(OUT_COMP, 'server.mjs')).size / 1024).toFixed(1);
  console.log(`[build] companion/server.mjs -> ${kb} KiB`);
}

async function buildAppHtml(clips) {
  const clientBundle = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'companion', 'app-client.js')],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
  });
  const jsCode = clientBundle.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
  const textures = {
    day: toDataUri(path.join(ASSETS_COMP, 'titmouse-day.webp'), 'image/webp'),
    night: toDataUri(path.join(ASSETS_COMP, 'owl-night.webp'), 'image/webp'),
  };
  const assetsJson = JSON.stringify({ textures, clips }).replace(/<\/script>/gi, '<\\/script>');

  const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>澄湖青岚 · 实时进度伙伴</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; min-height: 100%; font-family: var(--font-sans, "Segoe UI", "PingFang SC", system-ui, sans-serif); font-size: 13px; line-height: 1.45; -webkit-font-smoothing: antialiased; }
    html[data-theme="light"] {
      --ml-bg: var(--color-background-primary, #f4f2ec); --ml-sidebar: var(--color-background-secondary, #eae7de); --ml-card: var(--color-background-tertiary, #faf9f5);
      --ml-fg: var(--color-text-primary, #242c32); --ml-muted: var(--color-text-secondary, #5d6770); --ml-border: var(--color-border-primary, #c8c3b6);
      --ml-primary: #2f667a; --ml-success: #336951; --ml-warning: #8f621f; --ml-error: #9f4149; --ml-stage-bg: #f6f5f0;
    }
    html[data-theme="dark"] {
      --ml-bg: var(--color-background-primary, #171b1f); --ml-sidebar: var(--color-background-secondary, #12161a); --ml-card: var(--color-background-tertiary, #20262c);
      --ml-fg: var(--color-text-primary, #e4e7ea); --ml-muted: var(--color-text-secondary, #8d9aa6); --ml-border: var(--color-border-primary, #3d4a56);
      --ml-primary: #7eb8cc; --ml-success: #84be9d; --ml-warning: #dfc080; --ml-error: #de8890; --ml-stage-bg: #1c2228;
    }
    body { background: var(--ml-bg); color: var(--ml-fg); padding: 10px; }
    .shell { display: flex; flex-direction: column; gap: 10px; max-width: 560px; margin: 0 auto; }
    .topbar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .brand { display: flex; align-items: center; gap: 7px; min-width: 0; }
    .title { font-size: 13px; font-weight: 600; }
    .pill { font-size: 11px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--ml-border); color: var(--ml-muted); background: var(--ml-card); white-space: nowrap; }
    .actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .btn { appearance: none; font: inherit; font-size: 12px; padding: 3px 8px; border-radius: 7px; border: 1px solid var(--ml-border); background: var(--ml-card); color: var(--ml-fg); cursor: pointer; }
    .btn:hover:not(:disabled) { border-color: var(--ml-primary); }
    .btn:disabled { opacity: 0.48; cursor: default; }
    .stage-card { position: relative; border-radius: 12px; border: 1px solid var(--ml-border); background: var(--ml-stage-bg); overflow: hidden; aspect-ratio: 4 / 3; width: 100%; user-select: none; }
    .stage-layer { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    #fxCanvas { pointer-events: none; z-index: 3; }
    #videoWrap { position: absolute; inset: 0; z-index: 2; opacity: 0; pointer-events: none; transition: opacity 0.35s ease; }
    #videoWrap.active { opacity: 1; }
    #videoWrap video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0.32s ease; }
    #videoWrap video.visible { opacity: 1; }
    .status-strip { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--ml-border); background: var(--ml-card); }
    .status-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .status-dot { width: 8px; height: 8px; border-radius: 999px; flex-shrink: 0; background: var(--ml-muted); }
    .status-dot[data-tone="primary"] { background: var(--ml-primary); }
    .status-dot[data-tone="success"] { background: var(--ml-success); }
    .status-dot[data-tone="warning"] { background: var(--ml-warning); }
    .status-dot[data-tone="error"] { background: var(--ml-error); }
    @keyframes dotPulse { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.42); opacity: 0.55; } }
    .status-dot.pulsing { animation: dotPulse 1.5s ease-in-out infinite; }
    .status-text { font-size: 12.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .status-right { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; color: var(--ml-muted); white-space: nowrap; flex-shrink: 0; }
    .timeline-card { border-radius: 10px; border: 1px solid var(--ml-border); background: var(--ml-card); overflow: hidden; }
    .timeline-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--ml-border); background: var(--ml-sidebar); font-size: 12px; }
    .timeline-head-left { display: flex; align-items: center; gap: 8px; color: var(--ml-muted); }
    .link-btn { border: none; background: transparent; color: var(--ml-muted); font: inherit; font-size: 12px; cursor: pointer; padding: 0 3px; }
    .link-btn:hover { color: var(--ml-fg); }
    .timeline-body { padding: 6px 8px; max-height: 230px; overflow-y: auto; }
    .timeline-body.collapsed { display: none; }
    .tl-row { display: flex; align-items: center; gap: 7px; padding: 5px 7px; border-radius: 7px; border: 1px solid transparent; font-size: 12px; }
    .tl-row[data-status="running"] { border-color: var(--ml-border); background: var(--ml-sidebar); }
    .tl-icon { width: 14px; text-align: center; font-weight: 700; flex-shrink: 0; }
    .tl-row[data-status="done"] .tl-icon { color: var(--ml-success); }
    .tl-row[data-status="running"] .tl-icon { color: var(--ml-primary); }
    .tl-row[data-status="error"] .tl-icon { color: var(--ml-error); }
    .tl-label { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tl-dur { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 11.5px; color: var(--ml-muted); flex-shrink: 0; }
    .empty-tip { padding: 10px 6px; text-align: center; color: var(--ml-muted); font-size: 12px; }
  </style>
</head>
<body>
  <div class="shell">
    <div class="topbar">
      <div class="brand"><span class="title" id="companionTitle">林间小山雀</span><span class="pill" id="engineBadge">2.5D 水彩 60fps</span></div>
      <div class="actions">
        <button class="btn" id="btnTheme" type="button">☀ 随宿主·日</button>
        <button class="btn" id="btnDemo" type="button">试看动态</button>
        <button class="btn" id="btnEngine" type="button" disabled>WebM 槽位</button>
      </div>
    </div>
    <div class="stage-card" title="移动鼠标可引导视线跟随，轻点画布可互动">
      <canvas id="glCanvas" class="stage-layer"></canvas>
      <div id="videoWrap"><video id="videoA" muted loop playsinline></video><video id="videoB" muted loop playsinline></video></div>
      <canvas id="fxCanvas" class="stage-layer"></canvas>
    </div>
    <div class="status-strip">
      <div class="status-left"><span class="status-dot" id="statusDot" data-tone="neutral"></span><span class="status-text" id="statusText">栖枝静候</span></div>
      <span class="status-right" id="elapsedText">实时同步</span>
    </div>
    <div class="timeline-card">
      <div class="timeline-head">
        <div class="timeline-head-left"><strong>实时步骤时间线</strong><span id="statsText">0 步</span></div>
        <div><button class="link-btn" id="btnClear" type="button">清空</button><button class="link-btn" id="timelineToggle" type="button">收起时间线 ▴</button></div>
      </div>
      <div class="timeline-body" id="timelineBody"><div id="timelineList"></div></div>
    </div>
  </div>
  <script>window.__MIST_LAKE_ASSETS__ = ${assetsJson};</script>
  <script>${jsCode}</script>
</body>
</html>`;

  const outHtml = path.join(OUT_COMP, 'app.html');
  fs.writeFileSync(outHtml, html, 'utf8');
  console.log(`[build] companion/app.html -> ${(fs.statSync(outHtml).size / 1024).toFixed(1)} KiB`);
}

async function buildOverlayHtml(clips) {
  const clientBundle = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'companion', 'overlay-client.js')],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
  });
  const jsCode = clientBundle.outputFiles[0].text.replace(/<\/script>/gi, '<\\/script>');
  const textures = {
    day: '../assets/companion/titmouse-cutout.webp',
    night: '../assets/companion/owl-cutout.webp',
  };
  const assetsJson = JSON.stringify({ textures, clips }).replace(/<\/script>/gi, '<\\/script>');

  const html = `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: transparent !important;
      overflow: hidden;
      user-select: none;
      font-family: "Segoe UI", "PingFang SC", system-ui, sans-serif;
    }
    #runway {
      position: relative;
      width: 100%; height: 100%;
    }
    #fxCanvas {
      position: absolute; inset: 0;
      width: 100%; height: 100%;
      pointer-events: none;
      z-index: 1;
    }
    #runner {
      position: absolute;
      left: 0; bottom: 0;
      width: 116px;
      height: 112px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      will-change: transform, opacity;
      transition: opacity 180ms ease;
      z-index: 2;
    }
    #runner.faded { opacity: 0.14; }
    #runner.booting { opacity: 0 !important; visibility: hidden; }
    #birdFlip {
      position: relative;
      width: 116px;
      height: 88px;
      transform-origin: 50% 62%;
      will-change: transform;
    }
    .layer {
      position: absolute; inset: 0;
      width: 100%; height: 100%;
      display: block;
    }
    #videoWrap { position: absolute; inset: 0; z-index: 2; opacity: 0; transition: opacity 0.3s ease; }
    #videoWrap.active { opacity: 1; }
    #videoWrap video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; transition: opacity 0.3s ease; }
    #videoWrap video.visible { opacity: 1; }
    #pill {
      margin-top: -4px;
      margin-bottom: 2px;
      max-width: 168px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      line-height: 1.35;
      letter-spacing: 0.01em;
      white-space: nowrap;
      overflow: hidden;
      opacity: 0;
      transform: translateY(4px);
      transition: opacity 220ms ease, transform 220ms ease;
      backdrop-filter: blur(8px);
    }
    #pill.visible { opacity: 0.94; transform: translateY(0); }
    html[data-theme="light"] #pill {
      background: rgba(250, 249, 245, 0.90);
      color: #242c32;
      border: 1px solid rgba(184, 178, 163, 0.78);
      box-shadow: 0 2px 8px rgba(36, 44, 50, 0.08);
    }
    html[data-theme="dark"] #pill {
      background: rgba(32, 38, 44, 0.90);
      color: #e4e7ea;
      border: 1px solid rgba(83, 99, 115, 0.78);
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.34);
    }
    #pillDot {
      width: 6px; height: 6px; border-radius: 999px; flex-shrink: 0;
      background: #7eb8cc;
    }
    #pillDot[data-tone="primary"] { background: #2f667a; }
    html[data-theme="dark"] #pillDot[data-tone="primary"] { background: #7eb8cc; }
    #pillDot[data-tone="success"] { background: #336951; }
    html[data-theme="dark"] #pillDot[data-tone="success"] { background: #84be9d; }
    #pillDot[data-tone="warning"] { background: #8f621f; }
    html[data-theme="dark"] #pillDot[data-tone="warning"] { background: #dfc080; }
    #pillDot[data-tone="error"]   { background: #9f4149; }
    html[data-theme="dark"] #pillDot[data-tone="error"]   { background: #de8890; }
    html[data-family="gemini-chan"][data-theme="light"] #pill {
      background: rgba(251, 250, 255, 0.92);
      color: #222338;
      border-color: rgba(189, 184, 214, 0.85);
    }
    html[data-family="gemini-chan"][data-theme="dark"] #pill {
      background: rgba(30, 32, 51, 0.92);
      color: #e8e8f5;
      border-color: rgba(114, 124, 196, 0.72);
    }
    html[data-family="gemini-chan"] #pillDot[data-tone="primary"] { background: #505bb5; }
    html[data-family="gemini-chan"][data-theme="dark"] #pillDot[data-tone="primary"] { background: #95a7ff; }
    html[data-family="gemini-chan"] #pillDot[data-tone="warning"] { background: #d69838; }
    html[data-family="gemini-chan"][data-theme="dark"] #pillDot[data-tone="warning"] { background: #f0c678; }
    html[data-family="gemini-chan"] #pillDot[data-tone="error"] { background: #c44a7e; }
    html[data-family="gemini-chan"][data-theme="dark"] #pillDot[data-tone="error"] { background: #ef87ae; }
    @keyframes pulseDot { 0%, 100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.45); opacity: 0.5; } }
    #pillDot.pulsing { animation: pulseDot 1.4s ease-in-out infinite; }
    #pillText { overflow: hidden; text-overflow: ellipsis; }
  </style>
</head>
<body>
  <div id="runway">
    <canvas id="fxCanvas"></canvas>
    <div id="runner">
      <div id="birdFlip">
        <canvas id="glCanvas" class="layer"></canvas>
        <canvas id="spriteCanvas" class="layer" style="display:none"></canvas>
        <div id="videoWrap"><video id="videoA" muted loop playsinline></video><video id="videoB" muted loop playsinline></video></div>
      </div>
      <div id="pill"><span id="pillDot"></span><span id="pillText">栖枝静候</span></div>
    </div>
  </div>
  <script>window.__MIST_LAKE_OVERLAY_ASSETS__ = ${assetsJson};</script>
  <script>${jsCode}</script>
</body>
</html>`;

  const outHtml = path.join(OUT_COMP, 'overlay.html');
  fs.writeFileSync(outHtml, html, 'utf8');
  console.log(`[build] companion/overlay.html -> ${(fs.statSync(outHtml).size / 1024).toFixed(1)} KiB`);
}

function cleanOutSidecar() {
  if (!fs.existsSync(OUT_SIDECAR)) return;
  const keep = new Set(['sidecar.json', 'launcher.mjs']);
  for (const entry of fs.readdirSync(OUT_SIDECAR, { withFileTypes: true })) {
    if (keep.has(entry.name)) continue;
    fs.rmSync(path.join(OUT_SIDECAR, entry.name), { recursive: true, force: true });
  }
}

function buildDotnetOverlay() {
  if (process.platform !== 'win32' || process.argv.includes('--no-overlay')) {
    if (process.argv.includes('--no-overlay')) cleanOutSidecar();
    return;
  }
  const csproj = path.join(ROOT, 'src', 'overlay', 'MistLakeOverlay.csproj');
  if (!fs.existsSync(csproj)) return;

  const selfContained = process.argv.includes('--self-contained');
  console.log(
    `[build] Publishing .NET 10 MistLakeOverlay (win-x64, ${selfContained ? 'self-contained' : 'framework-dependent'})...`
  );
  const tmpPub = path.join(ROOT, 'src', 'overlay', 'bin', 'publish');
  fs.rmSync(tmpPub, { recursive: true, force: true });
  const args = [
    'publish', csproj,
    '-c', 'Release',
    '-r', 'win-x64',
    selfContained ? '--self-contained' : '--no-self-contained',
    '-o', tmpPub,
    '-v', 'minimal',
  ];
  if (selfContained) {
    args.push('-p:PublishReadyToRun=false', '-p:DebugType=none', '-p:DebugSymbols=false');
  }
  execFileSync('dotnet', args, { stdio: 'inherit' });

  fs.mkdirSync(OUT_SIDECAR, { recursive: true });
  cleanOutSidecar();
  // Copy published runtime binaries while preserving sidecar.json & launcher.mjs
  for (const entry of fs.readdirSync(tmpPub, { withFileTypes: true })) {
    if (entry.name.endsWith('.pdb') || entry.name.endsWith('.xml')) continue;
    const src = path.join(tmpPub, entry.name);
    const dst = path.join(OUT_SIDECAR, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'runtimes') {
        const x64Native = path.join(src, 'win-x64', 'native');
        if (fs.existsSync(x64Native)) {
          fs.mkdirSync(path.join(dst, 'win-x64', 'native'), { recursive: true });
          for (const f of fs.readdirSync(x64Native)) {
            fs.copyFileSync(path.join(x64Native, f), path.join(dst, 'win-x64', 'native', f));
          }
        }
      }
    } else {
      fs.copyFileSync(src, dst);
    }
  }
  console.log(`[build] sidecars/overlay_host/MistLakeOverlay.exe ready (${selfContained ? 'self-contained' : 'framework-dependent'})!`);
}

async function main() {
  const clips = loadClips();
  await buildServer();
  await buildAppHtml(clips);
  await buildOverlayHtml(clips);
  buildDotnetOverlay();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

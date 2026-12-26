#!/usr/bin/env node
/**
 * Local Visual Tweak Workbench (visual-tweak-loop Mode 1 & Mode 2):
 * - Serves the real built companion/overlay.html over a synthetic multi-line Antigravity composer UI.
 * - Default-hidden translucent live tuning drawer toggled by F5 (or Alt+T): live slider adjustments
 *   apply at 60fps without page reload, with "Copy Config", "Reset Defaults", and "Write Back to pet.json".
 * - Optional baseline alignment guides & Light/Dark + 1/3/6-line composer height simulation.
 *
 * Usage:
 *   npm run tweak                    # starts on http://127.0.0.1:4177 (or --port=0 for ephemeral)
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PLUGIN_ROOT = path.join(ROOT, 'plugins', 'mist-lake-owl');
const PET_JSON_PATH = path.join(PLUGIN_ROOT, 'assets', 'pets', 'gemini-chan', 'pet.json');
const OVERLAY_HTML_PATH = path.join(PLUGIN_ROOT, 'companion', 'overlay.html');

const portArg = process.argv.find((a) => a.startsWith('--port='));
const requestedPort = portArg ? Number(portArg.split('=')[1]) : 4177;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
};

const SHIM_SCRIPT = `
(() => {
  const listeners = [];
  window.chrome = window.chrome || {};
  window.chrome.webview = {
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); },
    postMessage(msg) { window.parent?.postMessage({ __fromOverlay: true, msg }, '*'); }
  };
  window.__dispatchHostMessage = (data) => {
    for (const fn of listeners) fn({ data });
  };
})();
`;

function buildWorkbenchHtml(initialPetJson) {
  const safeInit = JSON.stringify(initialPetJson).replace(/<\/script>/gi, '<\\/script>');
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>Antigravity Pet Visual Tweak Workbench (F5)</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", sans-serif;
    background: #f5f4fa; color: #222338;
    transition: background-color 0.25s ease, color 0.25s ease;
  }
  body.dark { background: #151624; color: #e8e8f5; }
  .stage {
    position: relative; width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: flex-end; align-items: center;
    padding: 24px 32px 34px 32px;
  }
  .topbar {
    position: fixed; top: 14px; left: 18px; right: 18px; z-index: 20;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    pointer-events: none;
  }
  .bar-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; pointer-events: auto; }
  .chip-btn {
    border: 1px solid rgba(120, 126, 180, 0.42);
    background: rgba(251, 250, 255, 0.86); color: #363b6b;
    padding: 5px 11px; border-radius: 999px; font-size: 12px; cursor: pointer;
    backdrop-filter: blur(8px);
  }
  body.dark .chip-btn {
    background: rgba(30, 32, 51, 0.86); color: #ced5ff; border-color: rgba(140, 152, 224, 0.38);
  }
  .chip-btn.active { background: #505bb5; color: #fff; border-color: #505bb5; }
  body.dark .chip-btn.active { background: #95a7ff; color: #121428; border-color: #95a7ff; }

  .composer-shell {
    position: relative; width: min(922px, 92vw);
  }
  .composer-card {
    position: relative; width: 100%; min-height: 100px;
    border-radius: 16px; padding: 14px 18px 12px 18px;
    background: #fbfaff; border: 1px solid rgba(189, 184, 214, 0.9);
    box-shadow: 0 3px 16px rgba(34, 35, 56, 0.06);
    display: flex; flex-direction: column; justify-content: space-between; gap: 12px;
    transition: min-height 0.16s ease, background-color 0.25s ease, border-color 0.25s ease;
    z-index: 2;
  }
  body.dark .composer-card {
    background: #1e2033; border-color: rgba(88, 93, 138, 0.9);
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.36);
  }
  .composer-input {
    width: 100%; border: 0; outline: 0; resize: none; background: transparent;
    color: inherit; font-family: inherit; font-size: 14px; line-height: 1.55; overflow-y: auto;
  }
  .composer-bar {
    display: flex; align-items: center; justify-content: space-between; font-size: 12px; opacity: 0.78;
  }
  .send-dot {
    width: 30px; height: 30px; border-radius: 50%; background: #505bb5; color: #fff;
    display: inline-flex; align-items: center; justify-content: center; font-weight: 700;
  }
  body.dark .send-dot { background: #95a7ff; color: #121428; }

  #overlayFrame {
    position: absolute; left: 0; width: 100%;
    border: 0; background: transparent; pointer-events: none; z-index: 10;
  }

  /* Optional visual alignment guide overlay (Mode 1) */
  .guide-line {
    display: none; position: absolute; left: -12px; right: -12px; height: 1px; z-index: 15;
    pointer-events: none;
  }
  body.show-guides .guide-line { display: block; }
  #guideRim { top: 0; border-top: 1px dashed #e11d48; }
  #guideRim::after {
    content: "Composer Top Rim (y=0)"; position: absolute; right: 0; top: -18px;
    font-size: 10px; color: #e11d48; background: rgba(255,255,255,0.85); padding: 1px 5px; border-radius: 4px;
  }
  body.dark #guideRim::after {
    background: rgba(21, 22, 36, 0.88); color: #fb7185; border: 1px solid rgba(251, 113, 133, 0.28);
  }

  /* Mode 2: Default-hidden floating translucent tweak drawer (F5 / Alt+T) */
  #tweakPanel {
    display: none;
    position: fixed; top: 50px; right: 18px; width: 312px; max-height: calc(100vh - 140px);
    overflow-y: auto; z-index: 50; padding: 10px 14px; border-radius: 14px;
    background: rgba(251, 250, 255, 0.90); color: #222338;
    border: 1px solid rgba(120, 126, 180, 0.45);
    box-shadow: 0 12px 32px rgba(24, 26, 52, 0.18);
    backdrop-filter: blur(12px);
    font-size: 12px;
  }
  body.dark #tweakPanel {
    background: rgba(24, 26, 44, 0.92); color: #e8e8f5;
    border-color: rgba(149, 167, 255, 0.35);
    box-shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
  }
  #tweakPanel.open { display: block; }
  .tp-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
  .tp-head strong { font-size: 13px; }
  .tp-row { margin-bottom: 4px; }
  .tp-row label { display: flex; justify-content: space-between; margin-bottom: 1px; opacity: 0.92; font-size: 11.5px; }
  .tp-row input[type="range"] { width: 100%; height: 14px; accent-color: #505bb5; }
  body.dark .tp-row input[type="range"] { accent-color: #95a7ff; }
  .tp-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
  .tp-actions button {
    padding: 7px 8px; border-radius: 8px; border: 1px solid rgba(120,126,180,0.4);
    background: rgba(80, 91, 181, 0.12); color: inherit; cursor: pointer; font-size: 11.5px; font-weight: 600;
  }
  .tp-actions button.primary {
    grid-column: span 2; background: #505bb5; color: #fff; border-color: #505bb5;
  }
  body.dark .tp-actions button.primary { background: #95a7ff; color: #121428; border-color: #95a7ff; }
  #tpToast { margin-top: 8px; min-height: 16px; font-size: 11px; color: #316b5f; }
  body.dark #tpToast { color: #7ec6b4; }
</style>
</head>
<body>
  <div class="topbar">
    <div class="bar-group">
      <button class="chip-btn active" id="btnThemeLight">白昼 #f5f4fa</button>
      <button class="chip-btn" id="btnThemeDark">暗夜 #151624</button>
      <button class="chip-btn active" id="btnPetGemini">Gemini 娘</button>
      <button class="chip-btn" id="btnPetBird">澄湖小鸟</button>
      <button class="chip-btn" id="btnGuides">基线对照线</button>
    </div>
    <div class="bar-group">
      <button class="chip-btn active" data-lines="1">1 行框</button>
      <button class="chip-btn" data-lines="4">4 行框</button>
      <button class="chip-btn" data-lines="8">8 行框</button>
      <button class="chip-btn active" data-phase="idle">空闲</button>
      <button class="chip-btn" data-phase="thinking">思考</button>
      <button class="chip-btn" data-phase="working">干活</button>
      <button class="chip-btn" data-phase="completed">完成</button>
      <button class="chip-btn" id="btnToggleTweak">F5 调参</button>
    </div>
  </div>

  <div class="stage">
    <div class="composer-shell" id="composerShell">
      <div class="guide-line" id="guideRim"></div>
      <iframe id="overlayFrame" src="/companion/overlay.html?pet=gemini-chan&theme=light&family=gemini-chan" allowtransparency="true"></iframe>
      <div class="composer-card" id="composerCard">
        <textarea class="composer-input" id="composerInput" rows="1" placeholder="Ask anything, @ to mention, / for actions — 按 F5 呼出实时调参面板"></textarea>
        <div class="composer-bar">
          <span>+ &nbsp; ✦ Antigravity Agent · Visual Tweak Workbench</span>
          <span class="send-dot">↑</span>
        </div>
      </div>
    </div>
  </div>

  <aside id="tweakPanel" aria-label="实时调参面板">
    <div class="tp-head">
      <strong>实时手感调参（F5 收起）</strong>
      <span id="tpMeta">gemini-chan</span>
    </div>
    <div class="tp-row"><label><span>角色高度 (px)</span><b id="vHeight">196</b></label><input id="sHeight" type="range" min="96" max="240" step="2" /></div>
    <div class="tp-row"><label><span>坐姿悬脚下探 (px)</span><b id="vSitDip">14</b></label><input id="sSitDip" type="range" min="0" max="28" step="1" /></div>
    <div class="tp-row"><label><span>跑步速度 (px/s)</span><b id="vRunSpeed">148</b></label><input id="sRunSpeed" type="range" min="68" max="240" step="4" /></div>
    <div class="tp-row"><label><span>跑步帧率 (fps)</span><b id="vRunFps">11</b></label><input id="sRunFps" type="range" min="6" max="16" step="0.5" /></div>
    <div class="tp-row"><label><span>跑步上下起伏 (px)</span><b id="vRunBob">2.6</b></label><input id="sRunBob" type="range" min="0" max="6" step="0.2" /></div>
    <div class="tp-row"><label><span>慢走速度 (px/s)</span><b id="vWalkSpeed">64</b></label><input id="sWalkSpeed" type="range" min="30" max="120" step="2" /></div>
    <div class="tp-row"><label><span>坐着发呆最短 (s)</span><b id="vSitMin">7.5</b></label><input id="sSitMin" type="range" min="2" max="18" step="0.5" /></div>
    <div class="tp-row"><label><span>空闲坐姿占比</span><b id="vSitWeight">0.62</b></label><input id="sSitWeight" type="range" min="0.20" max="0.90" step="0.02" /></div>
    <div class="tp-row"><label><span>干活停顿观察 (s)</span><b id="vWorkPause">2.6</b></label><input id="sWorkPause" type="range" min="0.6" max="8.0" step="0.2" /></div>
    <div class="tp-row"><label><span>四角星环绕半径</span><b id="vStarScale">1.0</b></label><input id="sStarScale" type="range" min="0.5" max="1.6" step="0.05" /></div>
    <div class="tp-actions">
      <button id="btnForceSit" type="button">试看坐姿</button>
      <button id="btnForceRun" type="button">试看跑步</button>
      <button id="btnCopyCfg" type="button">复制当前配置</button>
      <button id="btnResetCfg" type="button">恢复默认</button>
      <button class="primary" id="btnSaveDisk" type="button">一键写回 pet.json</button>
    </div>
    <div id="tpToast"></div>
  </aside>

  <script>
    const INITIAL_PET = ${safeInit};
    let currentCfg = structuredClone(INITIAL_PET);
    let uiTheme = 'light';
    let uiPetId = 'gemini-chan';
    let uiPhase = 'idle';

    const frame = document.getElementById('overlayFrame');
    const panel = document.getElementById('tweakPanel');
    const toast = document.getElementById('tpToast');
    const composerCard = document.getElementById('composerCard');
    const composerInput = document.getElementById('composerInput');

    function syncFrameGeometry() {
      const dipH = uiPetId === 'gemini-chan' ? (currentCfg.windowHeight || 248) : 114;
      const footOff = uiPetId === 'gemini-chan' ? (currentCfg.footOffsetPx || 32) : 22;
      frame.style.height = dipH + 'px';
      frame.style.top = (-(dipH - footOff)) + 'px';
    }

    function pushOverlay(forceAction) {
      syncFrameGeometry();
      const trackWidth = Math.round(composerCard.getBoundingClientRect().width || 922);
      const statusMap = {
        idle: '坐着发呆中',
        thinking: '第 2 轮推理',
        working: '编辑文件 · Program.cs',
        completed: '本轮已完成 · 4.2s',
      };
      const payload = {
        theme: uiTheme,
        themeFamily: uiPetId === 'gemini-chan' ? 'gemini-chan' : 'mist-lake',
        petId: uiPetId,
        patrol: true,
        trackWidth,
        state: {
          phase: uiPhase,
          statusText: statusMap[uiPhase] || '栖枝静候',
          phaseStartedAt: Date.now() - 1200,
          updatedAt: Date.now(),
        },
        liveTuning: uiPetId === 'gemini-chan' ? {
          canvasWidth: currentCfg.canvasWidth,
          canvasHeight: currentCfg.canvasHeight,
          sprites: currentCfg.sprites,
          idleWeights: currentCfg.idleWeights,
          tuning: currentCfg.tuning,
          forceAction: forceAction || '',
        } : undefined,
      };
      try {
        frame.contentWindow?.__dispatchHostMessage?.(payload);
      } catch {}
    }

    function bindSlidersFromCfg() {
      const t = currentCfg.tuning || {};
      const run = currentCfg.sprites?.run || {};
      const walk = currentCfg.sprites?.walk || {};
      const w = currentCfg.idleWeights || {};
      const set = (id, vid, val) => {
        document.getElementById(id).value = val;
        document.getElementById(vid).textContent = String(val);
      };
      set('sHeight', 'vHeight', currentCfg.canvasHeight || 196);
      set('sSitDip', 'vSitDip', t.sitDipPx ?? 14);
      set('sRunSpeed', 'vRunSpeed', run.speedPxPerSec ?? 148);
      set('sRunFps', 'vRunFps', run.fps ?? 11);
      set('sRunBob', 'vRunBob', t.runBobPx ?? 2.6);
      set('sWalkSpeed', 'vWalkSpeed', walk.speedPxPerSec ?? 64);
      set('sSitMin', 'vSitMin', t.sitMinSec ?? 7.5);
      set('sSitWeight', 'vSitWeight', Number((w.sit ?? 0.62).toFixed(2)));
      set('sWorkPause', 'vWorkPause', t.workingPauseMinSec ?? 2.6);
      set('sStarScale', 'vStarScale', t.starOrbitScale ?? 1.0);
    }

    function readSlidersIntoCfg() {
      const h = Number(document.getElementById('sHeight').value);
      currentCfg.canvasHeight = h;
      currentCfg.canvasWidth = Math.round(h * (224 / 196));
      currentCfg.windowHeight = h + 52;
      currentCfg.footOffsetPx = Math.round(h * (32 / 196));
      currentCfg.sprites.run.speedPxPerSec = Number(document.getElementById('sRunSpeed').value);
      currentCfg.sprites.run.fps = Number(document.getElementById('sRunFps').value);
      currentCfg.sprites.walk.speedPxPerSec = Number(document.getElementById('sWalkSpeed').value);
      const sitW = Number(document.getElementById('sSitWeight').value);
      const rem = Math.max(0.02, 1 - sitW);
      currentCfg.idleWeights = {
        sit: Number(sitW.toFixed(2)),
        walk: Number((rem * 0.68).toFixed(2)),
        run: Number((rem * 0.32).toFixed(2)),
      };
      const sitMin = Number(document.getElementById('sSitMin').value);
      const wpMin = Number(document.getElementById('sWorkPause').value);
      currentCfg.tuning = {
        ...(currentCfg.tuning || {}),
        sitDipPx: Number(document.getElementById('sSitDip').value),
        runBobPx: Number(document.getElementById('sRunBob').value),
        sitMinSec: sitMin,
        sitMaxSec: Number((sitMin + 7.5).toFixed(1)),
        workingPauseMinSec: wpMin,
        workingPauseMaxSec: Number((wpMin + 2.2).toFixed(1)),
        starOrbitScale: Number(document.getElementById('sStarScale').value),
      };
      bindSlidersFromCfg();
      pushOverlay();
    }

    function toggleTweakPanel() {
      panel.classList.toggle('open');
      document.getElementById('btnToggleTweak').classList.toggle('active', panel.classList.contains('open'));
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'F5' || (e.altKey && e.key.toLowerCase() === 't')) {
        e.preventDefault();
        toggleTweakPanel();
      }
    });
    document.getElementById('btnToggleTweak').onclick = toggleTweakPanel;
    document.getElementById('btnGuides').onclick = (e) => {
      document.body.classList.toggle('show-guides');
      e.currentTarget.classList.toggle('active', document.body.classList.contains('show-guides'));
    };

    for (const id of ['sHeight','sSitDip','sRunSpeed','sRunFps','sRunBob','sWalkSpeed','sSitMin','sSitWeight','sWorkPause','sStarScale']) {
      document.getElementById(id).addEventListener('input', readSlidersIntoCfg);
    }

    document.getElementById('btnThemeLight').onclick = () => {
      uiTheme = 'light'; document.body.classList.remove('dark');
      document.getElementById('btnThemeLight').classList.add('active');
      document.getElementById('btnThemeDark').classList.remove('active');
      pushOverlay();
    };
    document.getElementById('btnThemeDark').onclick = () => {
      uiTheme = 'dark'; document.body.classList.add('dark');
      document.getElementById('btnThemeDark').classList.add('active');
      document.getElementById('btnThemeLight').classList.remove('active');
      pushOverlay();
    };
    document.getElementById('btnPetGemini').onclick = () => {
      uiPetId = 'gemini-chan';
      document.getElementById('btnPetGemini').classList.add('active');
      document.getElementById('btnPetBird').classList.remove('active');
      pushOverlay();
    };
    document.getElementById('btnPetBird').onclick = () => {
      uiPetId = 'mist-lake-birds';
      document.getElementById('btnPetBird').classList.add('active');
      document.getElementById('btnPetGemini').classList.remove('active');
      pushOverlay();
    };

    document.querySelectorAll('[data-lines]').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('[data-lines]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const rows = Number(btn.dataset.lines);
        composerInput.rows = rows;
        composerCard.style.minHeight = (78 + rows * 22) + 'px';
        composerInput.value = rows === 1 ? '' : Array.from({ length: rows }, (_, i) => '模拟多行对话输入第 ' + (i + 1) + ' 行，观察 Gemini 娘跟随顶边实时抬升').join('\\n');
        syncFrameGeometry();
      };
    });

    function setPhaseChip(phase) {
      uiPhase = phase;
      document.querySelectorAll('[data-phase]').forEach((b) => {
        b.classList.toggle('active', b.dataset.phase === phase);
      });
    }

    document.querySelectorAll('[data-phase]').forEach((btn) => {
      btn.onclick = () => {
        setPhaseChip(btn.dataset.phase);
        pushOverlay();
      };
    });

    document.getElementById('btnForceSit').onclick = () => { setPhaseChip('idle'); pushOverlay('sit'); };
    document.getElementById('btnForceRun').onclick = () => { setPhaseChip('working'); pushOverlay('run'); };

    document.getElementById('btnCopyCfg').onclick = async () => {
      const jsonText = JSON.stringify(currentCfg, null, 2);
      window.__LAST_EXPORTED_CONFIG__ = jsonText;
      try { await navigator.clipboard.writeText(jsonText); } catch {}
      toast.textContent = '已复制最新 pet.json 配置！';
    };

    document.getElementById('btnResetCfg').onclick = () => {
      currentCfg = structuredClone(INITIAL_PET);
      bindSlidersFromCfg();
      pushOverlay();
      toast.textContent = '已恢复默认参数。';
    };

    document.getElementById('btnSaveDisk').onclick = async () => {
      try {
        const res = await fetch('/api/save-pet-config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(currentCfg),
        });
        const data = await res.json();
        toast.textContent = res.ok ? ('已写回 ' + data.path + '（执行 npm run install:local 即同步到客户端）') : ('写回失败: ' + data.error);
      } catch (err) {
        toast.textContent = '写回失败: ' + err.message;
      }
    };

    window.__GET_CURRENT_CFG__ = () => currentCfg;
    bindSlidersFromCfg();
    syncFrameGeometry();
    frame.addEventListener('load', () => setTimeout(() => pushOverlay(), 150));
  </script>
</body>
</html>`;
}

function startServer() {
  if (!fs.existsSync(OVERLAY_HTML_PATH)) {
    console.error('[tweak] Missing built companion/overlay.html. Run "npm run build" first.');
    process.exit(1);
  }

  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(urlObj.pathname);

    if (req.method === 'POST' && pathname === '/api/save-pet-config') {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          if (!parsed || parsed.id !== 'gemini-chan' || !parsed.sprites || !parsed.tuning) {
            throw new Error('Invalid pet.json schema');
          }
          const formatted = JSON.stringify(parsed, null, 2) + '\n';
          fs.writeFileSync(PET_JSON_PATH, formatted, 'utf8');
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: true, path: 'plugins/mist-lake-owl/assets/pets/gemini-chan/pet.json' }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }

    if (pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === '/' || pathname === '/index.html') {
      const petJson = JSON.parse(fs.readFileSync(PET_JSON_PATH, 'utf8'));
      const html = buildWorkbenchHtml(petJson);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    if (pathname === '/companion/overlay.html') {
      const raw = fs.readFileSync(OVERLAY_HTML_PATH, 'utf8');
      const patched = raw.replace('<head>', `<head><script>${SHIM_SCRIPT}</script>`);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(patched);
      return;
    }

    const safeTarget = path.resolve(PLUGIN_ROOT, pathname.replace(/^\/+/, ''));
    if (!safeTarget.startsWith(PLUGIN_ROOT) || !fs.existsSync(safeTarget) || fs.statSync(safeTarget).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(safeTarget).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const stat = fs.statSync(safeTarget);
    const range = req.headers.range;
    if (range) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      if (m) {
        const start = m[1] ? Number(m[1]) : 0;
        const end = m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
        if (start <= end && end < stat.size) {
          res.writeHead(206, {
            'Content-Type': mime,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
          });
          fs.createReadStream(safeTarget, { start, end }).pipe(res);
          return;
        }
      }
    }
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(safeTarget).pipe(res);
  });

  server.listen(requestedPort, '127.0.0.1', () => {
    const addr = server.address();
    console.log(`TWEAK_WORKBENCH_URL=http://127.0.0.1:${addr.port}/`);
    console.log('Press F5 (or Alt+T) in the browser to toggle the live tuning drawer.');
  });
}

startServer();

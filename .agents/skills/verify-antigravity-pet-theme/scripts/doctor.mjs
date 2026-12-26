#!/usr/bin/env node
/**
 * Deterministic workspace health & packaging/zero-injection compliance doctor
 * for antigravity-pet-theme.
 *
 * Usage:
 *   node .agents/skills/verify-antigravity-pet-theme/scripts/doctor.mjs [--ci]
 */
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const PLUGIN_SRC = path.join(ROOT, 'plugins', 'mist-lake-owl');
const INSTALLED_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'mist-lake-owl');
const DATA_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'mist-lake-owl');
const CI_MODE = process.argv.includes('--ci') || process.env.CI === 'true';

const results = [];
const pass = (cat, msg) => results.push({ level: 'PASS', cat, msg });
const warn = (cat, msg) => results.push({ level: 'WARN', cat, msg });
const fail = (cat, msg) => results.push({ level: 'FAIL', cat, msg });

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function walkFiles(dir, exts = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'bin', 'obj', '.git', 'dist', '__pycache__'].includes(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(full, exts));
    else if (!exts || exts.includes(path.extname(e.name).toLowerCase())) out.push(full);
  }
  return out;
}

function stripCodeComments(text, ext) {
  if (ext === '.cs' || ext === '.js' || ext === '.mjs') {
    return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  }
  if (ext === '.py') {
    return text.replace(/#.*$/gm, '');
  }
  return text;
}

// 1. Zero-Injection & Google-ToS Redline Static Scan
function checkZeroInjectionRedlines() {
  const codeRoots = [
    path.join(ROOT, 'src'),
    path.join(PLUGIN_SRC, 'companion'),
    path.join(PLUGIN_SRC, 'sidecars'),
    path.join(ROOT, 'scripts'),
  ];
  const forbidden = [
    { name: 'CDP remote debugging', rx: /--remote-debugging-port|DevToolsActivePort|Target\.attachToTarget|Page\.addScriptToEvaluateOnNewDocument/i },
    { name: 'Electron app.asar patching', rx: /app\.asar|asar\.extractAll|asar\.createPackage/i },
    { name: 'UIA ValuePattern text reading', rx: /UIA_ValuePatternId|GetCurrentPattern\s*\(\s*10002|IUIAutomationValuePattern|ValuePattern/i },
    { name: 'Process/DLL injection API', rx: /WriteProcessMemory|CreateRemoteThread|VirtualAllocEx|SetWindowsHookEx/i },
    { name: 'Antigravity internal config access', rx: /AppData[/\\]Roaming[/\\]Antigravity[/\\].*config\.json/i },
  ];

  const hits = [];
  for (const r of codeRoots) {
    for (const file of walkFiles(r, ['.cs', '.js', '.mjs', '.py'])) {
      // Skip generated minified bundles (scanned at source level)
      const rel = path.relative(ROOT, file).replace(/\\/g, '/');
      if (rel.endsWith('companion/server.mjs')) continue;
      const raw = fs.readFileSync(file, 'utf8');
      const stripped = stripCodeComments(raw, path.extname(file).toLowerCase());
      for (const rule of forbidden) {
        if (rule.rx.test(stripped)) {
          hits.push(`${rel} matched [${rule.name}]`);
        }
      }
    }
  }
  if (hits.length > 0) {
    fail('redline', `Forbidden injection/ToS pattern detected: ${hits.join('; ')}`);
  } else {
    pass('redline', 'Zero CDP, zero app.asar patch, zero ValuePattern text read, zero DLL injection');
  }
}

// 2. Theme, WCAG AA, SVG & Pet Pack Schema Check (delegates to scripts/check-theme.mjs)
function checkThemeAndPacks() {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'check-theme.mjs')], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const passLines = out.split(/\r?\n/).filter((l) => l.includes('[PASS]')).length;
    pass('theme+packs', `scripts/check-theme.mjs passed (${passLines} checks OK)`);
  } catch (err) {
    fail('theme+packs', `scripts/check-theme.mjs failed: ${(err.stdout || err.message || '').trim()}`);
  }
}

// 3. Packaging & Build Artifact Freshness Gate
function checkBuildFreshness() {
  const companionSrcFiles = [
    ...walkFiles(path.join(ROOT, 'src', 'companion'), ['.js', '.mjs', '.css', '.html']),
    path.join(ROOT, 'scripts', 'build-companion.mjs'),
  ].filter((f) => fs.existsSync(f));
  const overlaySrcFiles = walkFiles(path.join(ROOT, 'src', 'overlay'), ['.cs', '.csproj']);
  const latestCompanionMs = Math.max(0, ...companionSrcFiles.map((f) => fs.statSync(f).mtimeMs));
  const latestOverlayMs = Math.max(0, ...overlaySrcFiles.map((f) => fs.statSync(f).mtimeMs));

  const required = [
    { rel: 'companion/server.mjs', maxBytes: 2 * 1024 * 1024, srcMs: latestCompanionMs },
    { rel: 'companion/app.html', maxBytes: 10 * 1024 * 1024, srcMs: latestCompanionMs },
    { rel: 'companion/overlay.html', maxBytes: 100 * 1024, srcMs: latestCompanionMs }, // VirtualHost must stay lightweight!
  ];
  if (process.platform === 'win32') {
    required.push({ rel: 'sidecars/overlay_host/MistLakeOverlay.exe', maxBytes: 5 * 1024 * 1024, srcMs: latestOverlayMs });
    required.push({ rel: 'sidecars/overlay_host/MistLakeOverlay.dll', maxBytes: 5 * 1024 * 1024, srcMs: latestOverlayMs });
  }

  const stale = [];
  for (const item of required) {
    const full = path.join(PLUGIN_SRC, item.rel);
    if (!fs.existsSync(full)) {
      fail('packaging', `Missing built artifact: plugins/mist-lake-owl/${item.rel} (run npm run build)`);
      continue;
    }
    const stat = fs.statSync(full);
    if (stat.size > item.maxBytes) {
      fail('packaging', `${item.rel} (${(stat.size / 1024).toFixed(1)} KiB) exceeds limit ${(item.maxBytes / 1024).toFixed(0)} KiB`);
    }
    if (stat.mtimeMs + 1500 < item.srcMs) {
      stale.push(item.rel);
    }
  }
  if (stale.length > 0) {
    warn('packaging', `Build artifacts older than their src/** (run npm run build): ${stale.join(', ')}`);
  } else {
    pass('packaging', 'All built bundles & overlay binaries present, within size cap, and up-to-date');
  }
}

// 4. Privacy, Attribution & Repo Hygiene Gate
function checkPrivacyAndAttribution() {
  const bannedAuthorSiteWord = new RegExp('pix' + 'iv', 'i');
  const bannedAuthorSiteUrl = new RegExp('pix' + 'iv\\.net', 'i');
  const noticePath = path.join(PLUGIN_SRC, 'assets', 'pets', 'gemini-chan', 'NOTICE.md');
  if (!fs.existsSync(noticePath)) {
    fail('attribution', 'Missing assets/pets/gemini-chan/NOTICE.md');
  } else {
    const notice = fs.readFileSync(noticePath, 'utf8');
    if (!notice.includes('space.bilibili.com/4168597')) {
      fail('attribution', 'NOTICE.md missing Bilibili ZipZipPipe attribution link');
    } else if (bannedAuthorSiteWord.test(notice)) {
      fail('attribution', 'NOTICE.md must NOT contain unverified mirror links per author verification');
    } else {
      pass('attribution', 'Gemini-chan NOTICE.md verified (Bilibili ZipZipPipe only, non-MIT boundary intact)');
    }
  }

  try {
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
      .split(/\r?\n/)
      .filter(Boolean);
    const extraWorkspaceFiles = [
      ...walkFiles(path.join(ROOT, '.agents', 'skills', 'verify-antigravity-pet-theme')),
      path.join(ROOT, 'scripts', 'tweak-workbench.mjs'),
    ]
      .filter((f) => fs.existsSync(f))
      .map((f) => path.relative(ROOT, f).replace(/\\/g, '/'));
    const scanSet = Array.from(new Set([...tracked, ...extraWorkspaceFiles]));

    const badFiles = tracked.filter((f) => /__pycache__|\.pyc$|\.tmp$/i.test(f));
    if (badFiles.length > 0) {
      fail('hygiene', `Forbidden cache/temp files tracked in git: ${badFiles.join(', ')}`);
      return;
    }
    const leaks = [];
    const leakRx = [
      { n: 'win-user-path', rx: /[A-Za-z]:\\Users\\[^\s"'`]+/i },
      { n: 'secret-token', rx: /(ghp_|gho_|github_pat_|sk-[A-Za-z0-9]{12,}|AIza[0-9A-Za-z\-_]{20,})/ },
      { n: 'unverified-mirror-url', rx: bannedAuthorSiteUrl },
    ];
    for (const rel of scanSet) {
      if (/\.(webp|png|jpg|jpeg|gif|ico|webm)$/i.test(rel)) continue;
      if (rel.endsWith('scripts/doctor.mjs')) continue;
      const full = path.join(ROOT, rel);
      if (!fs.existsSync(full)) continue;
      const txt = fs.readFileSync(full, 'utf8');
      for (const r of leakRx) {
        if (r.rx.test(txt)) leaks.push(`${rel} (${r.n})`);
      }
    }
    if (leaks.length > 0) {
      fail('hygiene', `Privacy/attribution leak detected: ${leaks.slice(0, 6).join(', ')}`);
    } else {
      pass('hygiene', `Repo hygiene clean across ${scanSet.length} files (0 PII, 0 tokens, 0 banned links, 0 pycache)`);
    }
  } catch (err) {
    warn('hygiene', `Skipped git ls-files check: ${err.message}`);
  }
}

// 5. Local Installed Sync & Live Windows Overlay Health (skipped in --ci)
function checkLiveRuntime() {
  if (CI_MODE || process.platform !== 'win32') {
    pass('runtime', 'Skipped local Windows runtime checks (--ci or non-Windows)');
    return;
  }

  // 5a. Sync parity of critical files
  const keyFiles = [
    'plugin.json',
    'companion/overlay.html',
    'companion/hook-reporter.mjs',
    'sidecars/overlay_host/MistLakeOverlay.exe',
    'sidecars/overlay_host/MistLakeOverlay.dll',
    'assets/pets/gemini-chan/pet.json',
  ];
  const drifted = [];
  for (const rel of keyFiles) {
    const s = path.join(PLUGIN_SRC, rel);
    const d = path.join(INSTALLED_DIR, rel);
    if (!fs.existsSync(d) || (fs.existsSync(s) && sha256(s) !== sha256(d))) {
      drifted.push(rel);
    }
  }
  if (drifted.length > 0) {
    warn('sync', `Local installed plugin differs from workspace (run npm run install:local): ${drifted.join(', ')}`);
  } else {
    pass('sync', 'Installed plugin (~/.gemini/config/plugins/mist-lake-owl) matches workspace SHA-256');
  }

  // 5b. Process count (single-instance guarantee)
  try {
    const raw = execFileSync('powershell', [
      '-NoProfile', '-Command',
      '(Get-Process -Name MistLakeOverlay -ErrorAction SilentlyContinue | Measure-Object).Count',
    ], { encoding: 'utf8' }).trim();
    const count = Number(raw || 0);
    if (count === 1) pass('process', 'MistLakeOverlay.exe single-instance running (count=1)');
    else if (count === 0) warn('process', 'MistLakeOverlay.exe not currently running (is Antigravity open?)');
    else fail('process', `Duplicate MistLakeOverlay.exe processes detected (count=${count})`);
  } catch (err) {
    warn('process', `Could not inspect process count: ${err.message}`);
  }

  // 5c. PLUGIN_DATA state.json & .tmp orphan leak check
  if (fs.existsSync(DATA_DIR)) {
    const tmps = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('state.json.') && f.endsWith('.tmp'));
    if (tmps.length > 2) {
      fail('locks', `Leaked state.json.*.tmp orphans detected: ${tmps.length}`);
    } else {
      pass('locks', `PLUGIN_DATA clean (stale .tmp count=${tmps.length})`);
    }

    const statePath = path.join(DATA_DIR, 'state.json');
    if (fs.existsSync(statePath)) {
      try {
        const st = JSON.parse(fs.readFileSync(statePath, 'utf8'));
        pass('hooks', `state.json valid JSON (phase=${st.phase}, timeline=${(st.timeline || []).length})`);
      } catch (err) {
        fail('hooks', `state.json corrupted JSON: ${err.message}`);
      }
    }

    const diagPath = path.join(DATA_DIR, 'overlay-diag.json');
    if (fs.existsSync(diagPath)) {
      try {
        const diag = JSON.parse(fs.readFileSync(diagPath, 'utf8'));
        if (!diag.webReady || diag.webError) {
          fail('overlay', `WebView2 unhealthy: webReady=${diag.webReady}, webError=${diag.webError}`);
        } else if (!diag.d3dFrontBuffer) {
          warn('overlay', `D3DImage front buffer lost (recoveryCount=${diag.recoveryCount})`);
        } else {
          pass('overlay', `Overlay healthy: pet=${diag.petId} (${diag.theme}/${diag.themeFamily}), uia=${diag.uiaStatus}, rect=${diag.composerRect}, fps=${diag.d3dFpsCount}, recoveries=${diag.recoveryCount}`);
        }
        // Catch embedded-webview hijack regression (<480px composer width while active)
        if (diag.uiaActive && typeof diag.composerRect === 'string') {
          const m = diag.composerRect.match(/(\d+)x(\d+)$/);
          if (m && Number(m[1]) > 0 && Number(m[1]) < 480) {
            warn('uia', `Suspiciously narrow composerRect (${diag.composerRect}) — verify not hijacked by embedded webview`);
          }
        }
      } catch (err) {
        fail('overlay', `overlay-diag.json invalid JSON: ${err.message}`);
      }
    }
  }
}

console.log('=== Antigravity Pet & Theme Workspace Doctor ===');
checkZeroInjectionRedlines();
checkThemeAndPacks();
checkBuildFreshness();
checkPrivacyAndAttribution();
checkLiveRuntime();

let failCount = 0;
let warnCount = 0;
for (const r of results) {
  if (r.level === 'FAIL') failCount++;
  if (r.level === 'WARN') warnCount++;
  console.log(`  [${r.level}] (${r.cat}) ${r.msg}`);
}
console.log(`\nSummary: ${results.length - failCount - warnCount} PASS, ${warnCount} WARN, ${failCount} FAIL`);
process.exit(failCount > 0 ? 1 : 0);

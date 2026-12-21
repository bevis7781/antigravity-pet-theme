import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import { WatercolorBirdEngine } from './webgl-bird-engine.js';

// Injected at build time into window.__MIST_LAKE_ASSETS__
const ASSETS = window.__MIST_LAKE_ASSETS__ || {
  textures: { day: '', night: '' },
  clips: {},
};

const PHASE_META = {
  idle:      { badge: '栖枝静候',   dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'neutral' },
  thinking:  { badge: '凝神思考中', dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'warning' },
  working:   { badge: '执行工具中', dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'primary' },
  waiting:   { badge: '等待确认',   dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'warning' },
  completed: { badge: '本轮已完成', dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'success' },
  error:     { badge: '遇到异常',   dayTitle: '林间小山雀', nightTitle: '静夜猫头鹰', tone: 'error' },
};

const DEMO_PHASES = [
  {
    phase: 'thinking',
    statusText: '凝神思考 · 构思方案',
    timeline: [
      { id: 'd1', status: 'done', label: '读取文件 · dark.json', durationMs: 180 },
      { id: 'd2', status: 'running', label: '模型深度思考与规划', durationMs: 0, startedAt: Date.now() - 4200 },
    ],
  },
  {
    phase: 'working',
    statusText: '编辑文件 · light.json',
    timeline: [
      { id: 'd1', status: 'done', label: '读取文件 · dark.json', durationMs: 180 },
      { id: 'd2', status: 'done', label: '模型深度思考与规划', durationMs: 5400 },
      { id: 'd3', status: 'running', label: '编辑文件 · light.json', durationMs: 0, startedAt: Date.now() - 900 },
    ],
  },
  {
    phase: 'completed',
    statusText: '本轮已完成 · 7.8s',
    timeline: [
      { id: 'd1', status: 'done', label: '读取文件 · dark.json', durationMs: 180 },
      { id: 'd2', status: 'done', label: '编辑文件 · light.json', durationMs: 1240 },
      { id: 'd3', status: 'done', label: '执行命令 · npm run check', durationMs: 620 },
    ],
  },
  {
    phase: 'idle',
    statusText: '栖枝静候',
    timeline: [],
  },
];

const ui = {
  root: document.documentElement,
  glCanvas: document.getElementById('glCanvas'),
  fxCanvas: document.getElementById('fxCanvas'),
  videoWrap: document.getElementById('videoWrap'),
  videoA: document.getElementById('videoA'),
  videoB: document.getElementById('videoB'),
  title: document.getElementById('companionTitle'),
  engineBadge: document.getElementById('engineBadge'),
  statusDot: document.getElementById('statusDot'),
  statusText: document.getElementById('statusText'),
  elapsedText: document.getElementById('elapsedText'),
  statsText: document.getElementById('statsText'),
  timelineList: document.getElementById('timelineList'),
  timelineToggle: document.getElementById('timelineToggle'),
  timelineBody: document.getElementById('timelineBody'),
  btnTheme: document.getElementById('btnTheme'),
  btnEngine: document.getElementById('btnEngine'),
  btnDemo: document.getElementById('btnDemo'),
  btnClear: document.getElementById('btnClear'),
};

const localState = {
  hostTheme: 'light',
  themeOverride: null,     // null (follow host) | 'light' | 'dark'
  engineMode: 'auto',      // 'auto' | 'webgl' | 'webm'
  demoIdx: -1,             // -1 = live Hooks mode
  collapsed: false,
  activeVideoSlot: 'A',
  currentClipKey: '',
  liveData: {
    phase: 'idle',
    statusText: '栖枝静候',
    phaseStartedAt: Date.now(),
    totalToolsInTurn: 0,
    errorCountInTurn: 0,
    timeline: [],
  },
};

const engine = new WatercolorBirdEngine({
  glCanvas: ui.glCanvas,
  fxCanvas: ui.fxCanvas,
  textures: ASSETS.textures,
});

function getEffectiveTheme() {
  return localState.themeOverride || localState.hostTheme || 'light';
}

function resolveClipKey(theme, phase) {
  const modeKey = theme === 'dark' ? 'night' : 'day';
  const clips = ASSETS.clips || {};
  const exact = `${modeKey}-${phase}`;
  if (clips[exact]) return exact;
  const fallbackIdle = `${modeKey}-idle`;
  if (clips[fallbackIdle]) return fallbackIdle;
  return '';
}

function syncVisualEngine(phase) {
  const theme = getEffectiveTheme();
  ui.root.dataset.theme = theme;
  engine.setMode(theme);
  engine.setPhase(phase);

  const clipKey = resolveClipKey(theme, phase);
  const useWebm = Boolean(clipKey) && (localState.engineMode === 'auto' || localState.engineMode === 'webm');

  if (useWebm) {
    ui.videoWrap.classList.add('active');
    ui.engineBadge.textContent = 'WebM 60fps';
    if (localState.currentClipKey !== clipKey) {
      localState.currentClipKey = clipKey;
      const incoming = localState.activeVideoSlot === 'A' ? ui.videoB : ui.videoA;
      const outgoing = localState.activeVideoSlot === 'A' ? ui.videoA : ui.videoB;
      incoming.src = ASSETS.clips[clipKey];
      incoming.currentTime = 0;
      incoming.play().catch(() => {});
      incoming.classList.add('visible');
      outgoing.classList.remove('visible');
      localState.activeVideoSlot = localState.activeVideoSlot === 'A' ? 'B' : 'A';
    }
  } else {
    ui.videoWrap.classList.remove('active');
    localState.currentClipKey = '';
    ui.engineBadge.textContent = '2.5D 水彩 60fps';
  }

  const hasAnyClip = Object.keys(ASSETS.clips || {}).length > 0;
  ui.btnEngine.disabled = !hasAnyClip;
  ui.btnEngine.title = hasAnyClip
    ? '切换 2.5D 水彩骨骼 / WebM 视频引擎'
    : '已预留 WebM 槽位：导入 .webm 后可一键切换';
}

function fmtDuration(ms) {
  if (!ms || ms < 0) return '0.0s';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function renderUI() {
  const theme = getEffectiveTheme();
  const data = localState.demoIdx >= 0 ? DEMO_PHASES[localState.demoIdx] : localState.liveData;
  const phase = data.phase || 'idle';
  const meta = PHASE_META[phase] || PHASE_META.idle;

  syncVisualEngine(phase);

  ui.title.textContent = theme === 'dark' ? meta.nightTitle : meta.dayTitle;
  ui.btnTheme.textContent = localState.themeOverride
    ? (theme === 'dark' ? '🌙 锁定夜' : '☀ 锁定日')
    : (theme === 'dark' ? '🌙 随宿主·夜' : '☀ 随宿主·日');
  ui.btnDemo.textContent = localState.demoIdx >= 0 ? '退出试看' : '试看动态';

  ui.statusDot.dataset.tone = meta.tone;
  ui.statusDot.classList.toggle('pulsing', phase === 'thinking' || phase === 'working' || phase === 'waiting');
  ui.statusText.textContent = data.statusText || meta.badge;

  const isRunning = phase === 'thinking' || phase === 'working' || phase === 'waiting';
  if (isRunning && data.phaseStartedAt) {
    ui.elapsedText.textContent = fmtDuration(Date.now() - data.phaseStartedAt);
  } else {
    ui.elapsedText.textContent = localState.demoIdx >= 0 ? '演示模式' : '实时同步';
  }

  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  const totalTools = data.totalToolsInTurn ?? timeline.filter((t) => t.kind === 'tool' || t.status).length;
  const errCount = data.errorCountInTurn ?? timeline.filter((t) => t.status === 'error').length;
  ui.statsText.textContent = errCount > 0 ? `${totalTools} 步 · ${errCount} 异常` : `${totalTools} 步`;

  if (timeline.length === 0) {
    ui.timelineList.innerHTML = `<div class="empty-tip">发送消息后，这里将实时记录每一步推理与工具耗时。</div>`;
  } else {
    ui.timelineList.innerHTML = timeline.slice(0, 14).map((item) => {
      const icon = item.status === 'done' ? '✓' : (item.status === 'error' ? '✕' : '●');
      const dur = item.status === 'running' && item.startedAt
        ? fmtDuration(Date.now() - item.startedAt)
        : fmtDuration(item.durationMs || 0);
      return `<div class="tl-row" data-status="${item.status || 'done'}">
        <span class="tl-icon">${icon}</span>
        <span class="tl-label" title="${escapeHtml(item.label || '')}">${escapeHtml(item.label || '')}</span>
        <span class="tl-dur">${dur}</span>
      </div>`;
    }).join('');
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Button handlers
ui.btnTheme.onclick = () => {
  if (localState.themeOverride === null) {
    localState.themeOverride = localState.hostTheme === 'dark' ? 'light' : 'dark';
  } else if (localState.themeOverride !== localState.hostTheme) {
    localState.themeOverride = localState.hostTheme;
  } else {
    localState.themeOverride = null;
  }
  renderUI();
};

ui.btnEngine.onclick = () => {
  localState.engineMode = localState.engineMode === 'webgl' ? 'auto' : 'webgl';
  renderUI();
};

ui.btnDemo.onclick = () => {
  if (localState.demoIdx < 0) {
    localState.demoIdx = 0;
  } else if (localState.demoIdx < DEMO_PHASES.length - 1) {
    localState.demoIdx += 1;
  } else {
    localState.demoIdx = -1;
  }
  renderUI();
};

ui.timelineToggle.onclick = () => {
  localState.collapsed = !localState.collapsed;
  ui.timelineBody.classList.toggle('collapsed', localState.collapsed);
  ui.timelineToggle.textContent = localState.collapsed ? '展开时间线 ▾' : '收起时间线 ▴';
};

// Connect MCP Apps SDK (if inside Antigravity host; gracefully degrades in standalone browser preview)
let mcpApp = null;
let pollInFlight = false;

async function pollLiveState() {
  if (!mcpApp || pollInFlight || localState.demoIdx >= 0) return;
  const caps = mcpApp.getHostCapabilities?.();
  if (!caps?.serverTools) return;
  pollInFlight = true;
  try {
    const res = await mcpApp.callServerTool({ name: 'get_companion_state', arguments: {} });
    if (res?.structuredContent) {
      localState.liveData = res.structuredContent;
      renderUI();
    }
  } catch {
    // ignore transient teardown/network errors
  } finally {
    pollInFlight = false;
  }
}

ui.btnClear.onclick = async () => {
  localState.liveData.timeline = [];
  localState.liveData.totalToolsInTurn = 0;
  localState.liveData.errorCountInTurn = 0;
  renderUI();
  if (mcpApp?.getHostCapabilities?.()?.serverTools) {
    try {
      await mcpApp.callServerTool({ name: 'clear_companion_timeline', arguments: {} });
    } catch {}
  }
};

function applyHostContext(ctx) {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
    localState.hostTheme = ctx.theme === 'dark' ? 'dark' : 'light';
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  renderUI();
}

async function boot() {
  engine.start();
  renderUI();

  // Lightweight UI clock tick for live running durations
  setInterval(() => {
    const data = localState.demoIdx >= 0 ? DEMO_PHASES[localState.demoIdx] : localState.liveData;
    if (data.phase === 'thinking' || data.phase === 'working' || data.phase === 'waiting') {
      renderUI();
    }
  }, 250);

  // Detect standalone preview vs Antigravity iframe
  if (window.parent === window) {
    // Standalone browser preview mode: auto-enable light/dark & demo button
    return;
  }

  try {
    mcpApp = new App({ name: 'mist-lake-companion', version: '1.0.0' }, {});
    mcpApp.ontoolresult = (result) => {
      if (result?.structuredContent) {
        localState.liveData = result.structuredContent;
        renderUI();
      }
    };
    mcpApp.onhostcontextchanged = (ctx) => applyHostContext(ctx);

    await mcpApp.connect();
    applyHostContext(mcpApp.getHostContext());

    // Poll local state.json via app-only server tool (zero model tokens)
    pollLiveState();
    setInterval(pollLiveState, 700);
  } catch (err) {
    console.warn('MCP App handshake skipped (standalone mode):', err);
  }
}

boot();

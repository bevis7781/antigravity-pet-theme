#!/usr/bin/env node
/**
 * Ultra-fast Antigravity Lifecycle Hook reporter for Mist Lake Companion.
 * Reads protojson payload from stdin, updates atomic state.json in PLUGIN_DATA,
 * and always fails open with valid minimal JSON on stdout.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const MAX_TIMELINE_ITEMS = 24;

function getDataDir() {
  if (process.env.PLUGIN_DATA && process.env.PLUGIN_DATA.trim()) {
    return process.env.PLUGIN_DATA.trim();
  }
  return path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'mist-lake-owl');
}

function summarizeArgs(name, args) {
  if (!args || typeof args !== 'object') return '';
  const pathKeys = ['Path', 'path', 'AbsolutePath', 'TargetFile', 'File', 'file'];
  for (const k of pathKeys) {
    if (typeof args[k] === 'string' && args[k].trim()) {
      return path.basename(args[k].trim());
    }
  }
  if (typeof args.toolSummary === 'string' && args.toolSummary.trim()) {
    return args.toolSummary.trim().slice(0, 36);
  }
  if (typeof args.CommandLine === 'string' && args.CommandLine.trim()) {
    return args.CommandLine.trim().replace(/\s+/g, ' ').slice(0, 36);
  }
  if (typeof args.query === 'string' && args.query.trim()) {
    return args.query.trim().slice(0, 36);
  }
  if (typeof args.Role === 'string' && args.Role.trim()) {
    return args.Role.trim().slice(0, 32);
  }
  if (typeof args.ToolName === 'string' && args.ToolName.trim()) {
    return args.ToolName.trim().slice(0, 32);
  }
  return '';
}

function friendlyToolLabel(name, detail) {
  const map = {
    read_file: '读取文件',
    write_file: '写入文件',
    edit_file: '编辑文件',
    run_command: '执行命令',
    search_web: '检索网页',
    invoke_subagent: '派发子代理',
    call_mcp_tool: '调用工具',
    ask_question: '等待确认',
    update_steps: '更新进度',
    update_focus: '聚焦任务',
    manage_task: '管理任务',
  };
  const label = map[name] || name || '工具调用';
  return detail ? `${label} · ${detail}` : label;
}

function loadState(stateFile) {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore corrupt state
  }
  return {
    version: 1,
    phase: 'idle',
    statusText: '栖枝静候',
    conversationId: '',
    modelName: '',
    turnStartedAt: 0,
    phaseStartedAt: Date.now(),
    updatedAt: Date.now(),
    invocationNum: 0,
    totalToolsInTurn: 0,
    errorCountInTurn: 0,
    lastError: '',
    activeTools: {},
    timeline: [],
  };
}

function writeAtomic(stateFile, state) {
  const dir = path.dirname(stateFile);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${stateFile}.${process.pid}.${Date.now()}.tmp`;
  const data = JSON.stringify(state, null, 2);
  try {
    fs.writeFileSync(tmp, data, 'utf8');
    try {
      fs.renameSync(tmp, stateFile);
    } catch {
      try {
        fs.writeFileSync(stateFile, data, 'utf8');
      } catch {
        // fail open on transient Windows reader lock
      }
    }
  } finally {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
  }
  // Opportunistically sweep any stale tmp orphans older than 60s
  try {
    const cutoff = Date.now() - 60_000;
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('state.json.') && f.endsWith('.tmp')) {
        const full = path.join(dir, f);
        try {
          if (fs.statSync(full).mtimeMs < cutoff) fs.unlinkSync(full);
        } catch {}
      }
    }
  } catch {}
}

function readStdin() {
  return new Promise((resolve) => {
    let raw = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { raw += chunk; });
    process.stdin.on('end', () => resolve(raw));
    process.stdin.on('error', () => resolve(raw));
  });
}

async function main() {
  const raw = await readStdin();
  let payload = {};
  try {
    if (raw.trim()) payload = JSON.parse(raw);
  } catch {
    payload = {};
  }

  const event = String(payload.hookEventName || '');
  const now = Date.now();
  const dataDir = getDataDir();
  const stateFile = path.join(dataDir, 'state.json');

  try {
    const state = loadState(stateFile);
    const convId = String(payload.conversationId || state.conversationId || '');

    if (convId && state.conversationId && convId !== state.conversationId && event === 'SessionStart') {
      state.timeline = [];
      state.activeTools = {};
      state.totalToolsInTurn = 0;
      state.errorCountInTurn = 0;
      state.lastError = '';
    }
    if (convId) state.conversationId = convId;
    if (payload.modelName) state.modelName = String(payload.modelName);

    const pushTimeline = (entry) => {
      state.timeline.unshift(entry);
      if (state.timeline.length > MAX_TIMELINE_ITEMS) {
        state.timeline.length = MAX_TIMELINE_ITEMS;
      }
    };

    if (event === 'SessionStart') {
      state.phase = 'idle';
      state.statusText = '栖枝静候 · 新会话已就绪';
      state.phaseStartedAt = now;
      state.turnStartedAt = 0;
      state.activeTools = {};
      state.lastError = '';
      pushTimeline({
        id: `session-${now}`,
        kind: 'session',
        status: 'done',
        label: '新会话启动',
        startedAt: now,
        endedAt: now,
        durationMs: 0,
      });
    } else if (event === 'PreInvocation') {
      const invNum = Number(payload.invocationNum || 0);
      if (invNum === 0) {
        state.turnStartedAt = now;
        state.totalToolsInTurn = 0;
        state.errorCountInTurn = 0;
        state.lastError = '';
        state.activeTools = {};
        state.timeline = [];
      }
      state.invocationNum = invNum;
      state.phase = 'thinking';
      state.phaseStartedAt = now;
      state.statusText = invNum === 0 ? '凝神思考中' : `继续推理 · 第 ${invNum + 1} 轮`;
      // mark any previous thinking step done
      for (const item of state.timeline) {
        if (item.kind === 'thinking' && item.status === 'running') {
          item.status = 'done';
          item.endedAt = now;
          item.durationMs = Math.max(0, now - item.startedAt);
        }
      }
      pushTimeline({
        id: `think-${invNum}-${now}`,
        kind: 'thinking',
        status: 'running',
        label: invNum === 0 ? '模型思考与规划' : `第 ${invNum + 1} 轮推理`,
        startedAt: now,
        endedAt: 0,
        durationMs: 0,
      });
    } else if (event === 'PreToolUse') {
      const tc = payload.toolCall || {};
      const toolId = String(tc.id || `tool-${now}`);
      const toolName = String(tc.name || 'tool');
      // Avoid self-polling telemetry noise from our own companion server
      if (!toolName.includes('get_companion_state')) {
        const detail = summarizeArgs(toolName, tc.args);
        const label = friendlyToolLabel(toolName, detail);
        // Complete currently running thinking entry
        for (const item of state.timeline) {
          if (item.kind === 'thinking' && item.status === 'running') {
            item.status = 'done';
            item.endedAt = now;
            item.durationMs = Math.max(0, now - item.startedAt);
          }
        }
        state.totalToolsInTurn += 1;
        state.phase = toolName === 'ask_question' ? 'waiting' : 'working';
        state.phaseStartedAt = now;
        state.statusText = label;
        state.activeTools[toolId] = { toolName, label, startedAt: now };
        pushTimeline({
          id: toolId,
          kind: 'tool',
          toolName,
          status: 'running',
          label,
          startedAt: now,
          endedAt: 0,
          durationMs: 0,
        });
      }
    } else if (event === 'PostToolUse') {
      const tc = payload.toolCall || {};
      const toolId = String(tc.id || '');
      const toolName = String(tc.name || '');
      if (!toolName.includes('get_companion_state')) {
        const hasErr = Boolean(payload.error && String(payload.error).trim());
        if (hasErr) {
          state.errorCountInTurn += 1;
          state.lastError = String(payload.error).slice(0, 120);
        }
        const entry = state.timeline.find((it) => it.id === toolId) ||
          state.timeline.find((it) => it.kind === 'tool' && it.status === 'running');
        if (entry) {
          entry.status = hasErr ? 'error' : 'done';
          entry.endedAt = now;
          entry.durationMs = Math.max(0, now - entry.startedAt);
          if (hasErr) entry.error = state.lastError;
        }
        delete state.activeTools[toolId];
        const remaining = Object.values(state.activeTools);
        if (remaining.length > 0) {
          state.phase = 'working';
          state.statusText = remaining[0].label;
        } else if (hasErr) {
          state.phase = 'error';
          state.phaseStartedAt = now;
          state.statusText = `工具异常 · ${toolName || '检查日志'}`;
        } else {
          state.phase = 'thinking';
          state.phaseStartedAt = now;
          state.statusText = '整理工具结果';
        }
      }
    } else if (event === 'PostInvocation') {
      for (const item of state.timeline) {
        if (item.kind === 'thinking' && item.status === 'running') {
          item.status = 'done';
          item.endedAt = now;
          item.durationMs = Math.max(0, now - item.startedAt);
        }
      }
    } else if (event === 'Stop') {
      const reason = String(payload.terminationReason || 'NO_TOOL_CALL');
      const hasErr = reason === 'ERROR' || Boolean(payload.error && String(payload.error).trim());
      for (const item of state.timeline) {
        if (item.status === 'running') {
          item.status = hasErr ? 'error' : 'done';
          item.endedAt = now;
          item.durationMs = Math.max(0, now - item.startedAt);
        }
      }
      state.activeTools = {};
      state.phaseStartedAt = now;
      if (hasErr) {
        state.phase = 'error';
        state.lastError = String(payload.error || reason).slice(0, 120);
        state.statusText = '本轮遇到异常';
      } else if (reason === 'USER_CANCELED') {
        state.phase = 'idle';
        state.statusText = '已暂停 · 栖枝静候';
      } else {
        state.phase = 'completed';
        const totalMs = state.turnStartedAt ? Math.max(0, now - state.turnStartedAt) : 0;
        const sec = (totalMs / 1000).toFixed(1);
        state.statusText = `本轮已完成 · ${sec}s`;
      }
    }

    state.updatedAt = now;
    writeAtomic(stateFile, state);
  } catch {
    // Always fail open so hooks never disrupt the agent loop
  }

  // Strict protojson-compliant empty/allow stdout response
  if (event === 'PreToolUse') {
    process.stdout.write('{"decision":"allow"}\n');
  } else {
    process.stdout.write('{}\n');
  }
}

main();

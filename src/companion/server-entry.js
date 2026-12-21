#!/usr/bin/env node
/**
 * Official MCP App Server for Mist Lake & Moonlit Owl Companion.
 * Exposes:
 *  - Resource ui://mist-lake/companion.html (self-contained 60fps WebGL/WebM panel)
 *  - Tool open_mist_lake_companion (aux_pane + global entrypoints)
 *  - App-only tools get_companion_state & clear_companion_timeline (zero model context cost)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_URI = 'ui://mist-lake/companion.html';

function readFlag(prefix) {
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg ? arg.slice(prefix.length) : '';
}

const PLUGIN_ROOT = readFlag('--plugin-root=') || path.resolve(__dirname, '..');
const DATA_DIR = readFlag('--data-dir=') ||
  process.env.PLUGIN_DATA ||
  path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'mist-lake-owl');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const HTML_FILE = process.env.MIST_LAKE_APP_HTML || path.join(PLUGIN_ROOT, 'companion', 'app.html');

function readLiveState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        // Auto-settle stale "running" states after 10 minutes of inactivity
        const ageMs = Date.now() - Number(parsed.updatedAt || 0);
        if (ageMs > 10 * 60 * 1000 && ['thinking', 'working', 'waiting'].includes(parsed.phase)) {
          return { ...parsed, phase: 'idle', statusText: '栖枝静候' };
        }
        return parsed;
      }
    }
  } catch {
    // ignore transient read race
  }
  return {
    version: 1,
    phase: 'idle',
    statusText: '栖枝静候',
    phaseStartedAt: Date.now(),
    updatedAt: Date.now(),
    totalToolsInTurn: 0,
    errorCountInTurn: 0,
    timeline: [],
  };
}

const server = new Server(
  { name: 'mist-lake-companion', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: '澄湖青岚 · 山雀/猫头鹰实时进度伙伴',
      description: '60fps 2.5D watercolor & WebM dual-engine side-pane companion with real-time step timeline.',
      mimeType: 'text/html;profile=mcp-app',
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource URI: ${request.params.uri}`);
  }
  const html = fs.readFileSync(HTML_FILE, 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'open_mist_lake_companion',
      title: '澄湖山雀 · 进度伙伴',
      description: 'Open the Mist Lake & Moonlit Owl 60fps watercolor companion side-pane panel with real-time step timeline.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      _meta: {
        ui: {
          resourceUri: APP_URI,
        },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: '澄湖伙伴' },
          ],
        },
      },
    },
    {
      name: 'get_companion_state',
      title: 'Get Companion Telemetry State',
      description: 'App-only tool that reads the latest Lifecycle Hooks telemetry and step timeline.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
    {
      name: 'clear_companion_timeline',
      title: 'Clear Companion Timeline',
      description: 'App-only tool that clears recorded timeline steps.',
      inputSchema: {
        type: 'object',
        properties: {},
      },
      _meta: {
        ui: {
          visibility: ['app'],
        },
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name } = request.params;

  if (name === 'open_mist_lake_companion') {
    const state = readLiveState();
    return {
      content: [
        {
          type: 'text',
          text: `澄湖伙伴面板已开启（当前状态：${state.statusText || '栖枝静候'}）。`,
        },
      ],
      structuredContent: state,
    };
  }

  if (name === 'get_companion_state') {
    const state = readLiveState();
    return {
      content: [{ type: 'text', text: state.phase || 'idle' }],
      structuredContent: state,
    };
  }

  if (name === 'clear_companion_timeline') {
    const state = readLiveState();
    state.timeline = [];
    state.totalToolsInTurn = 0;
    state.errorCountInTurn = 0;
    state.updatedAt = Date.now();
    try {
      fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch {}
    return {
      content: [{ type: 'text', text: 'cleared' }],
      structuredContent: state,
    };
  }

  throw new Error(`Unknown tool: ${name}`);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('mist-lake-companion server error:', err);
  process.exit(1);
});

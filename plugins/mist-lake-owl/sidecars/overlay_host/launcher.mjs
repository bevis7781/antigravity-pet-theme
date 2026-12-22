#!/usr/bin/env node
/**
 * Official Antigravity Sidecar launcher for MistLakeOverlay.exe.
 * Automatically starts the zero-injection transparent overlay when Antigravity launches,
 * passes PLUGIN_DATA & parent PID for zero-zombie guarantee, and cleanly terminates on shutdown.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, '..', '..');
const exePath = path.join(__dirname, 'MistLakeOverlay.exe');
const htmlPath = path.join(pluginRoot, 'companion', 'overlay.html');
const dataDir = process.env.PLUGIN_DATA ||
  path.join(os.homedir(), '.gemini', 'config', 'plugin-data', 'mist-lake-owl');

if (process.platform !== 'win32' || !fs.existsSync(exePath) || !fs.existsSync(htmlPath)) {
  // Keep sidecar alive quietly on unsupported platforms or before first build
  setInterval(() => {}, 60_000);
} else {
  const child = spawn(
    exePath,
    [
      `--html=${htmlPath}`,
      `--data-dir=${dataDir}`,
      `--parent-pid=${process.pid}`,
    ],
    {
      cwd: __dirname,
      stdio: 'ignore',
      windowsHide: false,
    }
  );

  const cleanup = () => {
    try { child.kill(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('exit', () => {
    try { child.kill(); } catch {}
  });
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
}

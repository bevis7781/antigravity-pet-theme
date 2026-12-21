#!/usr/bin/env node
/**
 * Lock-free in-place sync of plugins/mist-lake-owl/ -> ~/.gemini/config/plugins/mist-lake-owl/.
 * Skips unchanged DLLs and uses rename-then-copy hot-swap on Windows so Sidecar auto-restart
 * never causes EBUSY file locks.
 */
import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, '..', 'plugins', 'mist-lake-owl');
const DEST_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'mist-lake-owl');

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

let updatedCount = 0;
let skippedCount = 0;

function syncDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  // Clean up leftover .old files if unlocked
  for (const e of fs.readdirSync(dest)) {
    if (e.endsWith('.old')) {
      try { fs.unlinkSync(path.join(dest, e)); } catch {}
    }
  }
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith('.DS_Store') || entry.name.endsWith('.xml')) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      syncDir(s, d);
    } else {
      if (fs.existsSync(d)) {
        try {
          if (fs.statSync(s).size === fs.statSync(d).size && sha256(s) === sha256(d)) {
            skippedCount++;
            continue;
          }
        } catch {}
      }
      try {
        fs.copyFileSync(s, d);
      } catch (err) {
        if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
          const oldPath = `${d}.${Date.now()}.old`;
          fs.renameSync(d, oldPath);
          fs.copyFileSync(s, d);
        } else {
          throw err;
        }
      }
      updatedCount++;
    }
  }
}

syncDir(SRC_DIR, DEST_DIR);

// Restart running MistLakeOverlay so Sidecar immediately respawns the brand-new binary
if (process.platform === 'win32') {
  try {
    execSync('taskkill /F /IM MistLakeOverlay.exe >nul 2>&1', { stdio: 'ignore' });
  } catch {}
}

console.log(`Synced mist-lake-owl -> ${DEST_DIR} (updated=${updatedCount}, unchanged=${skippedCount})`);

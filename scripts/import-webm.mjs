#!/usr/bin/env node
/**
 * Route-2 WebM Hot-Swap Importer:
 * Converts any I2V short video (MP4/MOV/WebM from Kling, Veo, Wan, Runway, etc.)
 * into a crisp, lightweight 60fps VP9 WebM clip for the Mist Lake Companion state machine,
 * then rebuilds companion/app.html automatically.
 *
 * Usage:
 *   node scripts/import-webm.mjs <input-video> <mode:day|night> <state:idle|thinking|working|completed|error> [--fps=60] [--width=480]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIPS_DIR = path.resolve(__dirname, '..', 'plugins', 'mist-lake-owl', 'assets', 'companion', 'clips');

const args = process.argv.slice(2);
if (args.length < 3) {
  console.log(`Usage:
  node scripts/import-webm.mjs <input-video> <day|night> <idle|thinking|working|completed|error> [--fps=60] [--width=480]

Example:
  node scripts/import-webm.mjs ./owl-think.mp4 night thinking --fps=60`);
  process.exit(1);
}

const [input, mode, state] = args;
const fpsArg = args.find((a) => a.startsWith('--fps='));
const widthArg = args.find((a) => a.startsWith('--width='));
const fps = fpsArg ? Number(fpsArg.split('=')[1]) : 60;
const width = widthArg ? Number(widthArg.split('=')[1]) : 480;

if (!['day', 'night'].includes(mode)) throw new Error('mode must be "day" or "night"');
if (!['idle', 'thinking', 'working', 'completed', 'error'].includes(state)) {
  throw new Error('state must be one of idle|thinking|working|completed|error');
}
if (!fs.existsSync(input)) throw new Error(`Input file not found: ${input}`);

fs.mkdirSync(CLIPS_DIR, { recursive: true });
const outFile = path.join(CLIPS_DIR, `${mode}-${state}.webm`);

const vf = `scale=${width}:-2:flags=lanczos,minterpolate=fps=${fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`;
console.log(`Transcoding ${input} -> ${outFile} (${width}px, ${fps}fps VP9)...`);

execFileSync('ffmpeg', [
  '-y', '-i', input,
  '-an',
  '-vf', vf,
  '-c:v', 'libvpx-vp9',
  '-b:v', '0',
  '-crf', '30',
  '-pix_fmt', 'yuv420p',
  '-row-mt', '1',
  outFile,
], { stdio: 'inherit' });

const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Saved ${outFile} (${kb} KiB). Now run: npm run build && npm run install:local`);

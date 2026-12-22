#!/usr/bin/env node
/**
 * Route-2 WebM Hot-Swap Importer:
 * Converts any I2V short video (MP4/MOV/WebM from Kling, Veo, Wan, Runway, etc.)
 * into a crisp, lightweight 60fps VP9 WebM clip for any Pet Pack.
 *
 * Usage:
 *   # Mist Lake Birds (default):
 *   node scripts/import-webm.mjs ./owl-think.mp4 night thinking --fps=60
 *
 *   # Humanoid Pet Pack (e.g. gemini-chan):
 *   node scripts/import-webm.mjs ./run.mp4 run --pet=gemini-chan --fps=60 --width=240
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(__dirname, '..', 'plugins', 'mist-lake-owl');

const args = process.argv.slice(2);
const petArg = args.find((a) => a.startsWith('--pet='));
const fpsArg = args.find((a) => a.startsWith('--fps='));
const widthArg = args.find((a) => a.startsWith('--width='));
const positional = args.filter((a) => !a.startsWith('--'));

const petId = petArg ? petArg.split('=')[1].trim() : 'mist-lake-birds';
const fps = fpsArg ? Number(fpsArg.split('=')[1]) : 60;
const width = widthArg ? Number(widthArg.split('=')[1]) : (petId === 'mist-lake-birds' ? 480 : 240);

let input = '';
let outFile = '';

if (petId === 'mist-lake-birds') {
  if (positional.length < 3) {
    console.log(`Usage:
  node scripts/import-webm.mjs <input-video> <day|night> <idle|thinking|working|completed|error> [--fps=60] [--width=480]
  node scripts/import-webm.mjs <input-video> <run|walk|sit|think|celebrate|error> --pet=gemini-chan [--fps=60] [--width=240]`);
    process.exit(1);
  }
  const [src, mode, state] = positional;
  if (!['day', 'night'].includes(mode)) throw new Error('mode must be "day" or "night"');
  if (!['idle', 'thinking', 'working', 'completed', 'error'].includes(state)) {
    throw new Error('state must be one of idle|thinking|working|completed|error');
  }
  input = src;
  const clipsDir = path.join(PLUGIN_DIR, 'assets', 'companion', 'clips');
  fs.mkdirSync(clipsDir, { recursive: true });
  outFile = path.join(clipsDir, `${mode}-${state}.webm`);
} else {
  if (positional.length < 2) {
    console.log(`Usage:
  node scripts/import-webm.mjs <input-video> <run|walk|sit|think|celebrate|error> --pet=${petId} [--fps=60] [--width=240]`);
    process.exit(1);
  }
  const [src, slot] = positional;
  if (!['run', 'walk', 'sit', 'think', 'celebrate', 'error'].includes(slot)) {
    throw new Error('slot must be one of run|walk|sit|think|celebrate|error');
  }
  input = src;
  const clipsDir = path.join(PLUGIN_DIR, 'assets', 'pets', petId, 'clips');
  fs.mkdirSync(clipsDir, { recursive: true });
  outFile = path.join(clipsDir, `${slot}.webm`);
}

if (!fs.existsSync(input)) throw new Error(`Input file not found: ${input}`);

const vf = `scale=${width}:-2:flags=lanczos,minterpolate=fps=${fps}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`;
console.log(`Transcoding ${input} -> ${outFile} (${width}px, ${fps}fps VP9)...`);

execFileSync('ffmpeg', [
  '-y', '-i', input,
  '-an',
  '-vf', vf,
  '-c:v', 'libvpx-vp9',
  '-b:v', '0',
  '-crf', '30',
  '-pix_fmt', 'yuva420p',
  '-row-mt', '1',
  outFile,
], { stdio: 'inherit' });

const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Saved ${outFile} (${kb} KiB). Now run: npm run build && npm run install:local`);

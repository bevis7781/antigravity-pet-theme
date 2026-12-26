#!/usr/bin/env node
/**
 * Theme validator for Mist Lake & Moonlit Owl plugin.
 * Checks plugin.json, reserved preset labels, dual-mode completeness,
 * WCAG 2.1 contrast thresholds, SVG safety whitelist, and raster limits.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(__dirname, '..', 'plugins', 'mist-lake-owl');

const RESERVED_BOTH = new Set(['default', 'catppuccin', 'everforest', 'gruvbox material']);
const RESERVED_LIGHT = new Set(['default light', 'legacy light', 'one light', 'solarized light']);
const RESERVED_DARK = new Set([
  'default dark', 'legacy dark', 'dracula', 'monokai', 'nord',
  'one dark pro', 'solarized dark', 'tokyo night', 'vesper',
]);

const FORBIDDEN_SVG_PATTERNS = [
  /<script\b/i,
  /<foreignObject\b/i,
  /<iframe\b/i,
  /\son[a-z]+\s*=/i,
  /javascript:/i,
  /<!DOCTYPE[^>]*\[/i,
  /<!ENTITY\b/i,
  /@import\b/i,
  /https?:\/\//i,
];

function hexToRgb(hex) {
  let clean = hex.replace(/^#/, '');
  if (clean.length === 3) clean = clean.split('').map((c) => c + c).join('');
  if (clean.length === 8) clean = clean.slice(0, 6);
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function isOpaqueHex(v) {
  return typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);
}

const errors = [];
const checks = [];

// 1. Validate plugin.json
const manifestPath = path.join(PLUGIN_DIR, 'plugin.json');
if (!fs.existsSync(manifestPath)) {
  errors.push('Missing plugin.json');
} else {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (!manifest.name || !/^[a-z0-9-]+$/.test(manifest.name)) {
    errors.push(`Invalid plugin.json name: ${manifest.name}`);
  }
  if (!manifest.description) errors.push('Missing plugin.json description');
  if (manifest.logo) {
    const logoPath = path.join(PLUGIN_DIR, manifest.logo);
    if (!fs.existsSync(logoPath)) errors.push(`Missing logo: ${manifest.logo}`);
  }
  checks.push(`plugin.json OK (${manifest.name} v${manifest.version || '0.0.0'})`);
}

// 2. Validate themes/*.json
const themesDir = path.join(PLUGIN_DIR, 'themes');
const themeFiles = fs.readdirSync(themesDir).filter((f) => f.endsWith('.json')).sort();
const modesByLabel = new Map();

for (const file of themeFiles) {
  const full = path.join(themesDir, file);
  const stat = fs.statSync(full);
  if (stat.size > 64 * 1024) errors.push(`${file} exceeds 64 KiB`);

  const theme = JSON.parse(fs.readFileSync(full, 'utf8'));
  const mode = (theme.mode || 'dark').toLowerCase();
  const labelKey = String(theme.label || theme.id || file).trim();
  if (!modesByLabel.has(labelKey)) modesByLabel.set(labelKey, new Set());
  modesByLabel.get(labelKey).add(mode);

  const labelLower = String(theme.label || theme.id || '').trim().toLowerCase();
  if (
    RESERVED_BOTH.has(labelLower) ||
    (mode === 'light' && RESERVED_LIGHT.has(labelLower)) ||
    (mode === 'dark' && RESERVED_DARK.has(labelLower))
  ) {
    errors.push(`${file} uses reserved label: ${theme.label}`);
  }

  const seeds = theme.seeds || {};
  for (const key of ['background', 'foreground', 'primary', 'primaryForeground', 'codeForeground']) {
    if (!isOpaqueHex(seeds[key])) {
      errors.push(`${file} core seed "${key}" must be opaque #rgb/#rrggbb (got ${seeds[key]})`);
    }
  }

  if (isOpaqueHex(seeds.foreground) && isOpaqueHex(seeds.background)) {
    const bodyBg = contrastRatio(seeds.foreground, seeds.background);
    if (bodyBg < 4.5) errors.push(`${file} foreground/background contrast ${bodyBg.toFixed(2)} < 4.5`);
    const bodyCard = isOpaqueHex(seeds.card) ? contrastRatio(seeds.foreground, seeds.card) : bodyBg;
    if (bodyCard < 4.5) errors.push(`${file} foreground/card contrast ${bodyCard.toFixed(2)} < 4.5`);
    const btn = contrastRatio(seeds.primaryForeground, seeds.primary);
    if (btn < 4.5) errors.push(`${file} primaryForeground/primary contrast ${btn.toFixed(2)} < 4.5`);
    const cmt = theme.syntax?.comment ? contrastRatio(theme.syntax.comment, seeds.background) : 4.0;
    if (cmt < 3.0) errors.push(`${file} syntax.comment/background contrast ${cmt.toFixed(2)} < 3.0`);
    checks.push(
      `${file} [${mode}]: body=${bodyBg.toFixed(2)}:1, card=${bodyCard.toFixed(2)}:1, primary=${btn.toFixed(2)}:1, comment=${cmt.toFixed(2)}:1`
    );
  }

  // Validate wallpapers
  for (const [slot, wp] of Object.entries(theme.wallpapers || {})) {
    if (!wp || !wp.src) continue;
    const wpPath = path.resolve(PLUGIN_DIR, wp.src);
    if (!wpPath.startsWith(PLUGIN_DIR)) {
      errors.push(`${file} wallpaper ${slot} escapes plugin dir: ${wp.src}`);
      continue;
    }
    if (!fs.existsSync(wpPath)) {
      errors.push(`${file} missing wallpaper ${slot}: ${wp.src}`);
      continue;
    }
    const ext = path.extname(wpPath).toLowerCase();
    const wpStat = fs.statSync(wpPath);
    if (ext === '.svg') {
      if (wpStat.size > 512 * 1024) errors.push(`${wp.src} exceeds 512 KiB`);
      const svgText = fs.readFileSync(wpPath, 'utf8');
      if (!svgText.includes('http://www.w3.org/2000/svg')) {
        errors.push(`${wp.src} missing standard SVG xmlns`);
      }
      const strippedXmlns = svgText
        .replace(/xmlns(?:[:a-z0-9_-]+)?="http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)"/gi, '');
      for (const pat of FORBIDDEN_SVG_PATTERNS) {
        if (pat.test(strippedXmlns)) errors.push(`${wp.src} matches forbidden SVG pattern ${pat}`);
      }
    } else if (['.webp', '.png', '.jpg', '.jpeg'].includes(ext)) {
      if (wpStat.size > 4 * 1024 * 1024) errors.push(`${wp.src} exceeds 4 MiB`);
    } else {
      errors.push(`${wp.src} unsupported wallpaper extension ${ext}`);
    }
  }
}

for (const [label, modes] of modesByLabel.entries()) {
  if (!modes.has('light') || !modes.has('dark')) {
    errors.push(`Dual-mode check failed for "${label}": both light and dark variants are required`);
  }
}

// 2b. Validate Pet Packs (assets/pets/*/pet.json)
const petsDir = path.join(PLUGIN_DIR, 'assets', 'pets');
if (fs.existsSync(petsDir)) {
  const packDirs = fs.readdirSync(petsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  for (const dirName of packDirs) {
    const manifestPath = path.join(petsDir, dirName, 'pet.json');
    if (!fs.existsSync(manifestPath)) {
      errors.push(`Pet Pack "${dirName}" missing pet.json`);
      continue;
    }
    const pet = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!pet.id || !pet.displayName || !pet.engine) {
      errors.push(`Pet Pack "${dirName}" pet.json missing id/displayName/engine`);
    }
    for (const [k, texRel] of Object.entries(pet.textures || {})) {
      const fullTex = path.resolve(PLUGIN_DIR, texRel);
      if (!fs.existsSync(fullTex)) errors.push(`Pet Pack "${dirName}" missing texture "${k}": ${texRel}`);
    }
    for (const [k, sp] of Object.entries(pet.sprites || {})) {
      const fullSp = path.resolve(PLUGIN_DIR, sp.src || '');
      if (!fs.existsSync(fullSp)) errors.push(`Pet Pack "${dirName}" missing sprite "${k}": ${sp.src}`);
    }
    for (const [k, vid] of Object.entries(pet.videos || {})) {
      const fullVid = path.resolve(PLUGIN_DIR, vid.src || '');
      if (!fs.existsSync(fullVid)) {
        errors.push(`Pet Pack "${dirName}" missing video clip "${k}": ${vid.src}`);
      } else {
        const vs = fs.statSync(fullVid).size;
        if (vs === 0 || vs > 4 * 1024 * 1024) {
          errors.push(`Pet Pack "${dirName}" video clip "${k}" invalid size (${(vs / 1024).toFixed(1)} KiB)`);
        }
      }
    }
    if (pet.licenseScope && pet.licenseScope !== 'MIT') {
      const noticePath = path.resolve(PLUGIN_DIR, pet.noticeFile || '');
      if (!pet.noticeFile || !fs.existsSync(noticePath)) {
        errors.push(`Non-MIT Pet Pack "${dirName}" must provide a valid noticeFile`);
      }
    }
    checks.push(`Pet Pack "${pet.id}" OK (${pet.engine}, ${pet.licenseScope || 'MIT'})`);
  }
}

// 3. Validate hooks.json & mcp_config.json & built companion app
for (const cfg of ['hooks.json', 'mcp_config.json']) {
  const p = path.join(PLUGIN_DIR, cfg);
  if (fs.existsSync(p)) {
    JSON.parse(fs.readFileSync(p, 'utf8'));
    checks.push(`${cfg} valid JSON`);
  }
}

const appHtml = path.join(PLUGIN_DIR, 'companion', 'app.html');
if (fs.existsSync(appHtml)) {
  const size = fs.statSync(appHtml).size;
  if (size > 10 * 1024 * 1024) {
    errors.push(`companion/app.html (${(size / 1024 / 1024).toFixed(2)} MiB) exceeds 10 MiB MCP App limit`);
  } else {
    checks.push(`companion/app.html OK (${(size / 1024).toFixed(1)} KiB <= 10 MiB)`);
  }
}

console.log('=== Mist Lake Theme & Plugin Quality Check ===');
for (const line of checks) console.log(`  [PASS] ${line}`);
if (errors.length > 0) {
  for (const err of errors) console.error(`  [FAIL] ${err}`);
  process.exit(1);
}
console.log('All checks passed!');

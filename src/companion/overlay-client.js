/**
 * Vivid 60fps Transparent-Runway Watercolor Companion Engine
 * - Patrols gracefully back and forth along the Antigravity composer top rim
 *   using realistic bird hop-pause-look locomotion, elastic landing squash, smooth flip facing,
 *   expressive head-tilts (+/- 15 deg), signature titmouse tail-flicks, crisp blinking,
 *   lively wing flutters while working, and soft celadon/firefly motion trails!
 * - Local proximity fade: only fades to 15% when cursor approaches the bird itself (never dims while typing elsewhere).
 */

import { SpriteHumanoidEngine } from './engines/sprite-humanoid-engine.js';

const ASSETS = window.__MIST_LAKE_OVERLAY_ASSETS__ || {
  textures: { day: '../assets/companion/titmouse-cutout.webp', night: '../assets/companion/owl-cutout.webp' },
  clips: {},
};

const ASSET_BASE_URL = location.hostname === 'pet-assets.local'
  ? 'https://pet-assets.local/'
  : '../';

const CUTOUT_RIGS = {
  day: {
    neckPivot: [0.68, 0.37],
    headCenter: [0.72, 0.27],
    headRadius: [0.16, 0.15],
    chestCenter: [0.65, 0.56],
    chestRadius: [0.19, 0.19],
    wingCenter: [0.48, 0.51],
    wingRadius: [0.20, 0.17],
    tailCenter: [0.22, 0.68],
    tailRadius: [0.18, 0.14],
    branchRoot: [0.60, 0.90], // standing foot baseline pivot (keeps claws anchored cleanly on rim)
    eyeCount: 1,
    eye1: [0.736, 0.276, 0.028, 0.036],
    eye2: [-2.0, -2.0, 0.001, 0.001],
    lidSampleOffset: [-0.006, -0.042],
    lidLineColor: [0.18, 0.23, 0.26],
    catchlightColor: [1.0, 1.0, 1.0],
    rimColor: [0.38, 0.66, 0.76],
    naturalFacing: 1,
  },
  night: {
    neckPivot: [0.41, 0.33],
    headCenter: [0.41, 0.22],
    headRadius: [0.15, 0.14],
    chestCenter: [0.43, 0.54],
    chestRadius: [0.17, 0.21],
    wingCenter: [0.58, 0.58],
    wingRadius: [0.15, 0.22],
    tailCenter: [0.64, 0.80],
    tailRadius: [0.12, 0.12],
    branchRoot: [0.45, 0.90], // standing talon baseline pivot
    eyeCount: 2,
    eye1: [0.365, 0.231, 0.029, 0.037],
    eye2: [0.453, 0.231, 0.029, 0.037],
    lidSampleOffset: [0.0, -0.044],
    lidLineColor: [0.12, 0.09, 0.07],
    catchlightColor: [1.0, 0.94, 0.74],
    rimColor: [0.49, 0.72, 0.80],
    naturalFacing: 1,
  },
};

const VERT_SRC = `
precision highp float;
attribute vec2 aUv;
varying vec2 vUv;
varying float vHeadWeight;

uniform float uBreath;
uniform float uHeadRot;
uniform vec2 uHeadShift;
uniform float uWingFlutter;
uniform float uTailWag;
uniform float uWind;
uniform float uSquash; // >0 stretch upward (hop), <0 squash downward (landing)

uniform vec2 uNeckPivot;
uniform vec2 uHeadCenter;
uniform vec2 uHeadRadius;
uniform vec2 uChestCenter;
uniform vec2 uChestRadius;
uniform vec2 uWingCenter;
uniform vec2 uWingRadius;
uniform vec2 uTailCenter;
uniform vec2 uTailRadius;
uniform vec2 uBranchRoot;

float gauss(vec2 p, vec2 c, vec2 r) {
  vec2 d = (p - c) / r;
  return exp(-dot(d, d) * 1.35);
}

vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
  vec2 d = p - pivot;
  float s = sin(angle);
  float c = cos(angle);
  return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
}

void main() {
  vec2 uv = aUv;
  float wHead = gauss(uv, uHeadCenter, uHeadRadius);
  float wChest = gauss(uv, uChestCenter, uChestRadius);
  float wWing = gauss(uv, uWingCenter, uWingRadius);
  float wTail = gauss(uv, uTailCenter, uTailRadius);

  float borderMask = smoothstep(0.0, 0.045, uv.x) * smoothstep(1.0, 0.955, uv.x)
                   * smoothstep(0.0, 0.045, uv.y) * smoothstep(1.0, 0.955, uv.y);

  vec2 pos = uv;

  // 1. Subtle whole-body balance sway anchored at feet (0 displacement at claws so feet stay planted on rim!)
  float aboveFeet = smoothstep(0.92, 0.25, uv.y);
  float swayAngle = uWind * 0.018 * aboveFeet;
  pos = mix(pos, rotateAround(pos, uBranchRoot, swayAngle), 0.55 * borderMask);

  // 2. Clearly visible organic thoracic breathing
  vec2 chestDir = uv - uChestCenter;
  pos += chestDir * (uBreath * 0.052 * wChest * borderMask);
  pos.y -= uBreath * 0.013 * (wChest + 0.65 * wHead) * borderMask;

  // 3. Expressive head tilt (+/- 15..20 deg) & curious peek shift
  vec2 headRotPos = rotateAround(pos, uNeckPivot, uHeadRot);
  pos = mix(pos, headRotPos, clamp(wHead * 1.25, 0.0, 1.0) * borderMask);
  pos += uHeadShift * (wHead * 0.028 * borderMask);

  // 4. Distinct wing flap/flutter during hops & tool execution
  pos.x += uWingFlutter * 0.018 * wWing * borderMask;
  pos.y -= abs(uWingFlutter) * 0.032 * wWing * borderMask;

  // 5. Crisp signature bird tail-flick
  vec2 tailRotPos = rotateAround(pos, uChestCenter, uTailWag * 0.14);
  pos = mix(pos, tailRotPos, clamp(wTail * 1.05, 0.0, 1.0) * borderMask);

  // 6. Elastic squash & stretch anchored strictly at foot baseline (y = 0.93)
  vec2 fromBase = pos - vec2(uBranchRoot.x, 0.93);
  pos.y = 0.93 + fromBase.y * (1.0 + uSquash * 0.11 * borderMask);
  pos.x = uBranchRoot.x + fromBase.x * (1.0 - uSquash * 0.06 * borderMask);

  vUv = uv;
  vHeadWeight = wHead;
  vec2 ndc = vec2(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
varying vec2 vUv;
varying float vHeadWeight;

uniform sampler2D uTex;
uniform float uTime;
uniform float uBlink;
uniform float uSleepy;
uniform float uEnergy;
uniform float uPhaseGlow;

uniform int uEyeCount;
uniform vec4 uEye1;
uniform vec4 uEye2;
uniform vec2 uLidSampleOffset;
uniform vec3 uLidLineColor;
uniform vec3 uCatchlightColor;
uniform vec3 uRimColor;

vec3 applyEyelid(vec3 color, vec2 uv, vec4 eye, float closeAmt) {
  vec2 d = (uv - eye.xy) / eye.zw;
  float r2 = dot(d, d);
  if (r2 > 1.38) return color;

  float eyeMask = 1.0 - smoothstep(0.72, 1.08, sqrt(r2));
  float lidEdge = mix(-1.12, 0.84, clamp(closeAmt, 0.0, 1.0));
  float arch = (d.x * d.x) * 0.24 * clamp(closeAmt, 0.0, 1.0);
  float lidPos = lidEdge + arch;
  float lowerEdge = mix(1.16, 0.62, clamp(closeAmt * 0.85, 0.0, 1.0));

  float upperCover = smoothstep(lidPos + 0.16, lidPos - 0.14, d.y);
  float lowerCover = smoothstep(lowerEdge - 0.16, lowerEdge + 0.14, d.y);
  float lidCover = clamp(max(upperCover, lowerCover), 0.0, 1.0) * eyeMask;

  if (lidCover > 0.001) {
    vec2 sampleUv = uv + uLidSampleOffset * (0.65 + 0.35 * clamp(closeAmt, 0.0, 1.0));
    vec4 plumage = texture2D(uTex, clamp(sampleUv, 0.02, 0.98));
    vec3 lidRgb = plumage.a > 0.3 ? plumage.rgb * (0.93 - 0.10 * d.y) : color;
    color = mix(color, lidRgb, lidCover);

    float rimDist = abs(d.y - lidPos);
    float seam = (1.0 - smoothstep(0.02, 0.18, rimDist)) * eyeMask * smoothstep(0.10, 0.42, closeAmt);
    color = mix(color, uLidLineColor, seam * 0.78);
  }

  float openAmt = 1.0 - clamp(closeAmt * 1.25, 0.0, 1.0);
  if (openAmt > 0.1) {
    vec2 glintPos = vec2(-0.22, -0.24);
    float gd = length(d - glintPos);
    float glint = (1.0 - smoothstep(0.06, 0.28, gd)) * openAmt * (0.25 + 0.45 * uEnergy);
    color = mix(color, uCatchlightColor, clamp(glint, 0.0, 0.75));
  }
  return color;
}

void main() {
  vec4 texel = texture2D(uTex, vUv);
  float a = texel.a;
  if (a < 0.015) discard;

  vec3 col = texel.rgb;
  float closeAmt = max(uBlink, uSleepy);
  col = applyEyelid(col, vUv, uEye1, closeAmt);
  if (uEyeCount > 1) {
    col = applyEyelid(col, vUv, uEye2, closeAmt);
  }

  float auraBreath = 0.5 + 0.5 * sin(uTime * 2.2);
  float rimAmt = vHeadWeight * (0.015 + 0.07 * uPhaseGlow * auraBreath);
  col = mix(col, col + uRimColor * 0.24, rimAmt);

  gl_FragColor = vec4(col * a, a);
}
`;

class Spring {
  constructor(v = 0, k = 85, d = 11) { this.value = v; this.target = v; this.vel = 0; this.k = k; this.d = d; }
  step(dt) {
    const c = Math.min(dt, 0.05);
    this.vel += ((this.target - this.value) * this.k - this.vel * this.d) * c;
    this.value += this.vel * c;
    return this.value;
  }
  impulse(v) { this.vel += v; }
}

const runner = document.getElementById('runner');
const birdFlip = document.getElementById('birdFlip');
const glCanvas = document.getElementById('glCanvas');
const spriteCanvas = document.getElementById('spriteCanvas');
const fxCanvas = document.getElementById('fxCanvas');
const videoWrap = document.getElementById('videoWrap');
const videoA = document.getElementById('videoA');
const videoB = document.getElementById('videoB');
const pill = document.getElementById('pill');
const pillDot = document.getElementById('pillDot');
const pillText = document.getElementById('pillText');

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

const BIRD_W = 116;

const urlParams = new URLSearchParams(location.search);
const initPetId = urlParams.get('pet') || 'mist-lake-birds';
const initTheme = urlParams.get('theme') === 'dark' ? 'dark' : 'light';
const initFamily = urlParams.get('family') || (initPetId === 'gemini-chan' ? 'gemini-chan' : 'mist-lake');

const st = {
  theme: initTheme,
  themeFamily: initFamily,
  petId: initPetId,
  patrol: true,
  trackWidth: 480,
  cursorX: -1,
  cursorY: -1,
  altDragging: false,
  phase: 'idle',
  statusText: '栖枝静候',
  phaseStartedAt: Date.now(),
  updatedAt: Date.now(),
  activeVideoSlot: 'A',
  currentClipKey: '',
};

const humanoidEngines = new Map();
let activeHumanoid = null;
let loadingPetId = '';
let runnerRevealed = false;

function setRunnerBootHidden(hidden) {
  if (!runner) return;
  runner.classList.toggle('booting', hidden);
  if (!hidden) runnerRevealed = true;
}

async function ensurePetPack(petId) {
  if (!petId || petId === 'mist-lake-birds') {
    activeHumanoid = null;
    applyPetLayout(116, 88, false);
    setRunnerBootHidden(false);
    return;
  }
  if (humanoidEngines.has(petId)) {
    activeHumanoid = humanoidEngines.get(petId);
    applyPetLayout(activeHumanoid.canvasW, activeHumanoid.canvasH, true);
    setRunnerBootHidden(!activeHumanoid.isReadyToDisplay());
    return;
  }
  // Hide wrong-pet canvas immediately while loading requested Pet Pack (zero bird/owl flash!)
  activeHumanoid = null;
  if (glCanvas) glCanvas.style.display = 'none';
  if (spriteCanvas) spriteCanvas.style.display = 'block';
  setRunnerBootHidden(true);

  if (loadingPetId === petId) return;
  loadingPetId = petId;
  try {
    const res = await fetch(`${ASSET_BASE_URL}assets/pets/${encodeURIComponent(petId)}/pet.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const manifest = await res.json();
    if (manifest.engine === 'sprite-humanoid') {
      const eng = new SpriteHumanoidEngine({
        baseUrl: ASSET_BASE_URL,
        petId,
        manifest,
        reducedMotion,
      });
      humanoidEngines.set(petId, eng);
      if (st.petId === petId) {
        activeHumanoid = eng;
        applyPetLayout(eng.canvasW, eng.canvasH, true);
      }
    } else {
      activeHumanoid = null;
      applyPetLayout(116, 88, false);
      setRunnerBootHidden(false);
    }
  } catch {
    activeHumanoid = null;
    applyPetLayout(116, 88, false);
    setRunnerBootHidden(false);
  } finally {
    if (loadingPetId === petId) loadingPetId = '';
  }
}

function applyPetLayout(w, h, isHumanoid) {
  if (runner) {
    runner.style.width = `${w}px`;
    runner.style.height = `${h + 24}px`;
  }
  if (birdFlip) {
    birdFlip.style.width = `${w}px`;
    birdFlip.style.height = `${h}px`;
  }
  if (glCanvas) glCanvas.style.display = isHumanoid ? 'none' : 'block';
  if (spriteCanvas) spriteCanvas.style.display = isHumanoid ? 'block' : 'none';
}

// Never flash the watercolor bird/owl when booting into a non-bird Pet Pack!
if (st.petId && st.petId !== 'mist-lake-birds') {
  setRunnerBootHidden(true);
  applyPetLayout(224, 196, true);
  ensurePetPack(st.petId);
} else {
  applyPetLayout(116, 88, false);
}

// Locomotion & hop patrol state along the composer top rim (normalized 0..1 across usable track)
const loco = {
  x: 0.88,         // starts near upper-right rim, then hops & explores left/right!
  targetX: 0.88,
  facing: -1,      // +1 right, -1 left
  facingVisual: 1, // smoothly animated scaleX for graceful turn
  hopping: false,
  hopStartX: 0.88,
  hopEndX: 0.88,
  hopProgress: 0,
  hopDur: 0.42,
  hopHeight: 16,
  pauseTimer: 1.6, // starts moving quickly so user immediately sees it come alive!
  hopsRemaining: 0,
  tailFlickTimer: 1.8,
  tailFlickBurst: 0,
  curiousTilt: 0,
  curiousTimer: 2.2,
};

// Trail sparkles left behind while hopping/working along the runway
const trail = [];

let gl = glCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
let prog = null;
const uniforms = {};
const glTex = { day: null, night: null };
const loadedImages = { day: null, night: null };
let vertexCount = 0;
let glContextLostTimer = null;

function uploadTexture(key, img) {
  if (!gl || !img || gl.isContextLost()) return;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  glTex[key] = tex;
}

function initWebGlPipeline() {
  if (!gl || gl.isContextLost()) return;
  prog = null;
  glTex.day = null;
  glTex.night = null;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
  };
  const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
  if (vs && fs) {
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const cols = 44, rows = 34, verts = [];
    for (let y = 0; y < rows; y++) {
      const v0 = y / rows, v1 = (y + 1) / rows;
      for (let x = 0; x < cols; x++) {
        const u0 = x / cols, u1 = (x + 1) / cols;
        verts.push(u0, v0, u1, v0, u0, v1, u1, v0, u1, v1, u0, v1);
      }
    }
    vertexCount = verts.length / 2;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aUv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const n of [
      'uTex', 'uTime', 'uBreath', 'uHeadRot', 'uHeadShift', 'uWingFlutter', 'uTailWag', 'uWind', 'uSquash',
      'uNeckPivot', 'uHeadCenter', 'uHeadRadius', 'uChestCenter', 'uChestRadius', 'uWingCenter', 'uWingRadius',
      'uTailCenter', 'uTailRadius', 'uBranchRoot', 'uBlink', 'uSleepy', 'uEnergy', 'uPhaseGlow',
      'uEyeCount', 'uEye1', 'uEye2', 'uLidSampleOffset', 'uLidLineColor', 'uCatchlightColor', 'uRimColor',
    ]) {
      uniforms[n] = gl.getUniformLocation(prog, n);
    }

    for (const key of ['day', 'night']) {
      if (loadedImages[key]) uploadTexture(key, loadedImages[key]);
    }
  }
}

initWebGlPipeline();

glCanvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  prog = null;
  glTex.day = null;
  glTex.night = null;
  clearTimeout(glContextLostTimer);
  glContextLostTimer = setTimeout(() => {
    try { window.chrome?.webview?.postMessage('webgl-lost'); } catch {}
  }, 1800);
}, false);

glCanvas.addEventListener('webglcontextrestored', () => {
  clearTimeout(glContextLostTimer);
  gl = glCanvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  initWebGlPipeline();
}, false);

for (const key of ['day', 'night']) {
  const src = ASSETS.textures[key];
  if (!src) continue;
  const img = new Image();
  img.onload = () => {
    loadedImages[key] = img;
    uploadTexture(key, img);
  };
  img.src = src;
}

const spHeadRot = new Spring(0, 72, 9.5);
const spHeadX = new Spring(0, 58, 10);
const spHeadY = new Spring(0, 58, 10);
const spWing = new Spring(0, 150, 11);
const spTail = new Spring(0, 110, 8.5);
const spSleepy = new Spring(0, 26, 9);
const spEnergy = new Spring(0.25, 36, 10);
const spSquash = new Spring(0, 180, 12);
const spPitch = new Spring(0, 110, 11);

let blinkTimer = 1.6;
let blinkProgress = -1;
let doubleBlink = false;
let elapsed = 0;
let lastTs = performance.now();

function spawnSparkle(px, py, count = 2) {
  const isNight = st.theme === 'dark';
  for (let i = 0; i < count; i++) {
    trail.push({
      x: px + (Math.random() - 0.5) * 26,
      y: py + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 18,
      vy: -8 - Math.random() * 18,
      r: 1.5 + Math.random() * 2.0,
      life: 0,
      maxLife: 0.75 + Math.random() * 0.65,
      rgb: isNight
        ? (Math.random() < 0.65 ? '223, 192, 130' : '126, 184, 204')
        : (Math.random() < 0.65 ? '47, 102, 122' : '142, 168, 120'),
    });
  }
  if (trail.length > 36) trail.splice(0, trail.length - 36);
}

function syncWebmClip() {
  const modeKey = st.theme === 'dark' ? 'night' : 'day';
  const clips = ASSETS.clips || {};
  const key = clips[`${modeKey}-${st.phase}`] ? `${modeKey}-${st.phase}` : (clips[`${modeKey}-idle`] ? `${modeKey}-idle` : '');
  if (key) {
    videoWrap.classList.add('active');
    if (st.currentClipKey !== key) {
      st.currentClipKey = key;
      const inc = st.activeVideoSlot === 'A' ? videoB : videoA;
      const out = st.activeVideoSlot === 'A' ? videoA : videoB;
      inc.src = clips[key];
      inc.currentTime = 0;
      inc.play().catch(() => {});
      inc.classList.add('visible');
      out.classList.remove('visible');
      st.activeVideoSlot = st.activeVideoSlot === 'A' ? 'B' : 'A';
    }
  } else {
    videoWrap.classList.remove('active');
    st.currentClipKey = '';
  }
}

function updatePill() {
  document.documentElement.dataset.theme = st.theme;
  document.documentElement.dataset.family = (st.petId === 'gemini-chan' || st.themeFamily === 'gemini-chan') ? 'gemini-chan' : 'mist-lake';
  const phase = st.phase || 'idle';
  const running = phase === 'thinking' || phase === 'working' || phase === 'waiting';
  const ageMs = Date.now() - (st.updatedAt || st.phaseStartedAt || 0);
  const shouldShowPill = running || phase === 'error' || (phase === 'completed' && ageMs < 7000);
  pill.classList.toggle('visible', shouldShowPill);

  const toneMap = {
    thinking: 'warning', working: 'primary', waiting: 'warning',
    completed: 'success', error: 'error', idle: 'neutral',
  };
  pillDot.dataset.tone = toneMap[phase] || 'neutral';
  pillDot.classList.toggle('pulsing', running);

  let label = st.statusText || '栖枝静候';
  if (running && st.phaseStartedAt) {
    const sec = Math.max(0, (Date.now() - st.phaseStartedAt) / 1000).toFixed(0);
    if (!label.includes('s')) label = `${label} · ${sec}s`;
  }
  pillText.textContent = label;
}

function startHopToward(destNorm, speedFactor = 1.0) {
  const trackPx = Math.max(180, document.body.clientWidth || st.trackWidth || 480);
  const usable = Math.max(1, trackPx - BIRD_W);
  const deltaNorm = destNorm - loco.x;
  const dir = deltaNorm >= 0 ? 1 : -1;
  loco.facing = dir;

  // Natural bird hop distance: ~48..88px per graceful hop
  const maxStepPx = (st.phase === 'working' ? 88 : 66) * speedFactor;
  const stepNorm = Math.min(Math.abs(deltaNorm), maxStepPx / usable) * dir;
  loco.hopStartX = loco.x;
  loco.hopEndX = Math.max(0.03, Math.min(0.97, loco.x + stepNorm));
  loco.hopProgress = 0;
  loco.hopDur = st.phase === 'working' ? 0.31 : (st.phase === 'thinking' ? 0.50 : 0.39);
  loco.hopHeight = st.phase === 'working' ? 20 : (st.phase === 'thinking' ? 11 : 15);
  loco.hopping = true;

  // Expressive take-off impulses
  spSquash.impulse(3.2);
  spWing.impulse(dir * 3.0);
  spTail.impulse(2.4);
  spPitch.impulse(dir * 2.2);

  const curCenterPx = (BIRD_W * 0.5) + loco.x * usable;
  spawnSparkle(curCenterPx, 78, st.phase === 'working' ? 4 : 2);
}

function pickNextPatrolTarget() {
  // Choose an interesting spot along the composer rim (prefers hopping across the width)
  const candidates = [0.10, 0.28, 0.48, 0.68, 0.88];
  const far = candidates.filter((c) => Math.abs(c - loco.x) > 0.22);
  const pick = far[Math.floor(Math.random() * far.length)] ?? 0.85;
  loco.targetX = Math.max(0.06, Math.min(0.94, pick + (Math.random() - 0.5) * 0.08));
}

function applyHostPayload(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.theme === 'dark' || msg.theme === 'light') st.theme = msg.theme;
  if (typeof msg.themeFamily === 'string' && msg.themeFamily) st.themeFamily = msg.themeFamily;
  if (typeof msg.petId === 'string' && msg.petId && msg.petId !== st.petId) {
    st.petId = msg.petId;
    ensurePetPack(st.petId);
  }
  if (typeof msg.patrol === 'boolean') st.patrol = msg.patrol;
  if (typeof msg.trackWidth === 'number' && msg.trackWidth > 120) st.trackWidth = msg.trackWidth;
  if (typeof msg.cursorX === 'number') st.cursorX = msg.cursorX;
  if (typeof msg.cursorY === 'number') st.cursorY = msg.cursorY;
  if (typeof msg.altDragging === 'boolean') st.altDragging = msg.altDragging;

  if (msg.state && typeof msg.state === 'object') {
    const prevPhase = st.phase;
    st.phase = msg.state.phase || 'idle';
    st.statusText = msg.state.statusText || '栖枝静候';
    st.phaseStartedAt = Number(msg.state.phaseStartedAt || Date.now());
    st.updatedAt = Number(msg.state.updatedAt || Date.now());
    if (prevPhase !== st.phase && !reducedMotion) {
      if (activeHumanoid) {
        activeHumanoid.onPhaseChange(prevPhase, st.phase, Math.max(180, document.body.clientWidth || st.trackWidth || 480));
      } else if (st.phase === 'working') {
        spSquash.impulse(3.8);
        spWing.impulse(3.5);
        loco.pauseTimer = 0.2;
        pickNextPatrolTarget();
      } else if (st.phase === 'completed') {
        // Joyful celebratory hop in place!
        loco.hopStartX = loco.x;
        loco.hopEndX = loco.x;
        loco.hopProgress = 0;
        loco.hopDur = 0.44;
        loco.hopHeight = 24;
        loco.hopping = true;
        spWing.impulse(4.2);
        spTail.impulse(3.2);
        const usable = Math.max(1, (document.body.clientWidth || st.trackWidth) - BIRD_W);
        spawnSparkle(BIRD_W * 0.5 + loco.x * usable, 62, 8);
      } else if (st.phase === 'error') {
        spHeadRot.impulse(3.0);
        spWing.impulse(-2.8);
      }
    }
  }
  if (msg.liveTuning && typeof msg.liveTuning === 'object' && activeHumanoid) {
    activeHumanoid.applyLiveConfig(msg.liveTuning);
    applyPetLayout(activeHumanoid.canvasW, activeHumanoid.canvasH, true);
  }
  syncWebmClip();
  updatePill();
}

if (window.chrome?.webview) {
  window.chrome.webview.addEventListener('message', (e) => applyHostPayload(e.data));
}

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bw = Math.max(80, Math.floor(BIRD_W * dpr));
  const bh = Math.max(60, Math.floor(88 * dpr));
  if (glCanvas.width !== bw || glCanvas.height !== bh) {
    glCanvas.width = bw;
    glCanvas.height = bh;
  }
  const fw = Math.max(160, Math.floor((document.body.clientWidth || st.trackWidth) * dpr));
  const fh = Math.max(96, Math.floor((document.body.clientHeight || 114) * dpr));
  if (fxCanvas.width !== fw || fxCanvas.height !== fh) {
    fxCanvas.width = fw;
    fxCanvas.height = fh;
  }
}

function frame(ts) {
  const dt = Math.min((ts - lastTs) / 1000, 0.05);
  lastTs = ts;
  if (!reducedMotion) elapsed += dt;
  const t = elapsed;

  resizeCanvases();
  const trackPx = Math.max(180, document.body.clientWidth || st.trackWidth || 480);

  // While a non-bird Pet Pack is still fetching its manifest/sprites, stay invisible (never draw wrong bird!)
  if (st.petId && st.petId !== 'mist-lake-birds') {
    if (!activeHumanoid) {
      requestAnimationFrame(frame);
      return;
    }
    if (!runnerRevealed && activeHumanoid.isReadyToDisplay()) {
      setRunnerBootHidden(false);
    }
    activeHumanoid.stepAndRender({
      dt,
      elapsed: t,
      st,
      trackPx,
      runner,
      flipEl: birdFlip,
      spriteCanvas,
      fxCanvas,
    });
    requestAnimationFrame(frame);
    return;
  }

  const rigKey = st.theme === 'dark' ? 'night' : 'day';
  const rig = CUTOUT_RIGS[rigKey];
  const usable = Math.max(1, trackPx - BIRD_W);

  // 1. Patrol & Hopping State Machine along the composer rim
  let hopOffsetY = 0;
  let hopWingBoost = 0;
  if (!reducedMotion && st.patrol && usable > 40) {
    if (loco.hopping) {
      loco.hopProgress += dt / loco.hopDur;
      if (loco.hopProgress >= 1) {
        loco.hopping = false;
        loco.x = loco.hopEndX;
        // Elastic squash upon landing + tail bounce
        spSquash.impulse(-2.6);
        spTail.impulse(-2.2);
        const distLeft = Math.abs(loco.targetX - loco.x);
        if (distLeft > 0.04) {
          // Brief rhythmic pause between hops in a multi-hop stroll
          loco.pauseTimer = st.phase === 'working' ? 0.14 : (st.phase === 'thinking' ? 0.42 : 0.24);
        } else {
          // Arrived! Pause to look around, blink, flick tail before next wander
          loco.pauseTimer = st.phase === 'working'
            ? (0.65 + Math.random() * 0.7)
            : (st.phase === 'thinking' ? (1.4 + Math.random() * 1.4) : (2.6 + Math.random() * 3.0));
          loco.curiousTilt = (Math.random() < 0.5 ? -1 : 1) * (0.18 + Math.random() * 0.10);
          loco.curiousTimer = 1.4;
        }
      } else {
        const p = loco.hopProgress;
        // Smooth ease-in-out horizontal progress + crisp parabolic jump arc
        const easeX = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        loco.x = loco.hopStartX + (loco.hopEndX - loco.hopStartX) * easeX;
        hopOffsetY = -Math.sin(p * Math.PI) * loco.hopHeight;
        hopWingBoost = Math.sin(p * Math.PI * 2.0) * 1.15;
      }
    } else {
      loco.pauseTimer -= dt;
      if (loco.pauseTimer <= 0) {
        if (Math.abs(loco.targetX - loco.x) <= 0.04) {
          pickNextPatrolTarget();
        }
        startHopToward(loco.targetX, st.phase === 'working' ? 1.15 : 1.0);
      }
    }
  } else if (!st.patrol) {
    // Gently settle back to upper-right perch when patrol is toggled off
    loco.x += (0.94 - loco.x) * Math.min(1, dt * 4);
    loco.facing = 1;
  }

  // Smoothly turn bird facing (graceful horizontal scale transition, never flips pill text!)
  const desiredFace = loco.facing * rig.naturalFacing;
  loco.facingVisual += (desiredFace - loco.facingVisual) * Math.min(1, dt * 11);
  const safeScaleX = Math.abs(loco.facingVisual) < 0.12 ? (loco.facingVisual >= 0 ? 0.12 : -0.12) : loco.facingVisual;

  // Periodic curious head-tilt & signature titmouse tail-flick while perched
  loco.curiousTimer -= dt;
  if (loco.curiousTimer <= 0) {
    loco.curiousTimer = st.phase === 'thinking' ? (1.2 + Math.random() * 1.2) : (1.8 + Math.random() * 2.4);
    loco.curiousTilt = (Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.14);
  }
  loco.tailFlickTimer -= dt;
  if (loco.tailFlickTimer <= 0) {
    loco.tailFlickTimer = st.phase === 'working' ? (0.7 + Math.random() * 0.6) : (2.0 + Math.random() * 2.6);
    spTail.impulse(3.4);
  }

  // 2. Vivid biological motion targets
  let breathFreq = 0.48, breathAmp = 0.95;
  let tHeadRot = loco.curiousTilt + Math.sin(t * 1.1) * 0.06;
  let tHeadX = Math.sin(t * 0.85) * 0.35;
  let tHeadY = Math.cos(t * 1.05) * 0.22;
  let tWing = hopWingBoost;
  let tTail = Math.sin(t * 1.35) * 0.38;
  let tSleepy = 0.0;
  let tEnergy = 0.32;

  if (st.phase === 'thinking') {
    breathFreq = 0.68; breathAmp = 1.15;
    tHeadRot = Math.sin(t * 1.15) * 0.26 + 0.06; // bold +/- 15 deg thoughtful tilt
    tHeadX = Math.sin(t * 0.9) * 0.48;
    tHeadY = -0.22 + Math.cos(t * 1.2) * 0.24;
    tEnergy = 0.88;
  } else if (st.phase === 'working') {
    breathFreq = 1.05; breathAmp = 1.2;
    tHeadRot = Math.sin(t * 2.2) * 0.14;
    tWing = hopWingBoost + Math.sin(t * 9.5) * 0.62;
    tTail = Math.sin(t * 3.6) * 0.72;
    tEnergy = 1.0;
  } else if (st.phase === 'waiting') {
    tHeadRot = -0.24 + Math.sin(t * 1.8) * 0.06;
    tHeadY = -0.28;
    tEnergy = 0.75;
  } else if (st.phase === 'completed') {
    tHeadRot = Math.sin(t * 1.1) * 0.10;
    tEnergy = 0.62;
  } else if (st.phase === 'error') {
    tHeadRot = -0.20 + Math.sin(t * 6.0) * 0.08;
    tWing = Math.sin(t * 7.0) * 0.45;
    tEnergy = 0.70;
  }

  spHeadRot.target = reducedMotion ? 0 : tHeadRot;
  spHeadX.target = reducedMotion ? 0 : tHeadX;
  spHeadY.target = reducedMotion ? 0 : tHeadY;
  spWing.target = reducedMotion ? 0 : tWing;
  spTail.target = reducedMotion ? 0 : tTail;
  spSleepy.target = tSleepy;
  spEnergy.target = tEnergy;
  spSquash.target = 0;
  spPitch.target = loco.hopping ? (loco.facing * 0.08) : 0;

  const headRot = spHeadRot.step(dt);
  const headX = spHeadX.step(dt);
  const headY = spHeadY.step(dt);
  const wing = spWing.step(dt);
  const tail = spTail.step(dt);
  const sleepy = spSleepy.step(dt);
  const energy = spEnergy.step(dt);
  const squash = spSquash.step(dt);
  const pitch = spPitch.step(dt);

  // Crisp natural blink every 2.0..4.2s
  let blink = 0;
  if (!reducedMotion) {
    if (blinkProgress >= 0) {
      blinkProgress += dt / 0.165;
      if (blinkProgress >= 1) {
        blinkProgress = -1;
        if (doubleBlink) { doubleBlink = false; blinkTimer = 0.12; }
        else { blinkTimer = 2.0 + Math.random() * 2.2; }
      } else {
        const p = blinkProgress;
        blink = p < 0.36 ? Math.sin((p / 0.36) * Math.PI * 0.5) : Math.cos(((p - 0.36) / 0.64) * Math.PI * 0.5);
      }
    } else {
      blinkTimer -= dt;
      if (blinkTimer <= 0) { blinkProgress = 0; doubleBlink = Math.random() < 0.28; }
    }
  }

  const breath = reducedMotion ? 0 : Math.sin(t * Math.PI * 2 * breathFreq) * breathAmp;
  const wind = reducedMotion ? 0 : (Math.sin(t * 0.95) * 0.65 + Math.sin(t * 2.3 + 1.1) * 0.35);

  // Position runner along the composer runway (GPU-composited 60fps translate3d)
  const birdLeftPx = loco.x * usable;
  const birdCenterPx = birdLeftPx + BIRD_W * 0.5;
  runner.style.transform = `translate3d(${birdLeftPx.toFixed(1)}px, ${hopOffsetY.toFixed(1)}px, 0)`;
  birdFlip.style.transform = `scaleX(${safeScaleX.toFixed(3)}) rotate(${(pitch * 45).toFixed(2)}deg)`;

  // Local proximity fade ONLY when cursor is actually close to the bird (not anywhere on the wide track!)
  let nearBird = false;
  if (st.cursorX >= 0 && !st.altDragging) {
    const curPxX = st.cursorX * trackPx;
    const dist = Math.abs(curPxX - birdCenterPx);
    if (dist < 68) nearBird = true;
  }
  runner.classList.toggle('faded', nearBird);

  // Render 60fps transparent WebGL bird
  if (gl && prog && glTex[rigKey]) {
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glTex[rigKey]);
    gl.uniform1i(uniforms.uTex, 0);
    gl.uniform1f(uniforms.uTime, t);
    gl.uniform1f(uniforms.uBreath, breath);
    gl.uniform1f(uniforms.uHeadRot, headRot);
    gl.uniform2f(uniforms.uHeadShift, headX, headY);
    gl.uniform1f(uniforms.uWingFlutter, wing);
    gl.uniform1f(uniforms.uTailWag, tail);
    gl.uniform1f(uniforms.uWind, wind);
    gl.uniform1f(uniforms.uSquash, squash);
    gl.uniform2fv(uniforms.uNeckPivot, rig.neckPivot);
    gl.uniform2fv(uniforms.uHeadCenter, rig.headCenter);
    gl.uniform2fv(uniforms.uHeadRadius, rig.headRadius);
    gl.uniform2fv(uniforms.uChestCenter, rig.chestCenter);
    gl.uniform2fv(uniforms.uChestRadius, rig.chestRadius);
    gl.uniform2fv(uniforms.uWingCenter, rig.wingCenter);
    gl.uniform2fv(uniforms.uWingRadius, rig.wingRadius);
    gl.uniform2fv(uniforms.uTailCenter, rig.tailCenter);
    gl.uniform2fv(uniforms.uTailRadius, rig.tailRadius);
    gl.uniform2fv(uniforms.uBranchRoot, rig.branchRoot);
    gl.uniform1f(uniforms.uBlink, blink);
    gl.uniform1f(uniforms.uSleepy, sleepy);
    gl.uniform1f(uniforms.uEnergy, energy);
    gl.uniform1f(uniforms.uPhaseGlow, (st.phase === 'thinking' || st.phase === 'working') ? 1.0 : 0.25);
    gl.uniform1i(uniforms.uEyeCount, rig.eyeCount);
    gl.uniform4fv(uniforms.uEye1, rig.eye1);
    gl.uniform4fv(uniforms.uEye2, rig.eye2);
    gl.uniform2fv(uniforms.uLidSampleOffset, rig.lidSampleOffset);
    gl.uniform3fv(uniforms.uLidLineColor, rig.lidLineColor);
    gl.uniform3fv(uniforms.uCatchlightColor, rig.catchlightColor);
    gl.uniform3fv(uniforms.uRimColor, rig.rimColor);
    gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
  }

  // Render full-runway atmospheric trail sparkles & thinking orbit motes
  const ctx = fxCanvas.getContext('2d');
  if (ctx) {
    const dpr = fxCanvas.width / Math.max(1, trackPx);
    ctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

    // Trail particles left behind by hopping & working
    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      p.life += dt;
      if (p.life >= p.maxLife) { trail.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = Math.sin((p.life / p.maxLife) * Math.PI) * (st.theme === 'dark' ? 0.85 : 0.55);
      const px = p.x * dpr, py = p.y * dpr, pr = p.r * dpr;
      const g = ctx.createRadialGradient(px, py, 0, px, py, pr * 3.2);
      g.addColorStop(0, `rgba(${p.rgb}, ${alpha.toFixed(3)})`);
      g.addColorStop(1, `rgba(${p.rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, pr * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle orbiting fireflies/celadon motes around the bird's head when thinking or working
    if (!reducedMotion && (st.phase === 'thinking' || st.phase === 'working' || st.theme === 'dark')) {
      const n = (st.phase === 'thinking' || st.phase === 'working') ? 4 : 2;
      const isNight = st.theme === 'dark';
      for (let i = 0; i < n; i++) {
        const ang = t * (st.phase === 'working' ? 2.4 : 1.35) + i * ((Math.PI * 2) / n);
        const mx = (birdCenterPx + Math.cos(ang) * 34) * dpr;
        const my = (36 + hopOffsetY + Math.sin(ang * 1.2) * 16) * dpr;
        const tw = 0.45 + 0.55 * Math.sin(t * 3.2 + i * 1.7);
        const rgb = isNight ? (i % 2 === 0 ? '223, 192, 130' : '126, 184, 204') : '47, 102, 122';
        const rad = 5.5 * dpr;
        const g = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        g.addColorStop(0, `rgba(${rgb}, ${((isNight ? 0.85 : 0.50) * tw).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(mx, my, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  requestAnimationFrame(frame);
}

setInterval(updatePill, 450);
updatePill();
requestAnimationFrame(frame);

/**
 * 60fps WebGL 2.5D Watercolor Living-Painting Engine + Atmospheric Particle Overlay
 *
 * Brings museum-grade hand-painted watercolor illustrations (Day Titmouse / Night Owl)
 * to life at native 60-144Hz using:
 *  - 48x36 subdivided deformable mesh with smooth organic Gaussian bone weights
 *  - Second-order spring-damper physics for head tilt, gaze parallax, nod & wing flutter
 *  - Wind-coupled pine branch sway anchored at branch root so bird claws stay locked
 *  - Pixel-calibrated fragment-level eyelid skinning (sampling real brow plumage, not flat fills)
 *  - Living eye catchlights, gentle rim-light breath, and soft watercolor edge vignetting
 *  - Layered 60fps Canvas2D atmosphere (daytime celadon mist + sunlit motes; nighttime fireflies + stardust)
 */

// Calibrated from visual inspection of 960x720 watercolor plates (UV origin top-left)
export const RIG_PROFILES = {
  day: {
    aspect: 960 / 720,
    edgeColor: [0.968, 0.964, 0.945], // blends into #faf9f5 / #f4f2ec
    neckPivot: [0.515, 0.365],
    headCenter: [0.558, 0.305],
    headRadius: [0.115, 0.105],
    chestCenter: [0.535, 0.485],
    chestRadius: [0.135, 0.145],
    wingCenter: [0.435, 0.475],
    wingRadius: [0.15, 0.12],
    tailCenter: [0.275, 0.655],
    tailRadius: [0.14, 0.15],
    branchRoot: [0.10, 0.47],
    perchPivot: [0.50, 0.66],
    // Single profile eye (right-facing three-quarter view)
    eyeCount: 1,
    eye1: [0.5715, 0.3025, 0.0155, 0.0195], // u, v, ru, rv
    eye2: [-2.0, -2.0, 0.001, 0.001],
    lidSampleOffset: [-0.004, -0.029],
    lidLineColor: [0.22, 0.27, 0.30],
    catchlightColor: [0.98, 0.99, 1.0],
    rimColor: [0.44, 0.67, 0.75],
    particleMode: 'day',
  },
  night: {
    aspect: 960 / 720,
    edgeColor: [0.118, 0.145, 0.169], // blends into #1e242a / #20262c
    neckPivot: [0.476, 0.375],
    headCenter: [0.475, 0.278],
    headRadius: [0.125, 0.125],
    chestCenter: [0.492, 0.525],
    chestRadius: [0.145, 0.175],
    wingCenter: [0.605, 0.555],
    wingRadius: [0.125, 0.175],
    tailCenter: [0.618, 0.805],
    tailRadius: [0.095, 0.11],
    branchRoot: [0.16, 0.69],
    perchPivot: [0.49, 0.74],
    // Symmetrical luminous amber eyes
    eyeCount: 2,
    eye1: [0.4355, 0.2925, 0.0215, 0.0255],
    eye2: [0.5110, 0.2920, 0.0215, 0.0255],
    lidSampleOffset: [0.0, -0.036],
    lidLineColor: [0.14, 0.11, 0.09],
    catchlightColor: [1.0, 0.93, 0.74],
    rimColor: [0.49, 0.72, 0.80],
    particleMode: 'night',
  },
};

const VERT_SHADER = `
precision highp float;
attribute vec2 aUv;
varying vec2 vUv;
varying float vHeadWeight;

uniform float uTime;
uniform float uBreath;
uniform float uHeadRot;
uniform vec2 uHeadShift;
uniform float uWingFlutter;
uniform float uTailWag;
uniform float uWind;
uniform float uPulse;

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
  return exp(-dot(d, d) * 1.45);
}

vec2 rotateAround(vec2 p, vec2 pivot, float angle) {
  vec2 d = p - pivot;
  float s = sin(angle);
  float c = cos(angle);
  return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
}

void main() {
  vec2 uv = aUv;

  // Keep texture UV untouched; displace screen-space vertex positions smoothly
  float wHead = gauss(uv, uHeadCenter, uHeadRadius);
  float wChest = gauss(uv, uChestCenter, uChestRadius);
  float wWing = gauss(uv, uWingCenter, uWingRadius);
  float wTail = gauss(uv, uTailCenter, uTailRadius);

  // Subtle ambient branch/air sway strongest near lower-mid & branch tips, zero at border
  float borderMask = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x)
                   * smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.86, uv.y);

  vec2 pos = uv;

  // 1. Gentle pine wind sway (coupled across perch + lower foliage)
  float branchDist = length(uv - uBranchRoot);
  float lowerMask = smoothstep(0.28, 0.82, uv.y);
  float swayAngle = uWind * 0.011 * clamp(branchDist * 1.15, 0.0, 1.0) * lowerMask;
  pos = mix(pos, rotateAround(pos, uBranchRoot, swayAngle), 0.72 * borderMask);

  // 2. Organic thoracic breathing (chest expands softly + subtle shoulder lift)
  vec2 chestDir = uv - uChestCenter;
  pos += chestDir * (uBreath * 0.022 * wChest * borderMask);
  pos.y -= uBreath * 0.0045 * (wChest + 0.55 * wHead) * borderMask;

  // 3. Expressive head tilt + subtle 2.5D gaze parallax shift
  vec2 headRotPos = rotateAround(pos, uNeckPivot, uHeadRot);
  pos = mix(pos, headRotPos, clamp(wHead * 1.15, 0.0, 1.0) * borderMask);
  pos += uHeadShift * (wHead * 0.016 * borderMask);

  // 4. Wing subtle lift & feather micro-flutter during tool execution
  pos.x += uWingFlutter * 0.006 * wWing * borderMask;
  pos.y -= abs(uWingFlutter) * 0.009 * wWing * borderMask;

  // 5. Tail gentle elastic counter-balance
  vec2 tailRotPos = rotateAround(pos, uChestCenter, uTailWag * 0.045);
  pos = mix(pos, tailRotPos, wTail * 0.9 * borderMask);

  // 6. Subtle energetic ripple on state trigger
  pos.y -= uPulse * 0.006 * (wHead + wChest) * borderMask;

  vUv = uv;
  vHeadWeight = wHead;

  // Convert UV [0..1] (top-left origin) to NDC [-1..1] (bottom-left origin)
  vec2 ndc = vec2(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const FRAG_SHADER = `
precision highp float;
varying vec2 vUv;
varying float vHeadWeight;

uniform sampler2D uTex;
uniform float uTime;
uniform float uBlink;       // 0 = open, 1 = fully closed
uniform float uSleepy;      // 0 = alert, 0.65 = drowsy half-lid, 1.0 = sleeping
uniform vec2 uGaze;         // [-1..1] subtle eye highlight shift
uniform float uEnergy;      // 0..1 glow intensity (higher when thinking/working)
uniform float uPhaseGlow;   // 0..1 gentle rim aura pulse

uniform int uEyeCount;
uniform vec4 uEye1;         // u, v, ru, rv
uniform vec4 uEye2;
uniform vec2 uLidSampleOffset;
uniform vec3 uLidLineColor;
uniform vec3 uCatchlightColor;
uniform vec3 uRimColor;
uniform vec3 uEdgeColor;

vec3 applyEyeEyelid(vec3 color, vec2 uv, vec4 eye, float closeAmt) {
  vec2 d = (uv - eye.xy) / eye.zw;
  float r2 = dot(d, d);
  if (r2 > 1.38) return color;

  float eyeMask = 1.0 - smoothstep(0.74, 1.08, sqrt(r2));

  // Upper eyelid descends from d.y = -1.0 (top) to +1.05 (bottom)
  float lidEdge = mix(-1.12, 0.82, clamp(closeAmt, 0.0, 1.0));
  // Subtle natural downward-curved lid contour
  float arch = (d.x * d.x) * 0.24 * clamp(closeAmt, 0.0, 1.0);
  float lidPos = lidEdge + arch;

  // Lower lid rises slightly during full blink / peaceful sleep
  float lowerEdge = mix(1.16, 0.66, clamp(closeAmt * 0.85, 0.0, 1.0));

  float upperCover = smoothstep(lidPos + 0.16, lidPos - 0.14, d.y);
  float lowerCover = smoothstep(lowerEdge - 0.16, lowerEdge + 0.14, d.y);
  float lidCover = clamp(max(upperCover, lowerCover), 0.0, 1.0) * eyeMask;

  if (lidCover > 0.001) {
    // Sample real surrounding brow plumage shifted smoothly downward for genuine watercolor skinning
    vec2 sampleUv = uv + uLidSampleOffset * (0.65 + 0.35 * clamp(closeAmt, 0.0, 1.0));
    vec3 plumage = texture2D(uTex, clamp(sampleUv, 0.01, 0.99)).rgb;
    // Soft spherical shading across closed eyelid
    float shade = 0.92 - 0.10 * d.y;
    vec3 lidColor = plumage * shade;
    color = mix(color, lidColor, lidCover);

    // Delicate crescent lash seam along the moving eyelid rim
    float rimDist = abs(d.y - lidPos);
    float seam = (1.0 - smoothstep(0.02, 0.17, rimDist)) * eyeMask * smoothstep(0.12, 0.45, closeAmt);
    color = mix(color, uLidLineColor, seam * 0.68);
  }

  // Living catchlight sparkle when eye is open (follows cursor subtly & brightens when thinking)
  float openAmt = 1.0 - clamp(closeAmt * 1.25, 0.0, 1.0);
  if (openAmt > 0.1) {
    vec2 glintPos = vec2(-0.24, -0.26) + uGaze * vec2(0.16, 0.12);
    float gd = length(d - glintPos);
    float glint = (1.0 - smoothstep(0.06, 0.28, gd)) * openAmt * (0.22 + 0.42 * uEnergy);
    color = mix(color, uCatchlightColor, clamp(glint, 0.0, 0.72));
  }

  return color;
}

void main() {
  vec3 col = texture2D(uTex, vUv).rgb;

  float effectiveClose = max(uBlink, uSleepy);
  col = applyEyeEyelid(col, vUv, uEye1, effectiveClose);
  if (uEyeCount > 1) {
    col = applyEyeEyelid(col, vUv, uEye2, effectiveClose);
  }

  // Subtle living rim/halo radiance around head & chest during active thinking/working
  float auraBreath = 0.5 + 0.5 * sin(uTime * 1.9);
  float rimAmt = vHeadWeight * (0.025 + 0.065 * uPhaseGlow * auraBreath);
  col = mix(col, col + uRimColor * 0.24, rimAmt);

  // Seamless watercolor paper edge vignette into card background
  float vx = smoothstep(0.0, 0.075, vUv.x) * smoothstep(1.0, 0.925, vUv.x);
  float vy = smoothstep(0.0, 0.085, vUv.y) * smoothstep(1.0, 0.915, vUv.y);
  float edgeMask = pow(vx * vy, 0.65);
  col = mix(uEdgeColor, col, edgeMask);

  gl_FragColor = vec4(col, 1.0);
}
`;

class Spring {
  constructor(value = 0, stiffness = 90, damping = 14) {
    this.value = value;
    this.target = value;
    this.vel = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }
  step(dt) {
    const clamped = Math.min(dt, 0.05);
    const force = (this.target - this.value) * this.stiffness;
    const damp = -this.vel * this.damping;
    this.vel += (force + damp) * clamped;
    this.value += this.vel * clamped;
    return this.value;
  }
  impulse(v) {
    this.vel += v;
  }
}

export class WatercolorBirdEngine {
  constructor({ glCanvas, fxCanvas, textures }) {
    this.glCanvas = glCanvas;
    this.fxCanvas = fxCanvas;
    this.texturesData = textures; // { day: dataUri, night: dataUri }

    this.mode = 'light'; // 'light' | 'dark'
    this.phase = 'idle'; // 'idle' | 'thinking' | 'working' | 'waiting' | 'completed' | 'error'
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    this.running = false;
    this.rafId = 0;
    this.lastTs = 0;
    this.elapsed = 0;

    // Interactive pointer state [-1..1]
    this.pointer = { x: 0, y: 0, active: false };

    // Second-order spring kinematics
    this.spHeadRot = new Spring(0, 68, 11);
    this.spHeadX = new Spring(0, 58, 12);
    this.spHeadY = new Spring(0, 58, 12);
    this.spWing = new Spring(0, 140, 12);
    this.spTail = new Spring(0, 82, 10);
    this.spSleepy = new Spring(0, 26, 9);
    this.spEnergy = new Spring(0.15, 34, 10);
    this.spPulse = new Spring(0, 150, 14);

    // Blink scheduler
    this.blinkTimer = 2.6;
    this.blinkProgress = -1; // -1 = idle, 0..1 = blinking
    this.doubleBlinkQueued = false;

    // Atmospheric particles (mist motes / fireflies)
    this.particles = [];
    this.ripples = [];
    this.initParticles();

    // WebGL state
    this.gl = null;
    this.program = null;
    this.uniforms = {};
    this.glTextures = { day: null, night: null };
    this.vertexCount = 0;
    this.fallbackImages = { day: null, night: null };
    this.useFallback2D = false;

    this.initWebGL();
    this.loadImages();
    this.bindPointer();
  }

  initParticles() {
    this.particles = [];
    for (let i = 0; i < 18; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.1 + Math.random() * 2.1,
        vx: (Math.random() - 0.5) * 0.018,
        vy: -0.004 - Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 1.1,
        orbit: i < 7,
      });
    }
  }

  bindPointer() {
    const parent = this.fxCanvas.parentElement || this.fxCanvas;
    parent.addEventListener('pointermove', (e) => {
      const rect = parent.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      this.pointer.active = true;
    });
    parent.addEventListener('pointerleave', () => {
      this.pointer.active = false;
    });
    parent.addEventListener('pointerdown', () => {
      // Gentle responsive nod + ripple on gentle click/petting
      this.triggerFeedback('nod');
    });
  }

  triggerFeedback(kind = 'nod') {
    if (this.reducedMotion) return;
    if (kind === 'nod') {
      this.spPulse.impulse(1.8);
      this.spHeadY.impulse(1.6);
      this.spWing.impulse(1.1);
      this.ripples.push({ t: 0, x: 0.5, y: 0.42 });
    } else if (kind === 'complete') {
      this.spPulse.impulse(2.2);
      this.spWing.impulse(1.8);
      this.spTail.impulse(1.4);
      this.ripples.push({ t: 0, x: 0.5, y: 0.42 });
    } else if (kind === 'error') {
      this.spHeadRot.impulse(1.4);
      this.spPulse.impulse(-1.4);
    }
  }

  setMode(mode) {
    this.mode = mode === 'dark' ? 'dark' : 'light';
  }

  setPhase(nextPhase) {
    const prev = this.phase;
    this.phase = nextPhase || 'idle';
    if (prev !== this.phase) {
      if (this.phase === 'working' && prev === 'thinking') {
        this.triggerFeedback('nod');
      } else if (this.phase === 'completed') {
        this.triggerFeedback('complete');
      } else if (this.phase === 'error') {
        this.triggerFeedback('error');
      }
    }
  }

  initWebGL() {
    const gl = this.glCanvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
    if (!gl) {
      this.useFallback2D = true;
      return;
    }
    this.gl = gl;

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn('Shader compile error:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SHADER);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vs || !fs) {
      this.useFallback2D = true;
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('Program link error:', gl.getProgramInfoLog(prog));
      this.useFallback2D = true;
      return;
    }
    gl.useProgram(prog);
    this.program = prog;

    // Build 48x36 subdivided mesh (3,456 triangles -> ultra smooth organic deformation)
    const cols = 48;
    const rows = 36;
    const verts = [];
    for (let y = 0; y < rows; y++) {
      const v0 = y / rows;
      const v1 = (y + 1) / rows;
      for (let x = 0; x < cols; x++) {
        const u0 = x / cols;
        const u1 = (x + 1) / cols;
        verts.push(u0, v0, u1, v0, u0, v1, u1, v0, u1, v1, u0, v1);
      }
    }
    this.vertexCount = verts.length / 2;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);

    const loc = gl.getAttribLocation(prog, 'aUv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const names = [
      'uTex', 'uTime', 'uBreath', 'uHeadRot', 'uHeadShift', 'uWingFlutter',
      'uTailWag', 'uWind', 'uPulse', 'uNeckPivot', 'uHeadCenter', 'uHeadRadius',
      'uChestCenter', 'uChestRadius', 'uWingCenter', 'uWingRadius', 'uTailCenter',
      'uTailRadius', 'uBranchRoot', 'uBlink', 'uSleepy', 'uGaze', 'uEnergy',
      'uPhaseGlow', 'uEyeCount', 'uEye1', 'uEye2', 'uLidSampleOffset',
      'uLidLineColor', 'uCatchlightColor', 'uRimColor', 'uEdgeColor',
    ];
    for (const n of names) {
      this.uniforms[n] = gl.getUniformLocation(prog, n);
    }
  }

  loadImages() {
    for (const key of ['day', 'night']) {
      const src = this.texturesData[key];
      if (!src) continue;
      const img = new Image();
      img.onload = () => {
        this.fallbackImages[key] = img;
        if (this.gl && !this.useFallback2D) {
          const gl = this.gl;
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          this.glTextures[key] = tex;
        }
      };
      img.src = src;
    }
  }

  resize() {
    const parent = this.glCanvas.parentElement;
    if (!parent) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(160, Math.floor(parent.clientWidth));
    const h = Math.max(120, Math.floor(parent.clientHeight));
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (this.glCanvas.width !== pw || this.glCanvas.height !== ph) {
      this.glCanvas.width = pw;
      this.glCanvas.height = ph;
      this.fxCanvas.width = pw;
      this.fxCanvas.height = ph;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const loop = (ts) => {
      if (!this.running) return;
      const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
      this.lastTs = ts;
      this.tick(dt);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  tick(dt) {
    this.resize();
    if (!this.reducedMotion) {
      this.elapsed += dt;
    }
    const t = this.elapsed;
    const rigKey = this.mode === 'dark' ? 'night' : 'day';
    const rig = RIG_PROFILES[rigKey];

    // 1. State-driven kinematic targets
    let breathFreq = 0.36;
    let breathAmp = 0.62;
    let targetHeadRot = Math.sin(t * 0.42) * 0.022;
    let targetHeadX = Math.sin(t * 0.31) * 0.14;
    let targetHeadY = Math.cos(t * 0.52) * 0.08;
    let targetWing = 0;
    let targetTail = Math.sin(t * 0.48) * 0.14;
    let targetSleepy = 0.0;
    let targetEnergy = 0.18;

    if (this.phase === 'idle') {
      // Gentle calm perch; gradually relaxes eyelid slightly if pointer isn't hovering
      targetSleepy = this.pointer.active ? 0.0 : (0.14 + 0.08 * Math.sin(t * 0.3));
      targetEnergy = 0.16;
    } else if (this.phase === 'thinking') {
      // Thoughtful bird head-tilt, rhythmic deep breathing, attentive gaze
      breathFreq = 0.56;
      breathAmp = 0.85;
      targetHeadRot = Math.sin(t * 0.72) * 0.115 + 0.045;
      targetHeadX = Math.sin(t * 0.58) * 0.32;
      targetHeadY = -0.14 + Math.cos(t * 0.9) * 0.12;
      targetTail = Math.sin(t * 0.95) * 0.24;
      targetEnergy = 0.78;
    } else if (this.phase === 'working') {
      // Crisp active cadence: subtle rhythmic wing micro-flutter & lively head poise
      breathFreq = 0.92;
      breathAmp = 0.95;
      targetHeadRot = Math.sin(t * 1.45) * 0.055;
      targetHeadX = Math.cos(t * 1.1) * 0.24;
      targetHeadY = -0.18 + Math.sin(t * 2.2) * 0.14;
      targetWing = Math.sin(t * 6.4) * 0.52 * (0.45 + 0.55 * Math.max(0, Math.sin(t * 1.5)));
      targetTail = Math.sin(t * 2.4) * 0.42;
      targetEnergy = 1.0;
    } else if (this.phase === 'waiting') {
      // Attentive curious tilt waiting for user decision
      breathFreq = 0.48;
      targetHeadRot = -0.12 + Math.sin(t * 1.1) * 0.03;
      targetHeadY = -0.20;
      targetEnergy = 0.65;
    } else if (this.phase === 'completed') {
      // Peaceful satisfied serenity
      breathFreq = 0.34;
      breathAmp = 0.72;
      targetHeadRot = Math.sin(t * 0.5) * 0.03;
      targetSleepy = this.pointer.active ? 0.0 : 0.28;
      targetEnergy = 0.48;
    } else if (this.phase === 'error') {
      // Alert ruffled posture
      breathFreq = 0.80;
      targetHeadRot = -0.09;
      targetWing = Math.sin(t * 4.2) * 0.18;
      targetEnergy = 0.55;
    }

    // Blend subtle cursor gaze following
    if (this.pointer.active && !this.reducedMotion) {
      targetHeadRot += this.pointer.x * 0.095;
      targetHeadX += this.pointer.x * 0.55;
      targetHeadY += this.pointer.y * 0.42;
    }

    this.spHeadRot.target = this.reducedMotion ? 0 : targetHeadRot;
    this.spHeadX.target = this.reducedMotion ? 0 : targetHeadX;
    this.spHeadY.target = this.reducedMotion ? 0 : targetHeadY;
    this.spWing.target = this.reducedMotion ? 0 : targetWing;
    this.spTail.target = this.reducedMotion ? 0 : targetTail;
    this.spSleepy.target = targetSleepy;
    this.spEnergy.target = targetEnergy;
    this.spPulse.target = 0;

    const headRot = this.spHeadRot.step(dt);
    const headX = this.spHeadX.step(dt);
    const headY = this.spHeadY.step(dt);
    const wing = this.spWing.step(dt);
    const tail = this.spTail.step(dt);
    const sleepy = this.spSleepy.step(dt);
    const energy = this.spEnergy.step(dt);
    const pulse = this.spPulse.step(dt);

    // 2. Natural non-periodic blink curve (asymmetric fast close, softer open)
    let blink = 0;
    if (!this.reducedMotion) {
      if (this.blinkProgress >= 0) {
        this.blinkProgress += dt / 0.175; // crisp 175ms organic blink
        if (this.blinkProgress >= 1) {
          this.blinkProgress = -1;
          if (this.doubleBlinkQueued) {
            this.doubleBlinkQueued = false;
            this.blinkTimer = 0.14;
          } else {
            this.blinkTimer = 2.6 + Math.random() * 3.4;
          }
        } else {
          // Asymmetric ease: closes in first 38%, opens gracefully in remaining 62%
          const p = this.blinkProgress;
          blink = p < 0.38 ? Math.sin((p / 0.38) * Math.PI * 0.5) : Math.cos(((p - 0.38) / 0.62) * Math.PI * 0.5);
        }
      } else {
        this.blinkTimer -= dt;
        if (this.blinkTimer <= 0) {
          this.blinkProgress = 0;
          this.doubleBlinkQueued = Math.random() < 0.22;
        }
      }
    }

    const breath = this.reducedMotion ? 0 : Math.sin(t * Math.PI * 2 * breathFreq) * breathAmp;
    const wind = this.reducedMotion ? 0 : (Math.sin(t * 0.72) * 0.68 + Math.sin(t * 1.95 + 1.2) * 0.32);

    this.renderWebGL(rigKey, rig, {
      t, breath, headRot, headX, headY, wing, tail, wind, pulse, blink, sleepy, energy,
    });
    this.renderAtmosphere(rigKey, rig, dt, t, energy);
  }

  renderWebGL(rigKey, rig, k) {
    if (this.useFallback2D || !this.gl || !this.glTextures[rigKey]) {
      const ctx = this.glCanvas.getContext('2d');
      const img = this.fallbackImages[rigKey];
      if (ctx && img) {
        ctx.clearRect(0, 0, this.glCanvas.width, this.glCanvas.height);
        ctx.drawImage(img, 0, 0, this.glCanvas.width, this.glCanvas.height);
      }
      return;
    }

    const gl = this.gl;
    const u = this.uniforms;
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    gl.clearColor(rig.edgeColor[0], rig.edgeColor[1], rig.edgeColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.glTextures[rigKey]);
    gl.uniform1i(u.uTex, 0);

    gl.uniform1f(u.uTime, k.t);
    gl.uniform1f(u.uBreath, k.breath);
    gl.uniform1f(u.uHeadRot, k.headRot);
    gl.uniform2f(u.uHeadShift, k.headX, k.headY);
    gl.uniform1f(u.uWingFlutter, k.wing);
    gl.uniform1f(u.uTailWag, k.tail);
    gl.uniform1f(u.uWind, k.wind);
    gl.uniform1f(u.uPulse, k.pulse);

    gl.uniform2fv(u.uNeckPivot, rig.neckPivot);
    gl.uniform2fv(u.uHeadCenter, rig.headCenter);
    gl.uniform2fv(u.uHeadRadius, rig.headRadius);
    gl.uniform2fv(u.uChestCenter, rig.chestCenter);
    gl.uniform2fv(u.uChestRadius, rig.chestRadius);
    gl.uniform2fv(u.uWingCenter, rig.wingCenter);
    gl.uniform2fv(u.uWingRadius, rig.wingRadius);
    gl.uniform2fv(u.uTailCenter, rig.tailCenter);
    gl.uniform2fv(u.uTailRadius, rig.tailRadius);
    gl.uniform2fv(u.uBranchRoot, rig.branchRoot);

    gl.uniform1f(u.uBlink, k.blink);
    gl.uniform1f(u.uSleepy, k.sleepy);
    gl.uniform2f(u.uGaze, this.pointer.active ? this.pointer.x : k.headX * 0.4, this.pointer.active ? this.pointer.y : k.headY * 0.4);
    gl.uniform1f(u.uEnergy, k.energy);
    gl.uniform1f(u.uPhaseGlow, this.phase === 'thinking' || this.phase === 'working' ? 1.0 : 0.25);

    gl.uniform1i(u.uEyeCount, rig.eyeCount);
    gl.uniform4fv(u.uEye1, rig.eye1);
    gl.uniform4fv(u.uEye2, rig.eye2);
    gl.uniform2fv(u.uLidSampleOffset, rig.lidSampleOffset);
    gl.uniform3fv(u.uLidLineColor, rig.lidLineColor);
    gl.uniform3fv(u.uCatchlightColor, rig.catchlightColor);
    gl.uniform3fv(u.uRimColor, rig.rimColor);
    gl.uniform3fv(u.uEdgeColor, rig.edgeColor);

    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  renderAtmosphere(rigKey, rig, dt, t, energy) {
    const ctx = this.fxCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.reducedMotion) return;

    const isNight = rigKey === 'night';
    const speedScale = this.phase === 'working' ? 2.1 : (this.phase === 'thinking' ? 1.35 : 0.72);

    // 1. Expanding watercolor ripples on completion/interaction
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.t += dt * 0.85;
      if (rp.t >= 1) {
        this.ripples.splice(i, 1);
        continue;
      }
      const alpha = (1 - rp.t) * (isNight ? 0.32 : 0.26);
      const rad = (0.08 + rp.t * 0.36) * Math.min(w, h);
      ctx.save();
      ctx.beginPath();
      ctx.arc(rp.x * w, rp.y * h, rad, 0, Math.PI * 2);
      ctx.strokeStyle = isNight
        ? `rgba(126, 184, 204, ${alpha.toFixed(3)})`
        : `rgba(47, 102, 122, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.2, w * 0.0025);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Soft drifting mist ribbon (daytime celadon mist / nighttime moon haze)
    ctx.save();
    const mistX = w * (0.5 + 0.14 * Math.sin(t * 0.24));
    const mistY = h * (isNight ? 0.28 : 0.78);
    const grad = ctx.createRadialGradient(mistX, mistY, 0, mistX, mistY, w * 0.44);
    if (isNight) {
      grad.addColorStop(0, `rgba(126, 184, 204, ${(0.045 + energy * 0.04).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(23, 27, 31, 0)');
    } else {
      grad.addColorStop(0, `rgba(111, 163, 181, ${(0.055 + energy * 0.035).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(244, 242, 236, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 3. Fireflies (night) or Sunlit Mist Motes (day)
    const count = isNight ? 14 : 12;
    for (let i = 0; i < count; i++) {
      const p = this.particles[i];
      if (this.phase === 'thinking' && p.orbit) {
        // Gracefully orbit near the head/upper aura while thinking
        const ang = t * (0.65 + (i % 3) * 0.18) + p.phase;
        const ox = rig.headCenter[0] + Math.cos(ang) * (0.20 + (i % 4) * 0.035);
        const oy = rig.headCenter[1] + Math.sin(ang * 1.1) * (0.14 + (i % 3) * 0.025);
        p.x += (ox - p.x) * Math.min(1, dt * 1.8);
        p.y += (oy - p.y) * Math.min(1, dt * 1.8);
      } else {
        p.x += (p.vx * speedScale + Math.sin(t * p.speed + p.phase) * 0.006) * dt;
        p.y += (p.vy * speedScale) * dt;
        if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;
      }

      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1.8 * p.speed) + p.phase));
      const px = p.x * w;
      const py = p.y * h;
      const pr = p.r * (w / 420);

      if (isNight) {
        const isErr = this.phase === 'error';
        const rgb = isErr ? '222, 136, 144' : (i % 3 === 0 ? '126, 184, 204' : '223, 192, 130');
        const glow = ctx.createRadialGradient(px, py, 0, px, py, pr * 4.4);
        glow.addColorStop(0, `rgba(${rgb}, ${(0.88 * twinkle).toFixed(3)})`);
        glow.addColorStop(0.35, `rgba(${rgb}, ${(0.28 * twinkle).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, pr * 4.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const isErr = this.phase === 'error';
        const rgb = isErr ? '159, 65, 73' : (i % 2 === 0 ? '47, 102, 122' : '168, 138, 86');
        const glow = ctx.createRadialGradient(px, py, 0, px, py, pr * 3.6);
        glow.addColorStop(0, `rgba(${rgb}, ${(0.42 * twinkle).toFixed(3)})`);
        glow.addColorStop(0.45, `rgba(${rgb}, ${(0.14 * twinkle).toFixed(3)})`);
        glow.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(px, py, pr * 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

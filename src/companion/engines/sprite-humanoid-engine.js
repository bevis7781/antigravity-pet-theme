/**
 * 60fps Multi-Pose Chibi Humanoid Composer Pet Engine
 * Supports pluggable sprite-sheet Pet Packs (e.g., Gemini-chan Child) with:
 * - Autonomous Idle Brain: Sit & Daydream (45%) / Stroll Walk (35%) / Spontaneous Run (20%)
 * - Live Agent Hook Mapping: Thinking (hand-on-chin + orbiting 4-pt stars), Working (energetic run patrol),
 *   Completed (joyful celebrate hop + 4-pt star confetti), Error (cute flustered reaction)
 * - Route-2 optional WebM clip override per action slot
 */

class Spring {
  constructor(v = 0, k = 120, d = 14) { this.value = v; this.target = v; this.vel = 0; this.k = k; this.d = d; }
  step(dt) {
    const c = Math.min(dt, 0.05);
    this.vel += ((this.target - this.value) * this.k - this.vel * this.d) * c;
    this.value += this.vel * c;
    return this.value;
  }
  impulse(v) { this.vel += v; }
}

function drawFourPointStar(ctx, cx, cy, outerR, innerR, rot, fillStyle, glowStyle, glowR) {
  ctx.save();
  ctx.translate(cx, cy);
  if (glowStyle && glowR > 0) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, glowR);
    g.addColorStop(0, glowStyle);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();
}

export class SpriteHumanoidEngine {
  constructor({ baseUrl, petId, manifest, reducedMotion }) {
    this.baseUrl = baseUrl;
    this.petId = petId;
    this.manifest = manifest;
    this.reducedMotion = Boolean(reducedMotion);
    this.canvasW = manifest.canvasWidth || 224;
    this.canvasH = manifest.canvasHeight || 196;
    this.scale = this.canvasH / 102;
    this.naturalFacing = manifest.naturalFacing || 1;
    this.sprites = {};
    this.ready = false;

    this.x = 0.78;
    this.targetX = 0.78;
    this.facing = 1;
    this.facingVisual = 1;

    // Humanoid action state: 'sit' | 'walk' | 'run' | 'think' | 'celebrate' | 'error'
    this.action = 'sit';
    this.actionTimer = 3.2;
    this.animFrameTime = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.celebrateTimer = 0;
    this.errorTimer = 0;
    this.stepDustTimer = 0;
    this.dreamStarTimer = 1.6;
    this.lastPhase = 'idle';

    this.spSquash = new Spring(0, 170, 13);
    this.spTilt = new Spring(0, 100, 12);
    this.particles = [];

    this._loadSprites();
  }

  _resolveUrl(rel) {
    if (!rel) return '';
    if (/^(https?:|data:)/i.test(rel)) return rel;
    return `${this.baseUrl}${rel.replace(/^\/+/, '')}`;
  }

  _loadSprites() {
    const entries = Object.entries(this.manifest.sprites || {});
    let loaded = 0;
    if (entries.length === 0) {
      this.ready = true;
      return;
    }
    for (const [key, spec] of entries) {
      const img = new Image();
      img.onload = () => {
        this.sprites[key] = { ...spec, img };
        loaded++;
        if (loaded >= entries.length) this.ready = true;
      };
      img.onerror = () => {
        loaded++;
        if (loaded >= entries.length) this.ready = true;
      };
      img.src = this._resolveUrl(spec.src);
    }
  }

  onPhaseChange(prevPhase, nextPhase, trackPx) {
    this.lastPhase = nextPhase;
    const usable = Math.max(1, trackPx - this.canvasW);
    const centerPx = this.canvasW * 0.5 + this.x * usable;

    if (nextPhase === 'working') {
      this.celebrateTimer = 0;
      this.errorTimer = 0;
      this.action = 'run';
      this._pickTarget(0.28);
      this.spSquash.impulse(2.4);
      this._spawnStars(centerPx, this.canvasH * 0.72, 4, false);
    } else if (nextPhase === 'thinking') {
      this.celebrateTimer = 0;
      this.errorTimer = 0;
      this.action = 'think';
      this.actionTimer = 3.5 + Math.random() * 2.5;
    } else if (nextPhase === 'completed') {
      this.action = 'celebrate';
      this.celebrateTimer = 2.4;
      this.hopVel = -220;
      this.spSquash.impulse(3.2);
      this._spawnStars(centerPx, this.canvasH * 0.45, 11, true);
    } else if (nextPhase === 'error') {
      this.action = 'error';
      this.errorTimer = 2.6;
      this.spTilt.impulse(2.8);
    }
  }

  _pickTarget(minDelta = 0.22) {
    const spots = [0.06, 0.22, 0.38, 0.54, 0.70, 0.86, 0.94];
    const far = spots.filter((s) => Math.abs(s - this.x) >= minDelta);
    const pick = far[Math.floor(Math.random() * far.length)] ?? (this.x > 0.5 ? 0.12 : 0.88);
    this.targetX = Math.max(0.04, Math.min(0.96, pick + (Math.random() - 0.5) * 0.06));
    this.facing = this.targetX >= this.x ? 1 : -1;
  }

  _pickIdleAction(patrolEnabled) {
    if (!patrolEnabled) {
      this.action = 'sit';
      this.actionTimer = 5.0;
      return;
    }
    const w = this.manifest.idleWeights || { sit: 0.45, walk: 0.35, run: 0.20 };
    const r = Math.random();
    if (r < w.sit) {
      this.action = 'sit';
      this.actionTimer = 4.5 + Math.random() * 4.5;
      this.spSquash.impulse(-1.4);
    } else if (r < w.sit + w.walk) {
      this.action = 'walk';
      this._pickTarget(0.18);
      this.actionTimer = 8.0;
    } else {
      this.action = 'run';
      this._pickTarget(0.32);
      this.actionTimer = 6.0;
      this.spSquash.impulse(2.0);
    }
  }

  _getPalette(theme) {
    const p = this.manifest.particles || {};
    return (theme === 'dark' ? p.dark : p.light) || ['149, 167, 255', '242, 146, 184', '240, 198, 120'];
  }

  _spawnStars(px, py, count, burst, theme = 'dark') {
    const pal = this._getPalette(theme);
    for (let i = 0; i < count; i++) {
      const ang = burst ? (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4 : -Math.PI * 0.5 + (Math.random() - 0.5) * 1.6;
      const spd = burst ? 34 + Math.random() * 48 : 10 + Math.random() * 24;
      this.particles.push({
        x: px + (Math.random() - 0.5) * 20,
        y: py + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (burst ? 26 : 8),
        r: burst ? 3.5 + Math.random() * 3.0 : 2.2 + Math.random() * 2.2,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 3.4,
        life: 0,
        maxLife: burst ? 0.85 + Math.random() * 0.45 : 0.6 + Math.random() * 0.45,
        rgb: pal[i % pal.length],
        isStar: burst || Math.random() < 0.65,
      });
    }
    if (this.particles.length > 48) this.particles.splice(0, this.particles.length - 48);
  }

  stepAndRender({ dt, elapsed, st, trackPx, runner, flipEl, spriteCanvas, fxCanvas }) {
    const usable = Math.max(1, trackPx - this.canvasW);

    // 1. Update high-level state & locomotion
    if (!this.reducedMotion) {
      if (this.celebrateTimer > 0) {
        this.celebrateTimer -= dt;
        this.action = 'celebrate';
        this.hopY += this.hopVel * dt;
        this.hopVel += 760 * dt;
        if (this.hopY >= 0) {
          this.hopY = 0;
          if (this.celebrateTimer > 0.7) {
            this.hopVel = -165;
            this.spSquash.impulse(-2.2);
          } else {
            this.hopVel = 0;
          }
        }
        if (this.celebrateTimer <= 0) {
          this.hopY = 0;
          this.hopVel = 0;
          this.action = 'sit';
          this.actionTimer = 5.0 + Math.random() * 3.5;
        }
      } else if (this.errorTimer > 0) {
        this.errorTimer -= dt;
        this.action = 'error';
        if (this.errorTimer <= 0) {
          this.action = 'sit';
          this.actionTimer = 4.0;
        }
      } else if (st.phase === 'working') {
        if (!st.patrol) {
          this.action = 'run';
        } else {
          this.action = 'run';
          const runSpec = this.manifest.sprites?.run || { speedPxPerSec: 165 };
          const speedNorm = (runSpec.speedPxPerSec * 1.12) / usable;
          const delta = this.targetX - this.x;
          if (Math.abs(delta) <= 0.025) {
            this._pickTarget(0.32);
            this.spSquash.impulse(1.6);
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.03, Math.min(0.97, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        }
      } else if (st.phase === 'thinking') {
        this.actionTimer -= dt;
        if (this.action === 'walk' && st.patrol) {
          const walkSpec = this.manifest.sprites?.walk || { speedPxPerSec: 58 };
          const speedNorm = (walkSpec.speedPxPerSec * 0.85) / usable;
          const delta = this.targetX - this.x;
          if (Math.abs(delta) <= 0.02) {
            this.action = 'think';
            this.actionTimer = 3.5 + Math.random() * 2.5;
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.03, Math.min(0.97, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        } else {
          this.action = 'think';
          if (this.actionTimer <= 0) {
            if (st.patrol && Math.random() < 0.45) {
              this.action = 'walk';
              this._pickTarget(0.20);
              this.actionTimer = 5.0;
            } else {
              this.actionTimer = 3.2 + Math.random() * 2.0;
            }
          }
        }
      } else {
        // Idle autonomous loop: sit daydreaming (45%) / stroll walk (35%) / spontaneous run (20%)
        if (!st.patrol) {
          this.x += (0.86 - this.x) * Math.min(1, dt * 3.5);
          this.action = Math.abs(this.x - 0.86) > 0.03 ? 'walk' : 'sit';
          this.facing = this.x > 0.86 ? -1 : 1;
        } else if (this.action === 'walk' || this.action === 'run') {
          const spec = this.manifest.sprites?.[this.action] || { speedPxPerSec: this.action === 'run' ? 165 : 58 };
          const speedNorm = spec.speedPxPerSec / usable;
          const delta = this.targetX - this.x;
          this.actionTimer -= dt;
          if (Math.abs(delta) <= 0.02 || this.actionTimer <= 0) {
            this._pickIdleAction(true);
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.03, Math.min(0.97, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        } else {
          // Currently sitting daydreaming
          this.action = 'sit';
          this.actionTimer -= dt;
          if (this.actionTimer <= 0) {
            this._pickIdleAction(true);
          }
        }
      }
    }

    // 2. Crisp anime sprite facing flip (snappy pivot without flat paper-card squish)
    const desiredFace = this.facing * this.naturalFacing;
    if (Math.sign(desiredFace) !== Math.sign(this.facingVisual)) {
      this.spSquash.impulse(1.4);
    }
    this.facingVisual = desiredFace;
    const safeScaleX = desiredFace;

    const s = this.scale;
    const birdLeftPx = this.x * usable;
    const centerPx = birdLeftPx + this.canvasW * 0.5;
    const squash = this.spSquash.step(dt);
    const tilt = this.spTilt.step(dt);

    let stepBobY = 0;
    let shiverX = 0;
    if (!this.reducedMotion) {
      if (this.action === 'run') {
        stepBobY = -Math.abs(Math.sin(elapsed * 16)) * (4.5 * s);
        this.stepDustTimer -= dt;
        if (this.stepDustTimer <= 0) {
          this.stepDustTimer = 0.13;
          this._spawnStars(centerPx - this.facing * (22 * s), this.canvasH * 0.88, 2, false, st.theme);
        }
      } else if (this.action === 'walk') {
        stepBobY = -Math.abs(Math.sin(elapsed * 9.5)) * (2.2 * s);
      } else if (this.action === 'sit') {
        this.dreamStarTimer -= dt;
        if (this.dreamStarTimer <= 0) {
          this.dreamStarTimer = 2.4 + Math.random() * 2.2;
          this._spawnStars(centerPx + this.facing * (12 * s), this.canvasH * 0.24, 1, false, st.theme);
        }
      } else if (this.action === 'error') {
        shiverX = Math.sin(elapsed * 38) * (2.2 * s);
      }
    }

    // Let her skirt/seat sit right onto the composer top edge while her little shoes dangle over it!
    const sitDipY = this.action === 'sit' ? Math.round(7.5 * s) : 0;
    const totalY = this.hopY + stepBobY + sitDipY;
    runner.style.transform = `translate3d(${(birdLeftPx + shiverX).toFixed(1)}px, ${totalY.toFixed(1)}px, 0)`;

    const sx = safeScaleX * (1 - squash * 0.04);
    const sy = 1 + squash * 0.05;
    const leanDeg = (this.action === 'run' ? this.facing * 4.5 : 0) + tilt * 12;
    flipEl.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotate(${leanDeg.toFixed(2)}deg)`;

    // Local cursor proximity fade ONLY near the character itself
    let nearChar = false;
    if (st.cursorX >= 0 && !st.altDragging) {
      const curPxX = st.cursorX * trackPx;
      if (Math.abs(curPxX - centerPx) < Math.max(76, this.canvasW * 0.54)) nearChar = true;
    }
    runner.classList.toggle('faded', nearChar);

    // 3. Select exact sprite strip & frame index
    let stripKey = this.action;
    let frameIdx = 0;
    if (this.action === 'think' || this.action === 'celebrate' || this.action === 'error') {
      stripKey = 'react';
      const reactSpec = this.sprites.react || this.manifest.sprites?.react;
      const list = reactSpec?.map?.[this.action] || [0];
      const fps = reactSpec?.fps || 3.0;
      this.animFrameTime += dt * fps;
      frameIdx = list[Math.floor(this.animFrameTime) % list.length];
    } else {
      const spec = this.sprites[stripKey] || this.manifest.sprites?.[stripKey];
      const baseFps = spec?.fps || (stripKey === 'run' ? 13 : (stripKey === 'walk' ? 9 : 3.4));
      const fps = (stripKey === 'run' && st.phase === 'working') ? baseFps * 1.15 : baseFps;
      const count = spec?.frames || 1;
      this.animFrameTime += dt * fps;
      frameIdx = Math.floor(this.animFrameTime) % count;
    }

    // 4. Render crisp HiDPI sprite frame
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sw = Math.max(80, Math.floor(this.canvasW * dpr));
    const sh = Math.max(80, Math.floor(this.canvasH * dpr));
    if (spriteCanvas.width !== sw || spriteCanvas.height !== sh) {
      spriteCanvas.width = sw;
      spriteCanvas.height = sh;
    }
    const sctx = spriteCanvas.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, sw, sh);
      const sp = this.sprites[stripKey] || this.sprites.sit || this.sprites.walk || this.sprites.run;
      if (sp && sp.img && sp.img.complete && sp.img.naturalWidth > 0) {
        const totalFrames = Math.max(1, sp.frames || 1);
        const srcW = sp.img.naturalWidth / totalFrames;
        const srcH = sp.img.naturalHeight;
        const idx = Math.max(0, Math.min(totalFrames - 1, frameIdx));
        sctx.imageSmoothingEnabled = true;
        sctx.imageSmoothingQuality = 'high';
        sctx.drawImage(sp.img, idx * srcW, 0, srcW, srcH, 0, 0, sw, sh);
      }
    }

    // 5. Render Gemini 4-point crystal stars & stardust trails on fxCanvas
    const fctx = fxCanvas.getContext('2d');
    if (fctx) {
      const fdpr = fxCanvas.width / Math.max(1, trackPx);
      fctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 24 * dt;
        p.rot += p.vrot * dt;
        const alpha = Math.sin((p.life / p.maxLife) * Math.PI) * (st.theme === 'dark' ? 0.92 : 0.72);
        const px = p.x * fdpr;
        const py = p.y * fdpr;
        const pr = p.r * fdpr;
        if (p.isStar) {
          drawFourPointStar(
            fctx, px, py, pr * 1.75, pr * 0.45, p.rot,
            `rgba(${p.rgb}, ${alpha.toFixed(3)})`,
            `rgba(${p.rgb}, ${(alpha * 0.45).toFixed(3)})`,
            pr * 3.0
          );
        } else {
          const g = fctx.createRadialGradient(px, py, 0, px, py, pr * 2.5);
          g.addColorStop(0, `rgba(${p.rgb}, ${alpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(${p.rgb}, 0)`);
          fctx.fillStyle = g;
          fctx.beginPath();
          fctx.arc(px, py, pr * 2.5, 0, Math.PI * 2);
          fctx.fill();
        }
      }

      // Signature floating 4-point Gemini stars orbiting gently near her hair/shoulders
      if (!this.reducedMotion) {
        const pal = this._getPalette(st.theme);
        const starCount = (st.phase === 'thinking' || st.phase === 'working') ? 3 : 2;
        const orbitSpd = st.phase === 'working' ? 2.2 : (st.phase === 'thinking' ? 1.5 : 0.85);
        const orbitRx = 42 * s;
        const orbitRy = 18 * s;
        const orbitCy = this.canvasH * 0.44 + totalY;
        for (let i = 0; i < starCount; i++) {
          const ang = elapsed * orbitSpd + i * ((Math.PI * 2) / starCount);
          const ox = (centerPx + Math.cos(ang) * orbitRx) * fdpr;
          const oy = (orbitCy + Math.sin(ang * 1.15) * orbitRy) * fdpr;
          const tw = 0.55 + 0.45 * Math.sin(elapsed * 3.4 + i * 2.1);
          const rgb = pal[i % pal.length];
          const outer = (3.8 + (i === 0 ? 1.4 : 0)) * Math.min(1.65, Math.sqrt(s)) * fdpr * (0.85 + 0.2 * tw);
          drawFourPointStar(
            fctx, ox, oy, outer, outer * 0.28, Math.sin(elapsed + i) * 0.22,
            `rgba(${rgb}, ${((st.theme === 'dark' ? 0.90 : 0.72) * tw).toFixed(3)})`,
            `rgba(${rgb}, ${((st.theme === 'dark' ? 0.42 : 0.26) * tw).toFixed(3)})`,
            outer * 2.4
          );
        }
      }
    }
  }
}

/**
 * 60fps Multi-Pose Chibi Humanoid Composer Pet Engine
 * Calm, natural & expressive rhythm:
 * - Idle: Cozy Sit & Daydream (62%, 8-15s) / Gentle Stroll Walk (26%) / Occasional Playful Run (12%),
 *   always taking a relaxed seated breather after finishing a walk or run!
 * - Working: Attentive patrol cycle (short brisk run/stroll -> pause 2.4-4.2s observing work -> occasional jog)
 *   so she stays lively without frantic nonstop wall-to-wall pinballing.
 * - Thinking: Hand-on-chin pondering with orbiting 4-point Gemini stars & occasional slow stroll.
 * - Completed: Joyful celebratory hop + 4-point star confetti, then settles back to sit daydreaming.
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
    this.tuning = this._normalizeTuning(manifest.tuning);
    this.sprites = {};
    this.videos = {};
    this.activeVideoKey = '';
    this.ready = false;
    this.firstDrawableReady = false;

    this.x = 0.78;
    this.targetX = 0.78;
    this.facing = 1;
    this.facingVisual = 1;

    // Humanoid action state: 'sit' | 'walk' | 'run' | 'think' | 'celebrate' | 'error'
    this.action = 'sit';
    this.actionTimer = 6.5;
    this.animFrameTime = 0;
    this.hopY = 0;
    this.hopVel = 0;
    this.curSitDip = 0;
    this.celebrateTimer = 0;
    this.errorTimer = 0;
    this.stepDustTimer = 0;
    this.dreamStarTimer = 2.4;
    this.lastPhase = 'idle';
    this.lastPhaseImpulseMs = 0;

    this.spSquash = new Spring(0, 150, 15);
    this.spTilt = new Spring(0, 100, 14);
    this.particles = [];

    this._loadSprites();
    this._loadVideos();
  }

  isReadyToDisplay() {
    return this.firstDrawableReady;
  }

  _normalizeTuning(t = {}) {
    return {
      sitDipPx: Number.isFinite(t.sitDipPx) ? t.sitDipPx : Math.round(7.5 * this.scale),
      runBobPx: Number.isFinite(t.runBobPx) ? t.runBobPx : 2.6,
      walkBobPx: Number.isFinite(t.walkBobPx) ? t.walkBobPx : 1.4,
      sitMinSec: Number.isFinite(t.sitMinSec) ? t.sitMinSec : 7.5,
      sitMaxSec: Number.isFinite(t.sitMaxSec) ? t.sitMaxSec : 15.0,
      workingPauseMinSec: Number.isFinite(t.workingPauseMinSec) ? t.workingPauseMinSec : 2.6,
      workingPauseMaxSec: Number.isFinite(t.workingPauseMaxSec) ? t.workingPauseMaxSec : 4.8,
      starOrbitScale: Number.isFinite(t.starOrbitScale) ? t.starOrbitScale : 1.0,
      dustIntervalSec: Number.isFinite(t.dustIntervalSec) ? t.dustIntervalSec : 0.24,
    };
  }

  applyLiveConfig(patch) {
    if (!patch || typeof patch !== 'object') return;
    if (Number.isFinite(patch.canvasWidth)) this.canvasW = patch.canvasWidth;
    if (Number.isFinite(patch.canvasHeight)) {
      this.canvasH = patch.canvasHeight;
      this.scale = this.canvasH / 102;
    }
    if (patch.sprites && typeof patch.sprites === 'object') {
      for (const key of ['run', 'walk', 'sit', 'react']) {
        const sp = patch.sprites[key];
        if (!sp) continue;
        if (this.manifest.sprites?.[key]) Object.assign(this.manifest.sprites[key], sp);
        if (this.sprites[key]) Object.assign(this.sprites[key], sp);
      }
    }
    if (patch.idleWeights && typeof patch.idleWeights === 'object') {
      this.manifest.idleWeights = { ...(this.manifest.idleWeights || {}), ...patch.idleWeights };
    }
    if (patch.tuning && typeof patch.tuning === 'object') {
      this.tuning = this._normalizeTuning({ ...this.tuning, ...patch.tuning });
      this.manifest.tuning = { ...this.tuning };
    }
    if (typeof patch.forceAction === 'string' && patch.forceAction) {
      this.celebrateTimer = patch.forceAction === 'celebrate' ? 2.4 : 0;
      this.errorTimer = patch.forceAction === 'error' ? 2.6 : 0;
      this.action = patch.forceAction;
      if (patch.forceAction === 'run' || patch.forceAction === 'walk') {
        this._pickTarget(0.28);
        this.actionTimer = 6.0;
      } else {
        this.actionTimer = 8.0;
      }
    }
  }

  _resolveUrl(rel) {
    if (!rel) return '';
    if (/^(https?:|data:)/i.test(rel)) return rel;
    return `${this.baseUrl}${rel.replace(/^\/+/, '')}`;
  }

  _loadVideos() {
    const entries = Object.entries(this.manifest.videos || {});
    for (const [key, spec] of entries) {
      if (!spec || !spec.src) continue;
      const vid = document.createElement('video');
      vid.muted = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.preload = 'auto';
      vid.crossOrigin = 'anonymous';
      const entry = {
        ...spec,
        fps: Number(spec.fps || 48),
        baseRate: Number(spec.baseRate || 1.0),
        video: vid,
        ready: false,
        failed: false,
      };
      this.videos[key] = entry;
      const markReady = () => {
        if (entry.ready) return;
        entry.ready = true;
        if (key === 'sit' || key === 'walk' || key === 'run') this.firstDrawableReady = true;
        // Start playback on initial action immediately; keep others decoded & paused until active
        if (key === this.action) {
          vid.play().catch(() => {});
        } else {
          try { vid.pause(); } catch {}
        }
      };
      vid.addEventListener('loadeddata', markReady, { once: true });
      vid.addEventListener('canplay', markReady, { once: true });
      vid.addEventListener('error', () => { entry.failed = true; });
      vid.src = this._resolveUrl(spec.src);
      try { vid.load(); } catch {}
    }
  }

  _syncVideoPlayback(desiredKey) {
    const desired = this.videos[desiredKey];
    const useKey = (desired && desired.ready && !desired.failed && !this.reducedMotion) ? desiredKey : '';
    for (const [k, entry] of Object.entries(this.videos)) {
      const v = entry.video;
      if (!v) continue;
      if (k === useKey) {
        // Scale run video playbackRate smoothly when user tweaks run fps in F5 workbench
        let rate = entry.baseRate || 1.0;
        if (k === 'run' && this.manifest.sprites?.run?.fps) {
          rate = Math.max(0.55, Math.min(1.8, (this.manifest.sprites.run.fps / 11) * (entry.baseRate || 1.0)));
        }
        if (Math.abs((v.playbackRate || 1) - rate) > 0.03) {
          try { v.playbackRate = rate; } catch {}
        }
        if (v.paused) v.play().catch(() => {});
      } else if (!v.paused) {
        try { v.pause(); } catch {}
      }
    }
    this.activeVideoKey = useKey;
    return useKey ? this.videos[useKey] : null;
  }

  _loadSprites() {
    const entries = Object.entries(this.manifest.sprites || {});
    let loaded = 0;
    if (entries.length === 0) {
      this.ready = true;
      this.firstDrawableReady = true;
      return;
    }
    for (const [key, spec] of entries) {
      const img = new Image();
      img.onload = () => {
        this.sprites[key] = { ...spec, img };
        if (key === 'sit' || key === 'walk' || key === 'run') this.firstDrawableReady = true;
        loaded++;
        if (loaded >= entries.length) {
          this.ready = true;
          this.firstDrawableReady = true;
        }
      };
      img.onerror = () => {
        loaded++;
        if (loaded >= entries.length) {
          this.ready = true;
          this.firstDrawableReady = true;
        }
      };
      img.src = this._resolveUrl(spec.src);
    }
  }

  onPhaseChange(prevPhase, nextPhase, trackPx) {
    this.lastPhase = nextPhase;
    const now = Date.now();
    const usable = Math.max(1, trackPx - this.canvasW);
    const centerPx = this.canvasW * 0.5 + this.x * usable;
    const cooledDown = (now - this.lastPhaseImpulseMs) >= 3500;

    if (nextPhase === 'working') {
      this.celebrateTimer = 0;
      this.errorTimer = 0;
      // Avoid jerking mid-stride during rapid thinking <-> working tool bursts
      if (cooledDown && (this.action === 'sit' || this.action === 'think')) {
        this.lastPhaseImpulseMs = now;
        this.action = usable > 260 ? 'run' : 'walk';
        this._pickTarget(0.24);
        this.actionTimer = 4.5;
        this.spSquash.impulse(1.6);
        this._spawnStars(centerPx, this.canvasH * 0.72, 3, false);
      }
    } else if (nextPhase === 'thinking') {
      this.celebrateTimer = 0;
      this.errorTimer = 0;
      if (this.action !== 'walk') {
        this.action = 'think';
        this.actionTimer = 4.5 + Math.random() * 3.0;
      }
    } else if (nextPhase === 'completed') {
      this.lastPhaseImpulseMs = now;
      this.action = 'celebrate';
      this.celebrateTimer = 2.2;
      this.hopVel = -205;
      this.spSquash.impulse(2.6);
      this._spawnStars(centerPx, this.canvasH * 0.45, 9, true);
    } else if (nextPhase === 'error') {
      this.lastPhaseImpulseMs = now;
      this.action = 'error';
      this.errorTimer = 2.6;
      this.spTilt.impulse(2.2);
    }
  }

  _pickTarget(minDelta = 0.24) {
    const spots = [0.08, 0.24, 0.42, 0.58, 0.76, 0.90];
    const far = spots.filter((s) => Math.abs(s - this.x) >= minDelta);
    const pick = far[Math.floor(Math.random() * far.length)] ?? (this.x > 0.5 ? 0.14 : 0.86);
    this.targetX = Math.max(0.05, Math.min(0.95, pick + (Math.random() - 0.5) * 0.06));
    this.facing = this.targetX >= this.x ? 1 : -1;
  }

  _enterCozySit(minSec, extraSec) {
    const tMin = Number.isFinite(minSec) ? minSec : this.tuning.sitMinSec;
    const tExtra = Number.isFinite(extraSec)
      ? extraSec
      : Math.max(0.5, this.tuning.sitMaxSec - this.tuning.sitMinSec);
    this.action = 'sit';
    this.actionTimer = tMin + Math.random() * tExtra;
    this.spSquash.impulse(-1.0);
  }

  _pickIdleAction(patrolEnabled, justMoved = false) {
    if (!patrolEnabled) {
      this._enterCozySit();
      return;
    }
    // Always sit down and daydream after finishing a walk or run so she feels calm & natural
    if (justMoved) {
      this._enterCozySit();
      return;
    }
    const w = this.manifest.idleWeights || { sit: 0.62, walk: 0.26, run: 0.12 };
    const total = Math.max(0.01, (w.sit || 0) + (w.walk || 0) + (w.run || 0));
    const r = Math.random() * total;
    if (r < (w.sit || 0)) {
      this._enterCozySit();
    } else if (r < (w.sit || 0) + (w.walk || 0)) {
      this.action = 'walk';
      this._pickTarget(0.22);
      this.actionTimer = 9.0;
    } else {
      this.action = 'run';
      this._pickTarget(0.32);
      this.actionTimer = 5.5;
      this.spSquash.impulse(1.4);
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
      const spd = burst ? 32 + Math.random() * 44 : 10 + Math.random() * 20;
      this.particles.push({
        x: px + (Math.random() - 0.5) * 20,
        y: py + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (burst ? 24 : 8),
        r: burst ? 3.4 + Math.random() * 2.8 : 2.1 + Math.random() * 2.0,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 2.8,
        life: 0,
        maxLife: burst ? 0.85 + Math.random() * 0.45 : 0.65 + Math.random() * 0.4,
        rgb: pal[i % pal.length],
        isStar: burst || Math.random() < 0.65,
      });
    }
    if (this.particles.length > 40) this.particles.splice(0, this.particles.length - 40);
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
          if (this.celebrateTimer > 0.75) {
            this.hopVel = -145;
            this.spSquash.impulse(-1.6);
          } else {
            this.hopVel = 0;
          }
        }
        if (this.celebrateTimer <= 0) {
          this.hopY = 0;
          this.hopVel = 0;
          this._enterCozySit(8.5, 6.5);
        }
      } else if (this.errorTimer > 0) {
        this.errorTimer -= dt;
        this.action = 'error';
        if (this.errorTimer <= 0) {
          this._enterCozySit(6.0, 4.0);
        }
      } else if (st.phase === 'working') {
        if (!st.patrol) {
          this.action = 'think';
        } else if (this.action === 'run' || this.action === 'walk') {
          const spec = this.manifest.sprites?.[this.action] || { speedPxPerSec: this.action === 'run' ? 148 : 64 };
          // Scale speed gently down on narrower runways so she never pinballs rapidly
          const runwayFactor = Math.min(1.0, Math.max(0.55, usable / 520));
          const speedNorm = (spec.speedPxPerSec * runwayFactor) / usable;
          const delta = this.targetX - this.x;
          this.actionTimer -= dt;
          if (Math.abs(delta) <= 0.025 || this.actionTimer <= 0) {
            // Pause attentively after arriving instead of nonstop sprinting!
            this.action = Math.random() < 0.6 ? 'think' : 'sit';
            const pMin = this.tuning.workingPauseMinSec;
            const pExtra = Math.max(0.4, this.tuning.workingPauseMaxSec - pMin);
            this.actionTimer = pMin + Math.random() * pExtra;
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.04, Math.min(0.96, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        } else {
          // Attentively observing work for 2.6-4.8s, then playfully jog or stroll to another spot
          this.actionTimer -= dt;
          if (this.actionTimer <= 0) {
            this.action = (usable > 260 && Math.random() < 0.65) ? 'run' : 'walk';
            this._pickTarget(0.28);
            this.actionTimer = 5.5;
          }
        }
      } else if (st.phase === 'thinking') {
        this.actionTimer -= dt;
        if (this.action === 'walk' && st.patrol) {
          const walkSpec = this.manifest.sprites?.walk || { speedPxPerSec: 64 };
          const speedNorm = (walkSpec.speedPxPerSec * 0.85) / usable;
          const delta = this.targetX - this.x;
          if (Math.abs(delta) <= 0.025 || this.actionTimer <= 0) {
            this.action = 'think';
            this.actionTimer = 4.8 + Math.random() * 3.2;
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.04, Math.min(0.96, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        } else {
          this.action = 'think';
          if (this.actionTimer <= 0) {
            if (st.patrol && Math.random() < 0.35) {
              this.action = 'walk';
              this._pickTarget(0.22);
              this.actionTimer = 5.5;
            } else {
              this.actionTimer = 4.5 + Math.random() * 2.5;
            }
          }
        }
      } else {
        // Idle autonomous loop: mostly cozy sitting daydreaming, occasional stroll, rare playful dash
        if (!st.patrol) {
          this.x += (0.84 - this.x) * Math.min(1, dt * 3.0);
          this.action = Math.abs(this.x - 0.84) > 0.03 ? 'walk' : 'sit';
          this.facing = this.x > 0.84 ? -1 : 1;
        } else if (this.action === 'walk' || this.action === 'run') {
          const spec = this.manifest.sprites?.[this.action] || { speedPxPerSec: this.action === 'run' ? 148 : 64 };
          const runwayFactor = Math.min(1.0, Math.max(0.55, usable / 520));
          const speedNorm = (spec.speedPxPerSec * runwayFactor) / usable;
          const delta = this.targetX - this.x;
          this.actionTimer -= dt;
          if (Math.abs(delta) <= 0.025 || this.actionTimer <= 0) {
            this._pickIdleAction(true, true);
          } else {
            const dir = delta > 0 ? 1 : -1;
            this.facing = dir;
            this.x = Math.max(0.04, Math.min(0.96, this.x + dir * Math.min(Math.abs(delta), speedNorm * dt)));
          }
        } else {
          this.action = 'sit';
          this.actionTimer -= dt;
          if (this.actionTimer <= 0) {
            this._pickIdleAction(true, false);
          }
        }
      }
    }

    // 2. Crisp anime sprite facing flip (snappy pivot without flat paper-card squish)
    const desiredFace = this.facing * this.naturalFacing;
    if (Math.sign(desiredFace) !== Math.sign(this.facingVisual)) {
      this.spSquash.impulse(0.9);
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
        stepBobY = -Math.abs(Math.sin(elapsed * 10.5)) * this.tuning.runBobPx;
        this.stepDustTimer -= dt;
        if (this.stepDustTimer <= 0) {
          this.stepDustTimer = Math.max(0.08, this.tuning.dustIntervalSec);
          this._spawnStars(centerPx - this.facing * (20 * s), this.canvasH * 0.88, 1, false, st.theme);
        }
      } else if (this.action === 'walk') {
        stepBobY = -Math.abs(Math.sin(elapsed * 7.5)) * this.tuning.walkBobPx;
      } else if (this.action === 'sit') {
        this.dreamStarTimer -= dt;
        if (this.dreamStarTimer <= 0) {
          this.dreamStarTimer = 3.2 + Math.random() * 2.8;
          this._spawnStars(centerPx + this.facing * (10 * s), this.canvasH * 0.24, 1, false, st.theme);
        }
      } else if (this.action === 'error') {
        shiverX = Math.sin(elapsed * 32) * 2.0;
      }
    }

    // Let her skirt/seat sit right onto the composer top edge while her little shoes dangle over it!
    // Apply sitDip ONLY to flipEl (never runner) so #pill never clips past the bottom of the window.
    const pillEl = runner.querySelector('#pill');
    const pillVisible = !!(pillEl && pillEl.classList.contains('visible'));
    const targetSitDip = this.action === 'sit'
      ? (pillVisible ? Math.min(this.tuning.sitDipPx, 4) : this.tuning.sitDipPx)
      : 0;
    this.curSitDip += (targetSitDip - this.curSitDip) * Math.min(1, dt * 14);
    if (Math.abs(targetSitDip - this.curSitDip) < 0.25) this.curSitDip = targetSitDip;

    const totalY = this.hopY + stepBobY;
    runner.style.transform = `translate3d(${(birdLeftPx + shiverX).toFixed(1)}px, ${totalY.toFixed(1)}px, 0)`;

    const sx = safeScaleX * (1 - squash * 0.03);
    const sy = 1 + squash * 0.035;
    const leanDeg = (this.action === 'run' ? this.facing * 3.0 : 0) + tilt * 10;
    flipEl.style.transform = `translateY(${this.curSitDip.toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)}) rotate(${leanDeg.toFixed(2)}deg)`;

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
      const fps = reactSpec?.fps || 2.4;
      this.animFrameTime += dt * fps;
      frameIdx = list[Math.floor(this.animFrameTime) % list.length];
    } else {
      const spec = this.sprites[stripKey] || this.manifest.sprites?.[stripKey];
      const baseFps = spec?.fps || (stripKey === 'run' ? 11 : (stripKey === 'walk' ? 8 : 2.8));
      const count = spec?.frames || 1;
      this.animFrameTime += dt * baseFps;
      frameIdx = Math.floor(this.animFrameTime) % count;
    }

    // 4. Render crisp HiDPI frame (prefers preloaded 48fps transparent WebM, falls back to sprite strip)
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
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      const activeVid = this._syncVideoPlayback(this.action);
      if (activeVid && activeVid.video && activeVid.video.readyState >= 2 && activeVid.video.videoWidth > 0) {
        sctx.drawImage(activeVid.video, 0, 0, activeVid.video.videoWidth, activeVid.video.videoHeight, 0, 0, sw, sh);
      } else {
        const sp = this.sprites[stripKey] || this.sprites.sit || this.sprites.walk || this.sprites.run;
        if (sp && sp.img && sp.img.complete && sp.img.naturalWidth > 0) {
          const totalFrames = Math.max(1, sp.frames || 1);
          const srcW = sp.img.naturalWidth / totalFrames;
          const srcH = sp.img.naturalHeight;
          const idx = Math.max(0, Math.min(totalFrames - 1, frameIdx));
          sctx.drawImage(sp.img, idx * srcW, 0, srcW, srcH, 0, 0, sw, sh);
        }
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
        p.vy += 20 * dt;
        p.rot += p.vrot * dt;
        const alpha = Math.sin((p.life / p.maxLife) * Math.PI) * (st.theme === 'dark' ? 0.90 : 0.70);
        const px = p.x * fdpr;
        const py = p.y * fdpr;
        const pr = p.r * fdpr;
        if (p.isStar) {
          drawFourPointStar(
            fctx, px, py, pr * 1.7, pr * 0.44, p.rot,
            `rgba(${p.rgb}, ${alpha.toFixed(3)})`,
            `rgba(${p.rgb}, ${(alpha * 0.42).toFixed(3)})`,
            pr * 2.8
          );
        } else {
          const g = fctx.createRadialGradient(px, py, 0, px, py, pr * 2.4);
          g.addColorStop(0, `rgba(${p.rgb}, ${alpha.toFixed(3)})`);
          g.addColorStop(1, `rgba(${p.rgb}, 0)`);
          fctx.fillStyle = g;
          fctx.beginPath();
          fctx.arc(px, py, pr * 2.4, 0, Math.PI * 2);
          fctx.fill();
        }
      }

      // Signature floating 4-point Gemini stars orbiting softly near her hair/shoulders
      if (!this.reducedMotion) {
        const pal = this._getPalette(st.theme);
        const starCount = (st.phase === 'thinking' || st.phase === 'working') ? 3 : 2;
        const orbitSpd = st.phase === 'working' ? 1.45 : (st.phase === 'thinking' ? 1.1 : 0.65);
        const orbitRx = 40 * s * this.tuning.starOrbitScale;
        const orbitRy = 16 * s * this.tuning.starOrbitScale;
        const orbitCy = this.canvasH * 0.44 + totalY;
        for (let i = 0; i < starCount; i++) {
          const ang = elapsed * orbitSpd + i * ((Math.PI * 2) / starCount);
          const ox = (centerPx + Math.cos(ang) * orbitRx) * fdpr;
          const oy = (orbitCy + Math.sin(ang * 1.15) * orbitRy) * fdpr;
          const tw = 0.55 + 0.45 * Math.sin(elapsed * 2.6 + i * 2.1);
          const rgb = pal[i % pal.length];
          const outer = (3.6 + (i === 0 ? 1.3 : 0)) * Math.min(1.6, Math.sqrt(s)) * fdpr * (0.85 + 0.2 * tw);
          drawFourPointStar(
            fctx, ox, oy, outer, outer * 0.28, Math.sin(elapsed + i) * 0.2,
            `rgba(${rgb}, ${((st.theme === 'dark' ? 0.88 : 0.68) * tw).toFixed(3)})`,
            `rgba(${rgb}, ${((st.theme === 'dark' ? 0.38 : 0.24) * tw).toFixed(3)})`,
            outer * 2.2
          );
        }
      }
    }
  }
}

import { Camera, LOGICAL_WIDTH, LOGICAL_HEIGHT } from './camera.js';
import { WATER_RANGE, WATER_NEAR_HALF_WIDTH, WATER_FAR_HALF_WIDTH } from './game.js';

export { LOGICAL_WIDTH, LOGICAL_HEIGHT };

export class Renderer {
  constructor(canvas, camera = new Camera()) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = camera;
    this.sprites = {};
  }

  setPixelRatio(dpr) {
    this.camera.setPixelRatio(dpr);
  }

  loadAssets() {
    const manifest = {
      firetruck: 'assets/sprites/firetruck.svg',
      car_blue: 'assets/sprites/car_blue.svg',
      car_yellow: 'assets/sprites/car_yellow.svg',
      cone: 'assets/sprites/cone.svg',
      barrier: 'assets/sprites/barrier.svg',
      hydrant: 'assets/sprites/hydrant.svg',
      fire_hazard: 'assets/sprites/fire_hazard.svg',
    };

    const promises = Object.entries(manifest).map(([key, src]) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          this.sprites[key] = img;
          resolve();
        };
        img.onerror = () => {
          resolve();
        };
        img.src = src;
      });
    });

    return Promise.all(promises);
  }

  render(state) {
    const ctx = this.ctx;
    const width = LOGICAL_WIDTH;
    const height = LOGICAL_HEIGHT;

    this.camera.update(state.shakeTime);
    this.camera.beginFrame(ctx);

    // 1. Background layer
    this.renderBackgroundLayer(ctx, width, height);
    // 2. Environment layer (road, intersections, sidewalks, city blocks, trees)
    this.renderEnvironmentLayer(ctx, width, height, state.roadOffset, state.level);
    // 3. Objects layer (obstacles, fire targets, water hydrants, Level 2 switches)
    this.renderObjectsLayer(ctx, state.entities, state.time, state.player);
    // 4. Player layer (fire truck, headlights, siren)
    this.renderPlayerLayer(ctx, state);
    // 5. Effects layer (water cannon, particles, score popups)
    this.renderEffectsLayer(ctx, state);

    this.camera.endFrame(ctx);

    // 6. HUD layer (screen-locked outside camera shake)
    ctx.setTransform(this.camera.dpr, 0, 0, this.camera.dpr, 0, 0);
    this.renderHUDLayer(ctx, width, state);
  }

  renderBackgroundLayer(ctx, width, height) {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, width, height);
  }

  renderEnvironmentLayer(ctx, width, height, roadOffset, level = 1) {
    // Sidewalks
    ctx.fillStyle = '#475569';
    ctx.fillRect(54, 0, 16, height);
    ctx.fillRect(width - 70, 0, 16, height);

    // Main vertical asphalt road
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(70, 0, width - 140, height);

    // Level 2+: Cross-street intersections & crosswalks
    if (level >= 2) {
      const crossPeriod = 360;
      const crossOffset = roadOffset % crossPeriod;
      for (let y = -crossPeriod + crossOffset; y < height + crossPeriod; y += crossPeriod) {
        // Horizontal crossroad asphalt
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, y, width, 84);

        // Crossroad dashed center line on shoulders
        ctx.fillStyle = '#facc15';
        for (let x = 8; x < 54; x += 18) {
          ctx.fillRect(x, y + 40, 10, 3);
          ctx.fillRect(width - x - 10, y + 40, 10, 3);
        }

        // Zebra crosswalk stripes above & below intersection
        ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
        for (let x = 84; x < width - 92; x += 22) {
          ctx.fillRect(x, y - 14, 12, 10);
          ctx.fillRect(x, y + 88, 12, 10);
        }
      }
    }

    // Road edge lines
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(74, 0, 4, height);
    ctx.fillRect(width - 78, 0, 4, height);

    // Center double yellow line
    ctx.fillStyle = '#facc15';
    ctx.fillRect(width / 2 - 4, 0, 3, height);
    ctx.fillRect(width / 2 + 1, 0, 3, height);

    // Dashed lane dividers (4 lanes: 70..170, 170..270, 270..370, 370..470)
    const dashPeriod = 72;
    const offset = roadOffset % dashPeriod;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.65)';
    for (let y = -dashPeriod + offset; y < height + dashPeriod; y += dashPeriod) {
      ctx.fillRect(168, y, 4, 38);
      ctx.fillRect(368, y, 4, 38);
    }

    // Scrolling city buildings & trees along shoulders (denser in Level 2+)
    const propPeriod = level >= 2 ? 150 : 180;
    const propOffset = roadOffset % propPeriod;
    for (let y = -propPeriod + propOffset; y < height + propPeriod; y += propPeriod) {
      if (level >= 2) {
        this.drawCityBlock(ctx, 4, y, 44, 62, '#334155', '#475569');
        this.drawCityBlock(ctx, 4, y + 72, 44, 58, '#1e293b', '#334155');
        this.drawCityBlock(ctx, width - 48, y + 14, 44, 64, '#1e293b', '#334155');
        this.drawCityBlock(ctx, width - 48, y + 88, 44, 50, '#334155', '#475569');
      } else {
        this.drawCityBlock(ctx, 6, y, 42, 68, '#334155', '#475569');
        this.drawTree(ctx, 27, y + 108);
        this.drawCityBlock(ctx, width - 48, y + 60, 42, 72, '#1e293b', '#334155');
        this.drawTree(ctx, width - 27, y + 158);
      }
    }
  }

  drawCityBlock(ctx, x, y, w, h, wallColor, roofColor) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x + 3, y + 4, w, h);

    ctx.fillStyle = wallColor;
    ctx.fillRect(x, y, w, h);

    ctx.fillStyle = roofColor;
    ctx.fillRect(x + 4, y + 4, w - 8, h - 8);

    // Lit city windows
    ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
    for (let wy = y + 10; wy < y + h - 12; wy += 14) {
      ctx.fillRect(x + 9, wy, 7, 7);
      ctx.fillRect(x + w - 16, wy, 7, 7);
    }
  }

  drawTree(ctx, x, y) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.arc(x + 3, y + 4, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(x - 3, y - 3, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  renderObjectsLayer(ctx, entities, time, player) {
    for (const ent of entities) {
      if (ent.kind === 'fire') {
        this.drawFireTarget(ctx, ent, time);
        continue;
      }
      if (ent.kind === 'switch') {
        this.drawSwitch(ctx, ent, time, player);
        continue;
      }
      if (ent.kind === 'gate_barrier') {
        this.drawGateBarrier(ctx, ent);
        continue;
      }
      if (ent.kind === 'traffic_signal') {
        this.drawTrafficSignal(ctx, ent);
        continue;
      }

      const sprite = this.sprites[ent.sprite];
      ctx.save();
      ctx.translate(ent.x + ent.width / 2, ent.y + ent.height / 2);

      if (ent.kind === 'hydrant') {
        const pulse = 1 + Math.sin(time * 7) * 0.08;
        ctx.scale(pulse, pulse);
      }

      if (sprite) {
        ctx.drawImage(sprite, -ent.width / 2, -ent.height / 2, ent.width, ent.height);
      } else {
        ctx.fillStyle = ent.kind === 'hydrant' ? '#38bdf8' : '#f97316';
        ctx.fillRect(-ent.width / 2, -ent.height / 2, ent.width, ent.height);
      }
      ctx.restore();
    }
  }

  drawFireTarget(ctx, ent, time) {
    const cx = ent.x + ent.width / 2;
    const cy = ent.y + ent.height / 2;

    ctx.save();
    ctx.translate(cx, cy);

    if (ent.state === 'extinguished') {
      // Expanding steam ring during extinguish transition
      if (ent.extinguishAnimTimer > 0) {
        const progress = 1 - ent.extinguishAnimTimer / 0.45;
        ctx.strokeStyle = `rgba(224, 242, 254, ${1 - progress})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14 + progress * 28, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Charred extinguished spot + green SAFE indicator
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#16a34a';
      ctx.fillRect(-24, -22, 48, 16);
      ctx.strokeStyle = '#bbf7d0';
      ctx.lineWidth = 1;
      ctx.strokeRect(-24, -22, 48, 16);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✓ SAFE', 0, -10.5);
      ctx.restore();
      return;
    }

    // Warm ground glow + pulsing ring + animated embers
    const pulse = 0.85 + Math.sin(time * 10 + ent.animOffset) * 0.15;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 4, 28 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 2, 26 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Lightweight procedural rising embers
    ctx.fillStyle = '#fde047';
    for (let e = 0; e < 3; e++) {
      const phase = ((time * 1.8 + ent.animOffset + e * 0.33) % 1);
      const ex = Math.sin(time * 6 + e * 2) * 10;
      const ey = 10 - phase * 34;
      ctx.globalAlpha = 1 - phase;
      ctx.beginPath();
      ctx.arc(ex, ey, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const healthRatio = Math.max(0.35, ent.fireHealth / ent.maxFireHealth);
    const flickerX = (1 + Math.sin(time * 18 + ent.animOffset) * 0.08) * healthRatio;
    const flickerY = (1 + Math.cos(time * 16 + ent.animOffset) * 0.08) * healthRatio;

    ctx.save();
    ctx.scale(flickerX, flickerY);
    const sprite = this.sprites[ent.sprite];
    if (sprite) {
      ctx.drawImage(sprite, -ent.width / 2, -ent.height / 2, ent.width, ent.height);
    } else {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Emergency badge or extinguish progress bar above target
    if (ent.fireHealth < ent.maxFireHealth) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(-20, -34, 40, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-19, -33, 38 * (ent.fireHealth / ent.maxFireHealth), 4);
    } else {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-18, -36, 36, 13);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 9px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FIRE!', 0, -26.5);
    }

    ctx.restore();
  }

  drawSwitch(ctx, ent, time, player) {
    const cx = ent.x + ent.width / 2;
    const cy = ent.y + ent.height / 2;
    const px = player.x + player.width / 2;
    const py = player.y + player.height / 2;
    const inRange = !ent.activated && Math.hypot(cx - px, cy - py) <= 220;

    ctx.save();
    ctx.translate(cx, cy);

    // Switch pad
    ctx.fillStyle = ent.activated ? '#166534' : '#854d0e';
    ctx.beginPath();
    ctx.roundRect(-18, -18, 36, 36, 8);
    ctx.fill();
    ctx.strokeStyle = ent.activated ? '#4ade80' : '#facc15';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner button
    ctx.fillStyle = ent.activated ? '#4ade80' : (Math.floor(time * 6) % 2 === 0 ? '#facc15' : '#f59e0b');
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();

    // Prompt badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(-26, -34, 52, 14);
    ctx.fillStyle = ent.activated ? '#4ade80' : inRange ? '#facc15' : '#cbd5e1';
    ctx.font = 'bold 9px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ent.activated ? '✓ OPEN' : 'PRESS [E]', 0, -24);

    ctx.restore();
  }

  drawGateBarrier(ctx, ent) {
    ctx.save();
    const { x, y, width, height, isOpen } = ent;

    if (isOpen) {
      // Retracted open gate pillars on left & right so route is clear
      ctx.fillStyle = '#334155';
      ctx.fillRect(x, y, 16, height);
      ctx.fillRect(x + width - 16, y, 16, height);

      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(x + 8, y + height / 2, 5, 0, Math.PI * 2);
      ctx.arc(x + width - 8, y + height / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Closed solid barrier arm across lanes
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(x, y + 4, width, height);

      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = '#dc2626';
      for (let sx = x + 6; sx < x + width - 14; sx += 28) {
        ctx.fillRect(sx, y, 14, height);
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(x + width / 2 - 28, y + 7, 56, 16);
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 10px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED', x + width / 2, y + 18.5);
    }

    ctx.restore();
  }

  drawTrafficSignal(ctx, ent) {
    ctx.save();
    ctx.translate(ent.x + ent.width / 2, ent.y + ent.height / 2);

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-10, -20, 20, 40, 5);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const isGreen = ent.signalState === 'green';
    // Red light
    ctx.fillStyle = isGreen ? '#450a0a' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -8, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Green light
    ctx.fillStyle = isGreen ? '#22c55e' : '#052e16';
    ctx.beginPath();
    ctx.arc(0, 8, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  renderEffectsLayer(ctx, state) {
    this.drawWaterCannon(ctx, state);
    this.drawParticles(ctx, state.particles);
    this.drawPopups(ctx, state.popups);

    if (state.damageFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${Math.min(0.32, state.damageFlash * 0.9)})`;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      ctx.restore();
    }
  }

  drawWaterCannon(ctx, state) {
    if (!state.isSpraying || state.water <= 0) return;

    const p = state.player;
    const cx = p.x + p.width / 2;
    const topY = p.y;
    const endY = topY - WATER_RANGE;

    const grad = ctx.createLinearGradient(cx, topY, cx, endY);
    grad.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
    grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.72)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.08)');

    ctx.save();
    // Outer water spray cone
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - WATER_NEAR_HALF_WIDTH, topY);
    ctx.lineTo(cx - WATER_FAR_HALF_WIDTH, endY);
    ctx.lineTo(cx + WATER_FAR_HALF_WIDTH, endY);
    ctx.lineTo(cx + WATER_NEAR_HALF_WIDTH, topY);
    ctx.closePath();
    ctx.fill();

    // High-pressure inner jet core
    ctx.fillStyle = 'rgba(240, 249, 255, 0.65)';
    ctx.beginPath();
    ctx.moveTo(cx - 2.5, topY);
    ctx.lineTo(cx - 8, endY + 24);
    ctx.lineTo(cx + 8, endY + 24);
    ctx.lineTo(cx + 2.5, topY);
    ctx.closePath();
    ctx.fill();

    // Animated pressure ripple streaks
    const ripple = (state.time * 4) % 1;
    const ry = topY - ripple * WATER_RANGE;
    const rw = WATER_NEAR_HALF_WIDTH + (WATER_FAR_HALF_WIDTH - WATER_NEAR_HALF_WIDTH) * ripple;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - rw * 0.7, ry);
    ctx.lineTo(cx + rw * 0.7, ry);
    ctx.stroke();

    // Subtle range cap arc
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - WATER_FAR_HALF_WIDTH, endY);
    ctx.lineTo(cx + WATER_FAR_HALF_WIDTH, endY);
    ctx.stroke();
    ctx.restore();
  }

  renderPlayerLayer(ctx, state) {
    const p = state.player;
    if (state.invulnTimer > 0 && Math.floor(state.invulnTimer * 14) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x + p.width / 2, p.y + p.height / 2);
    ctx.rotate(p.tilt);

    // Headlight beams projected onto the road
    const beamGrad = ctx.createLinearGradient(0, -p.height / 2, 0, -p.height / 2 - 115);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.42)');
    beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(-18, -p.height / 2);
    ctx.lineTo(-34, -p.height / 2 - 115);
    ctx.lineTo(-2, -p.height / 2 - 115);
    ctx.lineTo(-9, -p.height / 2);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(9, -p.height / 2);
    ctx.lineTo(2, -p.height / 2 - 115);
    ctx.lineTo(34, -p.height / 2 - 115);
    ctx.lineTo(18, -p.height / 2);
    ctx.closePath();
    ctx.fill();

    const sprite = this.sprites.firetruck;
    if (sprite) {
      ctx.drawImage(sprite, -p.width / 2, -p.height / 2, p.width, p.height);
    } else {
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
    }

    // Alternating emergency light glow
    const flashRate = state.status === 'playing' ? 8 : 3;
    const flash = Math.floor(state.time * flashRate) % 2 === 0;
    ctx.globalCompositeOperation = 'lighter';
    const glowX = flash ? -10 : 10;
    const glowColor = flash ? 'rgba(59, 130, 246, 0.6)' : 'rgba(239, 68, 68, 0.6)';
    const grad = ctx.createRadialGradient(glowX, -18, 2, glowX, -18, 36);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(glowX, -18, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  drawParticles(ctx, particles) {
    if (particles.length === 0) return;
    ctx.save();
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPopups(ctx, popups) {
    ctx.save();
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (const pop of popups) {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = '#0f172a';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  renderHUDLayer(ctx, width, state) {
    ctx.save();

    const hudX = 10;
    const hudY = 10;
    const hudW = width - 20;
    const hudH = 68;

    // Top HUD bar background (sits above ROAD_TOP = 92 so gameplay is unobstructed)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(hudX, hudY, hudW, hudH, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle column dividers
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    for (const divX of [126, 222, 304, 428]) {
      ctx.beginPath();
      ctx.moveTo(divX, hudY + 10);
      ctx.lineTo(divX, hudY + hudH - 10);
      ctx.stroke();
    }

    // 1. Score & Current Level
    this.drawHudStarIcon(ctx, 26, 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('SCORE', 37, 27);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.fillText(Math.floor(state.score).toString(), 22, 48);

    ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.fillRect(22, 54, 54, 15);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText(`LVL ${state.level}`, 28, 65);

    // 2. Targets Extinguished & Level Goal
    this.drawHudFlameIcon(ctx, 142, 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('FIRES', 153, 27);
    ctx.fillStyle = '#4ade80';
    ctx.font = '900 18px "Segoe UI", sans-serif';
    ctx.fillText(`${state.firesExtinguished}`, 138, 48);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText(`Goal ${state.levelFires}/${state.levelTargetFires}`, 138, 65);

    // 3. Remaining Time
    const secs = Math.ceil(state.timeRemaining);
    const timeColor = secs <= 8 ? '#ef4444' : secs <= 15 ? '#f59e0b' : '#f8fafc';
    this.drawHudClockIcon(ctx, 238, 24, timeColor);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('TIME', 249, 27);
    ctx.fillStyle = timeColor;
    ctx.font = '900 19px "Segoe UI", sans-serif';
    ctx.fillText(`${secs}s`, 234, 50);

    // 4. Water Capacity
    const maxWater = state.maxWater || 100;
    const waterRatio = Math.max(0, Math.min(1, state.water / maxWater));
    const waterPct = Math.ceil(waterRatio * 100);

    this.drawHudDropIcon(ctx, 320, 24);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('WATER', 330, 27);

    ctx.textAlign = 'right';
    ctx.fillStyle = state.water <= 0 ? '#ef4444' : state.water <= 25 ? '#f97316' : '#38bdf8';
    ctx.fillText(state.water <= 0 ? 'EMPTY' : `${waterPct}%`, 418, 27);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(316, 36, 102, 16);
    ctx.fillStyle = state.water > 25 ? '#38bdf8' : '#f97316';
    ctx.fillRect(318, 38, Math.max(0, 98 * waterRatio), 12);
    ctx.strokeStyle = state.water <= 0 ? 'rgba(239, 68, 68, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.strokeRect(316, 36, 102, 16);

    // 5. Hull Lives
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('HULL', 440, 27);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < state.lives ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.arc(448 + i * 24, 44, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Level 1 guided starter prompt (non-blocking bottom pill)
    if (state.status === 'playing' && state.level === 1 && state.guide) {
      this.drawStarterGuide(ctx, width, state);
    }

    // Water resource warning banner when low or exhausted
    if (state.status === 'playing' && waterRatio <= 0.3) {
      this.drawWaterWarning(ctx, width, state.time, state.water <= 0);
    }

    ctx.restore();
  }

  drawWaterWarning(ctx, width, time, isEmpty) {
    const pulse = Math.floor(time * 6) % 2 === 0;
    const text = isEmpty
      ? 'WATER EXHAUSTED — COLLECT A HYDRANT!'
      : 'LOW WATER — CONSERVE SPRAY!';
    const bg = isEmpty
      ? (pulse ? 'rgba(185, 28, 28, 0.92)' : 'rgba(127, 29, 29, 0.92)')
      : 'rgba(180, 83, 9, 0.88)';
    const border = isEmpty ? '#fca5a5' : '#fcd34d';

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(width / 2 - 155, 84, 310, 22, 6);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#fef2f2';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, 99);
    ctx.textAlign = 'left';
  }

  drawStarterGuide(ctx, width, state) {
    let text = null;
    if (!state.guide.moved) {
      text = 'STEP 1: Use Arrow Keys or WASD to move on the road';
    } else if (!state.guide.sprayed) {
      text = 'STEP 2: Hold SPACE to spray water from the cannon';
    } else if (!state.guide.extinguished) {
      text = 'STEP 3: Aim water at the FIRE! target to extinguish it';
    } else if (state.guide.bannerTimer > 0) {
      text = `GREAT! Extinguish ${state.levelTargetFires - state.levelFires} more fire(s) to clear Level 1`;
    }

    if (!text) return;

    const boxW = width - 48;
    const boxX = 24;
    const boxY = LOGICAL_HEIGHT - 44;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, 30, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, width / 2, boxY + 19);
    ctx.textAlign = 'left';
  }

  drawHudStarIcon(ctx, x, y) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHudFlameIcon(ctx, x, y) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.quadraticCurveTo(x + 5, y, x + 3, y + 4);
    ctx.quadraticCurveTo(x, y + 6, x - 3, y + 4);
    ctx.quadraticCurveTo(x - 5, y, x, y - 5);
    ctx.fill();
  }

  drawHudClockIcon(ctx, x, y, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 2.5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 2, y + 1);
    ctx.stroke();
  }

  drawHudDropIcon(ctx, x, y) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(x, y - 5);
    ctx.quadraticCurveTo(x + 4.5, y + 1, x, y + 5);
    ctx.quadraticCurveTo(x - 4.5, y + 1, x, y - 5);
    ctx.fill();
  }
}

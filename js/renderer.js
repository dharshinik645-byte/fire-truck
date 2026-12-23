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
    // 2. Environment layer (road, sidewalks, city blocks, trees)
    this.renderEnvironmentLayer(ctx, width, height, state.roadOffset);
    // 3. Objects layer (obstacles, fire targets, water hydrants)
    this.renderObjectsLayer(ctx, state.entities, state.time);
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

  renderEnvironmentLayer(ctx, width, height, roadOffset) {
    // Sidewalks
    ctx.fillStyle = '#475569';
    ctx.fillRect(54, 0, 16, height);
    ctx.fillRect(width - 70, 0, 16, height);

    // Asphalt road
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(70, 0, width - 140, height);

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

    // Scrolling city buildings & trees along shoulders
    const propPeriod = 180;
    const propOffset = roadOffset % propPeriod;
    for (let y = -propPeriod + propOffset; y < height + propPeriod; y += propPeriod) {
      this.drawCityBlock(ctx, 6, y, 42, 68, '#334155', '#475569');
      this.drawTree(ctx, 27, y + 108);
      this.drawCityBlock(ctx, width - 48, y + 60, 42, 72, '#1e293b', '#334155');
      this.drawTree(ctx, width - 27, y + 158);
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

  renderObjectsLayer(ctx, entities, time) {
    for (const ent of entities) {
      if (ent.kind === 'fire') {
        this.drawFireTarget(ctx, ent, time);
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

    // Active fire emergency target: pulsing ring + animated flame + indicator
    const pulse = 0.85 + Math.sin(time * 10 + ent.animOffset) * 0.15;
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 2, 26 * pulse, 0, Math.PI * 2);
    ctx.stroke();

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
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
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

    // Top HUD bar background
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(10, 10, width - 20, 66);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10, 10, width - 20, 66);

    // Score & Level Objective Progress
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('SCORE', 22, 27);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 19px "Segoe UI", sans-serif';
    ctx.fillText(Math.floor(state.score).toString(), 22, 49);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText(`LVL ${state.level} (${state.levelFires}/${state.levelTargetFires})`, 22, 65);

    // Countdown Timer
    const secs = Math.ceil(state.timeRemaining);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('TIME', 124, 27);
    ctx.fillStyle = secs <= 8 ? '#ef4444' : secs <= 15 ? '#f59e0b' : '#f8fafc';
    ctx.font = '900 19px "Segoe UI", sans-serif';
    ctx.fillText(`${secs}s`, 124, 49);

    // Speed
    const mph = Math.round(state.speed * 0.16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('SPEED', 194, 27);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.fillText(`${mph} MPH`, 194, 49);

    // Water tank bar & remaining capacity readout
    const maxWater = state.maxWater || 100;
    const waterRatio = Math.max(0, Math.min(1, state.water / maxWater));
    const waterPct = Math.ceil(waterRatio * 100);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('WATER', 288, 27);

    ctx.textAlign = 'right';
    ctx.fillStyle = state.water <= 0 ? '#ef4444' : state.water <= 25 ? '#f97316' : '#38bdf8';
    ctx.fillText(state.water <= 0 ? 'EMPTY' : `${waterPct}%`, 400, 27);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(288, 35, 112, 16);
    ctx.fillStyle = state.water > 25 ? '#38bdf8' : '#f97316';
    ctx.fillRect(290, 37, Math.max(0, 108 * waterRatio), 12);
    ctx.strokeStyle = state.water <= 0 ? 'rgba(239, 68, 68, 0.7)' : 'rgba(148, 163, 184, 0.35)';
    ctx.strokeRect(288, 35, 112, 16);

    // Lives
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 10px "Segoe UI", sans-serif';
    ctx.fillText('HULL', 422, 27);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < state.lives ? '#ef4444' : '#334155';
      ctx.beginPath();
      ctx.arc(432 + i * 26, 44, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

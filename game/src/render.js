// All drawing: the track and its scenery, the cars, the HUD, the menus and
// the results panel. One canvas, one camera that follows the player (or
// pulls back to show the whole circuit on the title screen), no images: every
// sprite is drawn in code.

import { CAR_LENGTH, CAR_WIDTH, CARS, KMH_PER_UNIT, TOTAL_LAPS, TRACKS } from './config.js';
import { clamp, formatTime } from './random.js';
import {
  SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE,
  speedKmh,
} from './world.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;
  let camera = { x: 0, y: 0, zoom: 1 };

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function fitCamera(world, screen) {
    const track = world.track;
    if (screen === SCREEN_TITLE || world.overview) {
      const bw = track.bounds.maxX - track.bounds.minX;
      const bh = track.bounds.maxY - track.bounds.minY;
      const zoom = Math.min(width / bw, (height - 150) / bh) * 0.96;
      camera = {
        x: (track.bounds.minX + track.bounds.maxX) / 2,
        y: (track.bounds.minY + track.bounds.maxY) / 2 + 40,
        zoom,
      };
      return;
    }
    const player = world.player;
    const targetZoom = 0.72;
    const tx = player.x + Math.cos(player.angle) * 120;
    const ty = player.y + Math.sin(player.angle) * 120;
    // Snap when the camera is far from its target (first frame of a race,
    // or a screenshot scene that only paints twice) instead of lerping
    // across the whole map.
    if (Math.hypot(tx - camera.x, ty - camera.y) > 400 || Math.abs(targetZoom - camera.zoom) > 0.3) {
      camera.x = tx;
      camera.y = ty;
      camera.zoom = targetZoom;
    } else {
      camera.x += (tx - camera.x) * 0.12;
      camera.y += (ty - camera.y) * 0.12;
      camera.zoom += (targetZoom - camera.zoom) * 0.08;
    }
  }

  function worldToScreen(x, y) {
    return {
      x: (x - camera.x) * camera.zoom + width / 2,
      y: (y - camera.y) * camera.zoom + height / 2,
    };
  }

  function drawGround(world) {
    const def = world.track.def;
    ctx.fillStyle = def.ground;
    ctx.fillRect(0, 0, width, height);
    // Mow stripes on the ground, drawn in world space so they scroll.
    const topLeft = worldToScreen(world.track.bounds.minX, world.track.bounds.minY);
    const botRight = worldToScreen(world.track.bounds.maxX, world.track.bounds.maxY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(topLeft.x, topLeft.y, botRight.x - topLeft.x, botRight.y - topLeft.y);
    ctx.clip();
    ctx.fillStyle = def.groundDark;
    ctx.globalAlpha = 0.28;
    const stripe = 130;
    for (let x = world.track.bounds.minX - (world.track.bounds.minX % (stripe * 2)); x < world.track.bounds.maxX; x += stripe * 2) {
      const a = worldToScreen(x, world.track.bounds.minY);
      const b = worldToScreen(x + stripe, world.track.bounds.maxY);
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // Decor: pines, cacti or crates, kept off the road by the track module.
    for (const spot of world.track.decor) {
      const p = worldToScreen(spot.x, spot.y);
      if (p.x < -40 || p.x > width + 40 || p.y < -40 || p.y > height + 40) continue;
      drawDecor(def.decor, p.x, p.y, spot.size * camera.zoom, spot.kind);
    }
  }

  function drawDecor(kind, x, y, size, seed) {
    if (kind === 'cactus') {
      ctx.strokeStyle = '#3f7a3a';
      ctx.lineWidth = Math.max(2, size * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y + size / 2);
      ctx.lineTo(x, y - size / 2);
      ctx.moveTo(x, y - size * 0.1);
      ctx.lineTo(x - size * 0.35, y - size * 0.1);
      ctx.lineTo(x - size * 0.35, y - size * 0.35);
      ctx.moveTo(x, y + size * 0.05);
      ctx.lineTo(x + size * 0.35, y + size * 0.05);
      ctx.lineTo(x + size * 0.35, y - size * 0.2);
      ctx.stroke();
    } else if (kind === 'crates') {
      ctx.fillStyle = seed > 0.5 ? '#8a6d3b' : '#6b7a8a';
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - size / 2, y - size / 2, size, size);
      ctx.beginPath();
      ctx.moveTo(x - size / 2, y - size / 2);
      ctx.lineTo(x + size / 2, y + size / 2);
      ctx.moveTo(x + size / 2, y - size / 2);
      ctx.lineTo(x - size / 2, y + size / 2);
      ctx.stroke();
    } else {
      // Pine: three stacked triangles, a trunk, a soft shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(x + size * 0.15, y + size * 0.45, size * 0.5, size * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4d2b';
      for (let i = 0; i < 3; i += 1) {
        const w = size * (0.55 - i * 0.14);
        const top = y - size * 0.55 + i * size * 0.28;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x - w, top + size * 0.42);
        ctx.lineTo(x + w, top + size * 0.42);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(x - size * 0.06, y + size * 0.3, size * 0.12, size * 0.25);
    }
  }

  /** The road ribbon: left edge forward, right edge back. */
  function traceRoad(track, halfWidth) {
    const left = [];
    const right = [];
    for (const s of track.samples) {
      const nx = -Math.sin(s.heading);
      const ny = Math.cos(s.heading);
      left.push([s.x + nx * halfWidth, s.y + ny * halfWidth]);
      right.push([s.x - nx * halfWidth, s.y - ny * halfWidth]);
    }
    return { left, right };
  }

  function drawTrack(world) {
    const track = world.track;
    const def = track.def;
    const ribbon = traceRoad(track, track.halfWidth);
    ctx.beginPath();
    ribbon.left.forEach(([x, y], i) => {
      const p = worldToScreen(x, y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    for (let i = ribbon.right.length - 1; i >= 0; i -= 1) {
      const p = worldToScreen(ribbon.right[i][0], ribbon.right[i][1]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = def.road;
    ctx.fill();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245,240,230,0.55)';
    ctx.lineWidth = Math.max(1, 3 * camera.zoom);
    ctx.setLineDash([26 * camera.zoom, 30 * camera.zoom]);
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const p = worldToScreen(s.x, s.y);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    // Curbs: alternating blocks along both edges.
    drawCurbs(track, ribbon, def);
    // Start/finish line: a chequered band across the road at distance 0.
    drawStartLine(world);
    // Boost pads: glowing chevrons on the straights.
    for (const pad of track.boostPads) {
      const mid = worldToScreen(track.samples[pad.index].x, track.samples[pad.index].y);
      const s = track.samples[pad.index];
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(s.heading);
      ctx.fillStyle = 'rgba(255,210,63,0.85)';
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.moveTo(-14 * camera.zoom + k * 0, -26 * camera.zoom);
        ctx.lineTo(10 * camera.zoom, 0);
        ctx.lineTo(-14 * camera.zoom, 26 * camera.zoom);
        ctx.lineTo(-2 * camera.zoom, 0);
        ctx.closePath();
        ctx.fill();
        ctx.translate(26 * camera.zoom, 0);
      }
      ctx.restore();
    }
  }

  function drawCurbs(track, ribbon, def) {
    ctx.lineWidth = Math.max(2, 7 * camera.zoom);
    for (let i = 0; i < ribbon.left.length; i += 14) {
      const a = ribbon.left[i];
      const b = ribbon.left[Math.min(i + 7, ribbon.left.length - 1)];
      const pa = worldToScreen(a[0], a[1]);
      const pb = worldToScreen(b[0], b[1]);
      ctx.strokeStyle = (Math.floor(i / 14) % 2 === 0) ? def.curbA : def.curbB;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      const c = ribbon.right[i];
      const d = ribbon.right[Math.min(i + 7, ribbon.right.length - 1)];
      const pc = worldToScreen(c[0], c[1]);
      const pd = worldToScreen(d[0], d[1]);
      ctx.beginPath();
      ctx.moveTo(pc.x, pc.y);
      ctx.lineTo(pd.x, pd.y);
      ctx.stroke();
    }
  }

  function drawStartLine(world) {
    const track = world.track;
    const s = track.samples[0];
    const nx = -Math.sin(s.heading);
    const ny = Math.cos(s.heading);
    const rows = 2;
    const cols = 8;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 12;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const lateral = -track.halfWidth + c * cellW + cellW / 2;
        const along = r * cellH - rows * cellH / 2;
        const x = s.x + Math.cos(s.heading) * along + nx * lateral;
        const y = s.y + Math.sin(s.heading) * along + ny * lateral;
        const p = worldToScreen(x, y);
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f0e6' : '#16161c';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(s.heading);
        ctx.fillRect((-cellW / 2) * camera.zoom, (-cellH / 2) * camera.zoom, cellW * camera.zoom + 1, cellH * camera.zoom + 1);
        ctx.restore();
      }
    }
  }

  function drawSkids(world) {
    ctx.strokeStyle = 'rgba(20,16,12,0.5)';
    ctx.lineWidth = Math.max(1, 4 * camera.zoom);
    ctx.lineCap = 'round';
    for (const skid of world.skids) {
      const p = worldToScreen(skid.x, skid.y);
      const dx = Math.cos(skid.angle) * 10 * camera.zoom;
      const dy = Math.sin(skid.angle) * 10 * camera.zoom;
      ctx.globalAlpha = clamp(skid.life / 5, 0, 0.8);
      ctx.beginPath();
      ctx.moveTo(p.x - dx, p.y - dy);
      ctx.lineTo(p.x + dx, p.y + dy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      const pos = worldToScreen(p.x, p.y);
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(1, p.size * camera.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(world, car) {
    const p = worldToScreen(car.x, car.y);
    const zoom = camera.zoom;
    const w = CAR_LENGTH * zoom;
    const h = CAR_WIDTH * zoom;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2 * zoom, 3 * zoom, w * 0.52, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: nose, flanks and tail in the livery colours.
    ctx.fillStyle = car.livery.dark;
    roundRect(-w / 2, -h / 2, w, h, h * 0.32);
    ctx.fill();
    ctx.fillStyle = car.livery.color;
    roundRect(-w / 2 + w * 0.1, -h / 2 + h * 0.08, w * 0.82, h * 0.84, h * 0.28);
    ctx.fill();
    // Nose stripe and number roundel.
    ctx.fillStyle = car.livery.light;
    ctx.fillRect(w * 0.28, -h * 0.16, w * 0.18, h * 0.32);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-w * 0.08, 0, h * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#16161c';
    ctx.font = `bold ${Math.max(8, h * 0.34)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.isPlayer ? '1' : String(car.position || 2), -w * 0.08, 1);
    // Cockpit and rear wing.
    ctx.fillStyle = '#101418';
    roundRect(-w * 0.02, -h * 0.3, w * 0.26, h * 0.6, h * 0.18);
    ctx.fill();
    ctx.fillStyle = car.livery.dark;
    ctx.fillRect(-w / 2 - w * 0.03, -h / 2 - h * 0.1, w * 0.07, h * 1.2);
    // Headlights when the track is dark.
    if (world.track.def.weather === 'rain' || world.track.def.sky === '#0a0e18') {
      ctx.fillStyle = 'rgba(255,240,180,0.85)';
      ctx.beginPath();
      ctx.arc(w / 2, -h * 0.26, h * 0.1, 0, Math.PI * 2);
      ctx.arc(w / 2, h * 0.26, h * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Player marker: a small chevron above the car so it never gets lost.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - (h / 2 + 14));
      ctx.lineTo(p.x - 8, p.y - (h / 2 + 24));
      ctx.lineTo(p.x + 8, p.y - (h / 2 + 24));
      ctx.closePath();
      ctx.fill();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawRain(world) {
    if (world.track.def.weather !== 'rain') return;
    ctx.strokeStyle = 'rgba(180,200,220,0.4)';
    ctx.lineWidth = 1;
    for (const drop of world.rain) {
      const sx = ((drop.x - camera.x) * camera.zoom + width / 2) % width;
      const sy = ((drop.y - camera.y) * camera.zoom + height / 2) % height;
      ctx.beginPath();
      ctx.moveTo(sx < 0 ? sx + width : sx, sy < 0 ? sy + height : sy);
      ctx.lineTo((sx < 0 ? sx + width : sx) - 4, (sy < 0 ? sy + height : sy) + drop.len);
      ctx.stroke();
    }
  }

  function drawMinimap(world) {
    const track = world.track;
    const mw = 190;
    const mh = 120;
    const mx = width - mw - 18;
    const my = height - mh - 18;
    const bw = track.bounds.maxX - track.bounds.minX;
    const bh = track.bounds.maxY - track.bounds.minY;
    const scale = Math.min(mw / bw, mh / bh);
    const ox = mx + (mw - bw * scale) / 2;
    const oy = my + (mh - bh * scale) / 2;
    ctx.fillStyle = 'rgba(10,10,16,0.6)';
    roundRect(mx - 6, my - 6, mw + 12, mh + 12, 8);
    ctx.fill();
    ctx.strokeStyle = '#f5f0e6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    track.samples.forEach((s, i) => {
      const x = ox + (s.x - track.bounds.minX) * scale;
      const y = oy + (s.y - track.bounds.minY) * scale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of world.cars) {
      const x = ox + (car.x - track.bounds.minX) * scale;
      const y = oy + (car.y - track.bounds.minY) * scale;
      ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.livery.color;
      ctx.beginPath();
      ctx.arc(x, y, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function panel(x, y, w, h, alpha = 0.82) {
    ctx.fillStyle = `rgba(12,12,20,${alpha})`;
    roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function text(str, x, y, size, color, align = 'left', bold = true) {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 'bold' : ''} ${size}px 'Segoe UI', system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawHud(world) {
    const player = world.player;
    const def = world.track.def;
    // Top-left: lap and position, big enough to read at a glance.
    panel(16, 14, 250, 84);
    text(`LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 32, 40, 26, '#ffffff');
    text(`P${player.position} / ${world.cars.length}`, 32, 74, 18, def.accent);
    text(world.track.def.name, 190, 40, 15, '#c8c8d0', 'left', false);
    text(`BEST ${formatTime(player.bestLap)}`, 190, 74, 13, '#9a9ab0', 'left', false);
    // Top-right: speed, the biggest number on screen.
    panel(width - 216, 14, 200, 84);
    text(`${speedKmh(player)}`, width - 96, 48, 44, '#ffffff', 'center');
    text('KM/H', width - 96, 82, 13, '#9a9ab0', 'center');
    // Top-centre: race clock and current lap time.
    panel(width / 2 - 130, 14, 260, 56);
    text(formatTime(world.raceTime), width / 2, 34, 22, '#ffffff', 'center');
    text(player.finished ? `LAST ${formatTime(player.lastLapTime)}` : `LAP ${formatTime(player.raceTime - player.lapStart)}`, width / 2, 58, 12, '#9a9ab0', 'center');
    // Right: the running order.
    panel(width - 216, 112, 200, 30 + world.positions.length * 24);
    text('RUNNING ORDER', width - 196, 128, 12, '#9a9ab0');
    world.positions.forEach((car, i) => {
      const y = 150 + i * 24;
      ctx.fillStyle = car.livery.color;
      ctx.beginPath();
      ctx.arc(width - 196, y, 6, 0, Math.PI * 2);
      ctx.fill();
      text(`${i + 1}. ${car.isPlayer ? 'YOU' : car.livery.name}`, width - 184, y, 14, car.isPlayer ? '#ffd23f' : '#ffffff');
    });
    // Centre flash message (LAP 2, FINAL LAP, …).
    if (world.messageTimer > 0) {
      ctx.globalAlpha = clamp(world.messageTimer, 0, 1);
      text(world.message, width / 2, height * 0.3, 44, '#ffffff', 'center');
      ctx.globalAlpha = 1;
    }
    // Bottom-left: controls reminder, out of the road's way.
    text('WASD / Arrows drive · P pause · R restart · M mute', 18, height - 20, 13, 'rgba(255,255,255,0.65)', 'left', false);
    drawMinimap(world);
  }

  function drawCountdown(world) {
    drawWorld(world, SCREEN_RACE);
    drawHud(world);
    const n = Math.ceil(world.countdown);
    ctx.fillStyle = 'rgba(8,8,14,0.35)';
    ctx.fillRect(0, 0, width, height);
    text(n > 0 ? String(n) : 'GO!', width / 2, height / 2 - 20, 120, n > 0 ? '#ffffff' : '#37d67a', 'center');
    text('Get ready…', width / 2, height / 2 + 70, 20, '#d8d8e0', 'center', false);
  }

  function drawTitle(world) {
    drawWorld(world, SCREEN_TITLE);
    ctx.fillStyle = 'rgba(8,8,14,0.45)';
    ctx.fillRect(0, 0, width, height);
    const cx = width / 2;
    text('EMBERLINE', cx, 92, 84, '#ffffff', 'center');
    text('GRAND PRIX', cx, 158, 84, world.track.def.accent, 'center');
    text('Three circuits. Three cars. One champion.', cx, 212, 20, '#e8e8f0', 'center', false);
    // Track picker.
    const tw = 300;
    const gap = 24;
    const totalW = TRACKS.length * tw + (TRACKS.length - 1) * gap;
    let x = cx - totalW / 2;
    TRACKS.forEach((t, i) => {
      const selected = i === world.trackIndex;
      panel(x, 250, tw, 96, selected ? 0.92 : 0.6);
      if (selected) {
        ctx.strokeStyle = t.accent;
        ctx.lineWidth = 3;
        roundRect(x, 250, tw, 96, 12);
        ctx.stroke();
      }
      text(t.name, x + 18, 278, 19, '#ffffff');
      text(t.tag, x + 18, 306, 13, '#c8c8d0', 'left', false);
      text(`DIFFICULTY ${'★'.repeat(t.difficulty)}${'☆'.repeat(3 - t.difficulty)}`, x + 18, 330, 13, t.accent, 'left', false);
      x += tw + gap;
    });
    text('← → choose circuit', cx, 372, 14, '#9a9ab0', 'center', false);
    // Car picker.
    const cw = 300;
    const totalC = CARS.length * cw + (CARS.length - 1) * gap;
    let cx2 = cx - totalC / 2;
    CARS.forEach((c, i) => {
      const selected = i === world.carIndex;
      panel(cx2, 400, cw, 96, selected ? 0.92 : 0.6);
      if (selected) {
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 3;
        roundRect(cx2, 400, cw, 96, 12);
        ctx.stroke();
      }
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(cx2 + 30, 448, 16, 0, Math.PI * 2);
      ctx.fill();
      text(c.name, cx2 + 56, 436, 19, '#ffffff');
      text(c.tag, cx2 + 56, 464, 13, '#c8c8d0', 'left', false);
      text(`TOP ${Math.round(c.topSpeed * KMH_PER_UNIT)} KM/H · GRIP ${c.grip.toFixed(1)}`, cx2 + 18, 484, 12, '#9a9ab0', 'left', false);
      cx2 += cw + gap;
    });
    text('1 / 2 / 3 choose car', cx, 522, 14, '#9a9ab0', 'center', false);
    // Start prompt.
    const pulse = 0.75 + Math.sin(performance.now() / 300) * 0.25;
    ctx.globalAlpha = pulse;
    text('PRESS ENTER OR CLICK TO RACE', cx, height - 84, 26, '#ffd23f', 'center');
    ctx.globalAlpha = 1;
    text('3 laps · 5 cars · boost pads on the straights · best lap saved', cx, height - 48, 14, '#c8c8d0', 'center', false);
  }

  function drawPaused(world) {
    drawWorld(world, SCREEN_RACE);
    drawHud(world);
    ctx.fillStyle = 'rgba(8,8,14,0.55)';
    ctx.fillRect(0, 0, width, height);
    panel(width / 2 - 220, height / 2 - 110, 440, 220);
    text('PAUSED', width / 2, height / 2 - 62, 44, '#ffffff', 'center');
    text('P or Esc to resume · R to restart · T for title', width / 2, height / 2 - 8, 15, '#c8c8d0', 'center', false);
    text(`${world.track.def.name} · LAP ${Math.min(world.player.lap, TOTAL_LAPS)}/${TOTAL_LAPS} · P${world.player.position}`, width / 2, height / 2 + 34, 15, world.track.def.accent, 'center', false);
    text(`BEST LAP ${formatTime(world.player.bestLap)}`, width / 2, height / 2 + 66, 14, '#9a9ab0', 'center', false);
  }

  function drawResults(world) {
    drawWorld(world, SCREEN_RACE);
    ctx.fillStyle = 'rgba(8,8,14,0.55)';
    ctx.fillRect(0, 0, width, height);
    const res = world.results;
    const cx = width / 2;
    panel(cx - 330, 90, 660, 116);
    const title = res.position === 1 ? '🏆 YOU WIN THE GRAND PRIX!' : `P${res.position} — RACE COMPLETE`;
    text(title, cx, 130, 34, res.position === 1 ? '#ffd23f' : '#ffffff', 'center');
    text(`${world.track.def.name} · ${world.player.def.name} · ${formatTime(res.raceTime)}`, cx, 172, 16, '#c8c8d0', 'center', false);
    panel(cx - 330, 222, 660, 46 + res.rows.length * 34);
    text('FINAL STANDINGS', cx - 306, 246, 13, '#9a9ab0');
    res.rows.forEach((row, i) => {
      const y = 274 + i * 34;
      ctx.fillStyle = row.color;
      ctx.beginPath();
      ctx.arc(cx - 306, y, 7, 0, Math.PI * 2);
      ctx.fill();
      text(`${i + 1}. ${row.name}`, cx - 292, y, 16, row.isPlayer ? '#ffd23f' : '#ffffff');
      text(row.finished ? formatTime(row.time) : 'DNF', cx + 306, y, 16, '#c8c8d0', 'right');
    });
    const listY = 222 + 46 + res.rows.length * 34 + 24;
    panel(cx - 330, listY, 660, 130);
    text('YOUR LAPS', cx - 306, listY + 24, 13, '#9a9ab0');
    res.lapTimes.forEach((t, i) => {
      text(`LAP ${i + 1}`, cx - 306, listY + 52 + i * 26, 15, '#ffffff');
      text(formatTime(t), cx - 140, listY + 52 + i * 26, 15, t === res.bestLap ? '#37d67a' : '#c8c8d0');
    });
    text(`BEST LAP ${formatTime(res.bestLap)}`, cx + 60, listY + 52, 15, '#37d67a');
    text(`RACE TIME ${formatTime(res.raceTime)}`, cx + 60, listY + 80, 15, '#ffffff');
    const pulse = 0.75 + Math.sin(performance.now() / 300) * 0.25;
    ctx.globalAlpha = pulse;
    text('ENTER — race again · T — title screen', cx, height - 60, 20, '#ffd23f', 'center');
    ctx.globalAlpha = 1;
  }

  function drawWorld(world, screen) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGround(world);
    drawTrack(world);
    drawSkids(world);
    drawParticles(world);
    const cars = [...world.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of cars) drawCar(world, car);
    drawRain(world);
    void screen;
  }

  return {
    draw(world, screen, best) {
      resize();
      fitCamera(world, screen);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (screen === SCREEN_TITLE) drawTitle(world);
      else if (screen === SCREEN_COUNTDOWN) drawCountdown(world);
      else if (screen === SCREEN_RACE) {
        drawWorld(world, screen);
        drawHud(world);
      } else if (screen === SCREEN_PAUSED) drawPaused(world);
      else if (screen === SCREEN_RESULTS) drawResults(world);
      void best;
    },
    get size() {
      return { width, height };
    },
  };
}

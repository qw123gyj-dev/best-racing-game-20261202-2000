// Rival drivers: each one chases a point on the centreline ahead of it,
// brakes for the corner it can see coming, and keeps its own racing line.
// A rubber band keeps the field close: a rival a long way behind the player
// gets a little extra pace, one a long way ahead a little less.

import { clamp } from './random.js';
import { angleDelta } from './random.js';

/** Per-rival state: its line offset, its nerve (how late it brakes), its skill. */
export function makeRivalDriver(random, skill) {
  return {
    lineOffset: random.range(-34, 34),
    nerve: random.range(0.85, 1.15),
    skill: skill ?? random.range(0.88, 1.0),
    wobble: random.range(0, Math.PI * 2),
    stuckTimer: 0,
    lastProgress: 0,
  };
}

/** The drive input for one rival this step. */
export function driveRival(track, car, rivals, player, dt) {
  const ai = car.ai;
  const s = track.samples[car.sampleIndex];
  // Look ahead: further when fast, so braking starts before the corner.
  const lookAhead = 90 + Math.abs(car.speed) * 0.55;
  const aheadIndex = (car.sampleIndex + Math.round(lookAhead / 4)) % track.samples.length;
  const ahead = track.samples[aheadIndex];
  // The corner ahead: the sharpest turn in the next stretch sets the speed.
  let worstCurve = 0;
  for (let k = 0; k < 26; k += 1) {
    const c = Math.abs(track.samples[(car.sampleIndex + k * 2) % track.samples.length].curve);
    if (c > worstCurve) worstCurve = c;
  }
  const cornerSpeed = 620 - Math.min(340, worstCurve * 900);
  // Rubber band: pace relative to the player, capped so it never feels fake.
  let gap = 0;
  if (player && !player.finished) gap = player.totalProgress - car.totalProgress;
  const band = clamp(gap / 1200, -1, 1) * 0.12;
  const targetSpeed = cornerSpeed * ai.skill * ai.nerve * (1 + band);

  // Steer toward a point on the racing line ahead, with a little wander.
  const wobble = Math.sin(car.raceTime * 0.7 + ai.wobble) * 8;
  const tx = ahead.x - Math.sin(ahead.heading) * (ai.lineOffset + wobble);
  const ty = ahead.y + Math.cos(ahead.heading) * (ai.lineOffset + wobble);
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDelta(car.angle, wantAngle) * 2.2, -1, 1);

  // Avoid the car directly ahead: ease off and drift to the other side.
  let throttle = car.speed < targetSpeed ? 1 : 0;
  for (const other of rivals) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const aheadDist = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const sideDist = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
    if (aheadDist > 0 && aheadDist < 90 && Math.abs(sideDist) < 44) {
      if (car.speed > other.speed + 20) throttle = 0.25;
      ai.lineOffset = clamp(sideDist > 0 ? -38 : 38, -40, 40);
    }
  }

  // Stuck detection: if the car barely moved for 2 s, reverse out of trouble.
  if (Math.abs(car.totalProgress - ai.lastProgress) < 4 * dt * 60) {
    ai.stuckTimer += dt;
  } else {
    ai.stuckTimer = 0;
  }
  ai.lastProgress = car.totalProgress;
  if (ai.stuckTimer > 2) {
    ai.stuckTimer = 0;
    return { throttle: -1, steer: -steer };
  }
  void s;
  return { throttle, steer };
}

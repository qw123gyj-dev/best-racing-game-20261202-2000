// Car physics: a simple arcade bicycle model with drift. A car has a heading
// and a velocity split into forward speed and lateral slide; steering bites
// harder the faster the car goes, the tail steps out under hard steering at
// speed (a drift you can see in skid marks), and grass drags the car down.
//
// Nothing here touches the DOM: the world owns the cars, this module only
// moves one of them a fixed step.

import { CAR_LENGTH, CAR_WIDTH } from './config.js';
import { angleDelta, clamp } from './random.js';
import { nearestSample, progressAlong } from './track.js';

/** A fresh car on the grid: `lane` offsets it sideways from the centreline. */
export function makeCar(track, carDef, livery, lane, isPlayer) {
  const pose = startPoseFor(track, lane);
  return {
    def: carDef,
    livery,
    isPlayer: !!isPlayer,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    speed: 0,
    slide: 0,
    steer: 0,
    lap: 1,
    progress: 0,
    totalProgress: 0,
    sampleIndex: 0,
    offroad: false,
    drifting: false,
    boostTimer: 0,
    boostCooldown: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    bestLap: 0,
    lastLapTime: 0,
    skid: 0,
    bump: 0,
    raceTime: 0,
    ai: null,
  };
}

function startPoseFor(track, lane) {
  const s = track.samples[0];
  const back = -46 * lane.row;
  const alongX = Math.cos(s.heading) * back;
  const alongY = Math.sin(s.heading) * back;
  const nx = -Math.sin(s.heading);
  const ny = Math.cos(s.heading);
  return {
    x: s.x + alongX + nx * lane.side,
    y: s.y + alongY + ny * lane.side,
    angle: s.heading,
  };
}

export const GRID_LANES = [
  { row: 0, side: -30 }, { row: 0, side: 30 },
  { row: 1, side: -30 }, { row: 1, side: 30 },
  { row: 2, side: 0 },
];

/**
 * Advance one car a fixed step. `drive` is { throttle: -1..1, steer: -1..1 }
 * (throttle 1 = full gas, -1 = brake/reverse). Returns event flags.
 */
export function stepCar(track, car, drive, dt) {
  const def = car.def;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.offroad = Math.abs(near.lateral) > track.halfWidth - 6;

  // Steering: the wheel turns toward the input, faster at low speed.
  const steerTarget = drive.steer;
  const steerRate = 6.5;
  car.steer += clamp(steerTarget - car.steer, -steerRate * dt, steerRate * dt);

  // Forward speed: gas, brake, reverse, drag, grass drag, boost.
  const grip = car.offroad ? def.offroadGrip : 1;
  const topSpeed = def.topSpeed * (car.boostTimer > 0 ? 1.35 : 1);
  if (drive.throttle > 0) {
    car.speed += def.accel * grip * drive.throttle * dt;
  } else if (drive.throttle < 0) {
    if (car.speed > 12) car.speed -= def.brake * -drive.throttle * dt;
    else car.speed += def.accel * 0.45 * drive.throttle * dt;
  }
  const drag = car.offroad ? 0.9 : 0.22;
  car.speed -= car.speed * drag * dt;
  if (car.speed > topSpeed) car.speed = Math.max(topSpeed, car.speed - 500 * dt);
  if (car.speed < -140) car.speed = -140;
  if (Math.abs(car.speed) < 2 && drive.throttle === 0) car.speed = 0;

  // Heading follows the steering; grip pulls the slide back to zero.
  const speedFactor = clamp(Math.abs(car.speed) / 220, 0, 1);
  const turnRate = car.steer * def.grip * speedFactor * (car.speed >= 0 ? 1 : -1);
  car.angle += turnRate * dt;
  // A hard steer at speed breaks the tail loose: slide grows, grip falls.
  const steerHard = Math.abs(car.steer) > 0.75 && Math.abs(car.speed) > 300;
  car.drifting = steerHard && !car.offroad;
  if (car.drifting) {
    car.slide += car.steer * 260 * dt;
    car.slide = clamp(car.slide, -170, 170);
    car.speed -= Math.abs(car.slide) * 0.35 * dt;
  } else {
    car.slide -= car.slide * Math.min(1, def.grip * 2.2 * dt);
    if (Math.abs(car.slide) < 1) car.slide = 0;
  }
  if (car.offroad) car.slide -= car.slide * Math.min(1, 4 * dt);

  // Move: forward along the heading plus the sideways slide.
  const vx = Math.cos(car.angle) * car.speed - Math.sin(car.angle) * car.slide;
  const vy = Math.sin(car.angle) * car.speed + Math.cos(car.angle) * car.slide;
  car.x += vx * dt;
  car.y += vy * dt;
  car.raceTime += dt;
  if (car.boostTimer > 0) car.boostTimer -= dt;
  if (car.boostCooldown > 0) car.boostCooldown -= dt;
  if (car.bump > 0) car.bump -= dt;

  // Lap progress: the centreline distance, unwrapped across the start line.
  const prog = progressAlong(track, car.x, car.y, car.sampleIndex);
  const delta = prog.progress - car.progress;
  let wrapped = delta;
  if (wrapped > track.length / 2) wrapped -= track.length;
  if (wrapped < -track.length / 2) wrapped += track.length;
  car.progress = prog.progress;
  car.totalProgress += wrapped;
  return { near };
}

/** Push two overlapping cars apart and trade a little speed: a bump, not a wall. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = CAR_LENGTH * 0.72;
  if (dist >= minDist || dist === 0) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const rel = (b.speed - a.speed) * 0.25;
  a.speed += rel;
  b.speed -= rel;
  a.bump = 0.25;
  b.bump = 0.25;
  return true;
}

/** True when the car sits on a boost pad and may take the boost. */
export function checkBoostPad(track, car) {
  if (car.boostCooldown > 0 || car.boostTimer > 0) return false;
  for (const pad of track.boostPads) {
    let d = car.progress - pad.dist;
    if (d < 0) d += track.length;
    if (d < pad.length && Math.abs(nearestSample(track, car.x, car.y, car.sampleIndex).lateral) < track.halfWidth) {
      car.boostTimer = 1.1;
      car.boostCooldown = 2.5;
      car.speed += 240;
      return true;
    }
  }
  return false;
}

/** Signed angle from the car's heading to the centreline's heading: how lost it is. */
export function headingError(track, car) {
  const s = track.samples[car.sampleIndex];
  return angleDelta(car.angle, s.heading);
}

export { CAR_LENGTH, CAR_WIDTH };

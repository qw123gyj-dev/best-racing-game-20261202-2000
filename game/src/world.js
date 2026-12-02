// The race itself: screens (title, countdown, racing, paused, results),
// the field of cars, lap counting, timing, positions, particles and skid
// marks. The renderer only paints this state; it never changes it.

import {
  BOOST_PAD_LENGTH, CARS, KMH_PER_UNIT, RIVAL_COUNT,
  RIVAL_LIVERIES, STEP, TOTAL_LAPS, TRACKS,
} from './config.js';
import { buildTrack, progressAlong } from './track.js';
import { GRID_LANES, checkBoostPad, collideCars, makeCar, stepCar } from './physics.js';
import { driveRival, makeRivalDriver } from './ai.js';
import { clamp, createRandom, formatTime } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export const EVENT_NONE = 0;
export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;
export const EVENT_BOOST = 8;

const COUNTDOWN_SECONDS = 3;

/**
 * A fresh race on `trackIndex` with the player's car `carIndex`, seeded so
 * a screenshot scene replays exactly.
 */
export function createWorld(seed) {
  const random = createRandom(seed);
  const world = {
    seed,
    random,
    trackIndex: 0,
    carIndex: 0,
    track: null,
    cars: [],
    player: null,
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    countdownShown: 4,
    raceTime: 0,
    positions: [],
    particles: [],
    skids: [],
    rain: [],
    results: null,
    bestOverall: 0,
    message: '',
    messageTimer: 0,
    overview: false,
  };
  world.track = buildTrack(TRACKS[0]);
  buildField(world);
  initRain(world);
  return world;
}

function buildField(world) {
  world.cars = [];
  const playerDef = CARS[world.carIndex];
  const player = makeCar(world.track, playerDef, playerDef, GRID_LANES[0], true);
  player.ai = null;
  world.player = player;
  world.cars.push(player);
  const rivalDefs = [CARS[1], CARS[2], CARS[0], CARS[1]];
  for (let i = 0; i < RIVAL_COUNT; i += 1) {
    const def = rivalDefs[i % rivalDefs.length];
    const livery = RIVAL_LIVERIES[i % RIVAL_LIVERIES.length];
    const rival = makeCar(world.track, def, livery, GRID_LANES[i + 1], false);
    rival.ai = makeRivalDriver(world.random, 0.86 + i * 0.03);
    world.cars.push(rival);
  }
  updatePositions(world);
}

/** Pick a track and rebuild the field on it. */
export function selectTrack(world, index) {
  world.trackIndex = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
  world.track = buildTrack(TRACKS[world.trackIndex]);
  buildField(world);
  initRain(world);
}

/** Pick the player's car and rebuild the field with it. */
export function selectCar(world, index) {
  world.carIndex = ((index % CARS.length) + CARS.length) % CARS.length;
  buildField(world);
}

function initRain(world) {
  world.rain = [];
  if (world.track.def.weather !== 'rain') return;
  for (let i = 0; i < 130; i += 1) {
    world.rain.push({
      x: world.random.range(0, 1400),
      y: world.random.range(0, 900),
      speed: world.random.range(700, 1100),
      len: world.random.range(10, 22),
    });
  }
}

/** Reset the field to the grid and start the countdown. */
export function startRace(world) {
  buildField(world);
  world.screen = SCREEN_COUNTDOWN;
  world.countdown = COUNTDOWN_SECONDS;
  world.countdownShown = 4;
  world.raceTime = 0;
  world.results = null;
  world.particles = [];
  world.skids = [];
  world.message = '';
  world.messageTimer = 0;
}

/** Back to the title screen (keeps the chosen track and car). */
export function toTitle(world) {
  world.screen = SCREEN_TITLE;
  buildField(world);
  world.particles = [];
  world.skids = [];
}

/** 1st..5th by total progress; the player is always cars[0]. */
export function updatePositions(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  world.positions = order;
  for (let i = 0; i < order.length; i += 1) order[i].position = i + 1;
}

/** Advance the race one fixed step. `drive` is the player's input. */
export function updateWorld(world, drive, dt) {
  let events = EVENT_NONE;
  if (world.screen === SCREEN_COUNTDOWN) {
    world.countdown -= dt;
    if (world.countdown <= 0) {
      world.screen = SCREEN_RACE;
      for (const car of world.cars) car.lapStart = 0;
    }
    return EVENT_NONE;
  }
  if (world.screen !== SCREEN_RACE) return EVENT_NONE;

  world.raceTime += dt;
  const player = world.player;
  for (const car of world.cars) {
    if (car.finished) continue;
    const input = car.isPlayer ? drive : driveRival(world.track, car, world.cars, player, dt);
    stepCar(world.track, car, input, dt);
    // Lap bookkeeping: a lap completes each time total progress passes a
    // multiple of the track length after the start line.
    const lapNow = Math.floor(car.totalProgress / world.track.length) + 1;
    if (lapNow > car.lap && car.lap <= TOTAL_LAPS) {
      const lapTime = car.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      car.lastLapTime = lapTime;
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = car.raceTime;
      car.lap = Math.min(lapNow, TOTAL_LAPS + 1);
      if (car.isPlayer) {
        events |= EVENT_LAP;
        if (car.lap <= TOTAL_LAPS) {
          world.message = `LAP ${car.lap} / ${TOTAL_LAPS}`;
          world.messageTimer = 1.6;
        }
      }
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = car.raceTime;
        if (car.isPlayer) events |= EVENT_FINISH;
      }
    }
    if (checkBoostPad(world.track, car)) {
      if (car.isPlayer) events |= EVENT_BOOST;
      spawnBoostSparks(world, car);
    }
    if (car.drifting) {
      addSkid(world, car);
      spawnDust(world, car, 1);
    } else if (car.offroad && Math.abs(car.speed) > 120) {
      spawnDust(world, car, 2);
    }
  }
  // Car-to-car bumps.
  for (let i = 0; i < world.cars.length; i += 1) {
    for (let j = i + 1; j < world.cars.length; j += 1) {
      if (collideCars(world.cars[i], world.cars[j])) {
        if (world.cars[i].isPlayer || world.cars[j].isPlayer) events |= EVENT_BUMP;
        spawnBumpSparks(world, world.cars[i], world.cars[j]);
      }
    }
  }
  updatePositions(world);
  updateParticles(world, dt);
  updateRain(world, dt);
  if (world.messageTimer > 0) world.messageTimer -= dt;

  // The player finished: keep racing until the last rival finishes or 20 s
  // pass, then show the results.
  if (player.finished && !world.results) {
    const allDone = world.cars.every((c) => c.finished);
    if (allDone || world.raceTime - player.finishTime > 20) {
      finishRace(world);
    }
  }
  return events;
}

function finishRace(world) {
  const player = world.player;
  const order = world.positions;
  world.results = {
    position: player.position,
    total: world.cars.length,
    raceTime: player.finishTime,
    lapTimes: [...player.lapTimes],
    bestLap: player.bestLap,
    rows: order.map((car) => ({
      name: car.isPlayer ? `${car.def.name} (YOU)` : `${car.livery.name} · ${car.def.name}`,
      color: car.livery.color,
      time: car.finished ? car.finishTime : 0,
      finished: car.finished,
      isPlayer: car.isPlayer,
    })),
  };
  world.screen = SCREEN_RESULTS;
}

function addSkid(world, car) {
  const backX = car.x - Math.cos(car.angle) * 16;
  const backY = car.y - Math.sin(car.angle) * 16;
  const nx = -Math.sin(car.angle);
  const ny = Math.cos(car.angle);
  world.skids.push({ x: backX + nx * 9, y: backY + ny * 9, life: 5, angle: car.angle });
  world.skids.push({ x: backX - nx * 9, y: backY - ny * 9, life: 5, angle: car.angle });
  if (world.skids.length > 420) world.skids.splice(0, world.skids.length - 420);
}

function spawnDust(world, car, count) {
  for (let i = 0; i < count; i += 1) {
    world.particles.push({
      x: car.x - Math.cos(car.angle) * 18 + world.random.range(-8, 8),
      y: car.y - Math.sin(car.angle) * 18 + world.random.range(-8, 8),
      vx: world.random.range(-30, 30),
      vy: world.random.range(-30, 30),
      life: 0.7,
      maxLife: 0.7,
      size: world.random.range(4, 9),
      color: car.offroad ? '#b59a6a' : '#888888',
    });
  }
}

function spawnBoostSparks(world, car) {
  for (let i = 0; i < 14; i += 1) {
    world.particles.push({
      x: car.x + world.random.range(-14, 14),
      y: car.y + world.random.range(-14, 14),
      vx: -Math.cos(car.angle) * world.random.range(60, 160),
      vy: -Math.sin(car.angle) * world.random.range(60, 160),
      life: 0.5,
      maxLife: 0.5,
      size: world.random.range(2, 5),
      color: '#ffd23f',
    });
  }
}

function spawnBumpSparks(world, a, b) {
  const x = (a.x + b.x) / 2;
  const y = (a.y + b.y) / 2;
  for (let i = 0; i < 8; i += 1) {
    world.particles.push({
      x, y,
      vx: world.random.range(-120, 120),
      vy: world.random.range(-120, 120),
      life: 0.35,
      maxLife: 0.35,
      size: world.random.range(2, 4),
      color: '#ffffff',
    });
  }
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const s of world.skids) s.life -= dt;
  world.skids = world.skids.filter((s) => s.life > 0);
}

function updateRain(world, dt) {
  if (world.track.def.weather !== 'rain') return;
  for (const drop of world.rain) {
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * 0.18 * dt;
    if (drop.y > 950) {
      drop.y = -20;
      drop.x = world.random.range(0, 1500);
    }
  }
}

/** Speed in km/h for the HUD. */
export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * KMH_PER_UNIT);
}

export { formatTime };

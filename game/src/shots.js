// Screenshot scenes: each one stages the real race into a fixed, readable
// frame by playing the actual rules forward with a seeded autopilot, then
// returns which screen to draw over it. The title scene shows the whole
// circuit with the field on the grid, the race scene a mid-race fight, the
// duel scene a close battle on the twisty track, and the finish scene the
// results panel of a won race.

import { STEP } from './config.js';
import {
  SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, selectCar, selectTrack,
  startRace, updateWorld,
} from './world.js';

const RACE_SECONDS = 18;
const DUEL_SECONDS = 22;
const FINISH_LIMIT = 600;

/** Steer the player like a decent driver: aim at the racing line ahead. */
function autopilot(world) {
  const player = world.player;
  const track = world.track;
  const look = Math.round((70 + Math.abs(player.speed) * 0.5) / 4);
  const ahead = track.samples[(player.sampleIndex + look) % track.samples.length];
  const want = Math.atan2(ahead.y - player.y, ahead.x - player.x);
  let d = want - player.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, d * 2.4));
  // Brake for a sharp corner ahead when carrying speed.
  let worst = 0;
  for (let k = 0; k < 24; k += 1) {
    worst = Math.max(worst, Math.abs(track.samples[(player.sampleIndex + k * 2) % track.samples.length].curve));
  }
  const throttle = worst > 0.16 && Math.abs(player.speed) > 330 ? 0 : 1;
  return { throttle, steer };
}

function runSeconds(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    updateWorld(world, autopilot(world), STEP);
    if (world.screen === SCREEN_RESULTS) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: title, race, duel, finish (any other name is title).
 */
export function stageShot(name, world) {
  if (name === 'race') {
    selectTrack(world, 0);
    selectCar(world, 0);
    startRace(world);
    world.countdown = 0;
    updateWorld(world, { throttle: 0, steer: 0 }, STEP);
    runSeconds(world, RACE_SECONDS);
    return { screen: SCREEN_RACE };
  }
  if (name === 'duel') {
    selectTrack(world, 1);
    selectCar(world, 1);
    startRace(world);
    world.countdown = 0;
    updateWorld(world, { throttle: 0, steer: 0 }, STEP);
    runSeconds(world, DUEL_SECONDS);
    return { screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    selectTrack(world, 0);
    selectCar(world, 2);
    startRace(world);
    world.countdown = 0;
    updateWorld(world, { throttle: 0, steer: 0 }, STEP);
    // The autopilot wins this one: give it a head start on pace.
    world.player.def = { ...world.player.def, topSpeed: world.player.def.topSpeed + 120 };
    for (let i = 0; i < FINISH_LIMIT / STEP; i += 1) {
      updateWorld(world, autopilot(world), STEP);
      if (world.screen === SCREEN_RESULTS) break;
    }
    return { screen: world.screen === SCREEN_RESULTS ? SCREEN_RESULTS : SCREEN_RACE };
  }
  // Title: the whole Sunset Oval with the field on the grid.
  selectTrack(world, 0);
  selectCar(world, 0);
  world.overview = true;
  return { screen: SCREEN_TITLE };
}

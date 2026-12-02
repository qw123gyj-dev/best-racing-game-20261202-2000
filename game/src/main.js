// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between five screens: title, countdown, race, paused and results.
//
// ?seed=N fixes the race. ?shot=title|race|duel|finish (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CARS, STEP, TOTAL_LAPS, TRACKS } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BOOST, EVENT_BUMP, EVENT_FINISH, EVENT_LAP, SCREEN_COUNTDOWN,
  SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, createWorld,
  selectCar, selectTrack, startRace, toTitle, updateWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_NEXT_TRACK, ACTION_PAUSE,
  ACTION_PREV_TRACK, ACTION_RESTART, ACTION_TITLE, createInput,
} from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioUnlocked = { done: false };
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdown = 4;

  function announce(message) {
    status.textContent = message;
  }

  function unlockAudio() {
    if (audioUnlocked.done) return;
    audioUnlocked.done = true;
    audio.unlock();
    audio.startMusic();
  }

  function beginRace() {
    unlockAudio();
    audio.stopMusic();
    startRace(world);
    screen = SCREEN_COUNTDOWN;
    lastCountdown = 4;
    announce(`Racing ${world.track.def.name}. ${TOTAL_LAPS} laps.`);
  }

  function handleTitleInput(actions) {
    const carPick = input.takeCarPick();
    if (carPick >= 0) {
      selectCar(world, carPick);
      audio.click();
    }
    if (actions & ACTION_NEXT_TRACK) {
      selectTrack(world, world.trackIndex + 1);
      audio.click();
    }
    if (actions & ACTION_PREV_TRACK) {
      selectTrack(world, world.trackIndex - 1);
      audio.click();
    }
    const click = input.takeClick();
    if (click) {
      unlockAudio();
      // Clicks on the track cards pick the track, on the car cards the car.
      const cy = click.y;
      const cx = click.x;
      const width = window.innerWidth;
      const tw = 300;
      const gap = 24;
      const totalW = TRACKS.length * tw + (TRACKS.length - 1) * gap;
      let x = width / 2 - totalW / 2;
      if (cy >= 250 && cy <= 346) {
        for (let i = 0; i < TRACKS.length; i += 1) {
          if (cx >= x && cx <= x + tw) {
            selectTrack(world, i);
            audio.click();
            return;
          }
          x += tw + gap;
        }
      }
      const totalC = CARS.length * 300 + (CARS.length - 1) * gap;
      let x2 = width / 2 - totalC / 2;
      if (cy >= 400 && cy <= 496) {
        for (let i = 0; i < CARS.length; i += 1) {
          if (cx >= x2 && cx <= x2 + 300) {
            selectCar(world, i);
            audio.click();
            return;
          }
          x2 += 300 + gap;
        }
      }
      beginRace();
    } else if (actions & ACTION_CONFIRM) {
      beginRace();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      handleTitleInput(actions);
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_TITLE) {
        toTitle(world);
        screen = SCREEN_TITLE;
        announce('Emberline Grand Prix. Pick a circuit and a car, then press Enter to race.');
      } else if (actions & ACTION_CONFIRM) beginRace();
      else if (actions & ACTION_RESTART) beginRace();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_TITLE && screen === SCREEN_PAUSED) {
      toTitle(world);
      screen = SCREEN_TITLE;
      announce('Emberline Grand Prix. Pick a circuit and a car, then press Enter to race.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    } else if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED)) {
      beginRace();
    } else if (actions & ACTION_CONFIRM && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
    if (screen === SCREEN_PAUSED && (actions & ACTION_CONFIRM)) {
      screen = SCREEN_RACE;
    }
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      const before = Math.ceil(world.countdown);
      updateWorld(world, { throttle: 0, steer: 0 }, STEP);
      const after = Math.ceil(world.countdown);
      if (world.screen === SCREEN_RACE) {
        audio.countBeep(true);
        announce('Go!');
      } else if (after < before && after >= 1) {
        audio.countBeep(false);
      }
      lastCountdown = after;
      return;
    }
    if (screen !== SCREEN_RACE) return;
    const drive = { throttle: input.throttle(), steer: input.steer() };
    const events = updateWorld(world, drive, STEP);
    if (events & EVENT_LAP) {
      audio.lapChime();
      announce(`Lap ${Math.min(world.player.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}.`);
    }
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_FINISH) {
      audio.finish();
      if (world.player.bestLap > 0 && (best === 0 || world.player.bestLap < best)) {
        best = world.player.bestLap;
        saveBest(best);
      }
      announce(`Finished P${world.player.position}.`);
    }
    const player = world.player;
    audio.update(player.speed, player.def.topSpeed, player.drifting, player.offroad, screen === SCREEN_RACE);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen idles: the field sits on the grid, rain drifts.
      world.overview = false;
    }
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
    void lastCountdown;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  document.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });

  announce('Emberline Grand Prix. Pick a circuit and a car, then press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

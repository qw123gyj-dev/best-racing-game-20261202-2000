// EMBERLINE GRAND PRIX — configuration: the three circuits, the three cars,
// race constants and the tuning numbers the physics and AI share.
//
// Tracks are closed loops of control points in world units. The track module
// turns them into a smooth sampled centreline; each track also carries its
// own look (ground, road, sky, weather) so the three circuits read apart at
// a glance.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const RIVAL_COUNT = 4;
export const BEST_KEY = 'emberline-gp-best';
export const ROAD_HALF_WIDTH = 62;

// A race car, in world units: length along its heading, width across it.
export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

// Speeds are world units per second; the HUD shows km/h (1 unit = 0.25 m).
export const KMH_PER_UNIT = 0.9;

export const TRACKS = [
  {
    id: 'sunset',
    name: 'SUNSET OVAL',
    tag: 'Desert dusk · fast and forgiving',
    difficulty: 1,
    laps: 3,
    // A big rounded rectangle: long straights, two sweepers, one tight hairpin.
    points: [
      [420, 420], [900, 330], [1500, 330], [2050, 360], [2380, 560],
      [2440, 900], [2380, 1180], [2050, 1360], [1500, 1420], [900, 1420],
      [520, 1380], [330, 1150], [300, 800], [340, 560],
    ],
    ground: '#c98a4b',
    groundDark: '#b5773d',
    road: '#3d3a44',
    roadEdge: '#f5f0e6',
    curbA: '#e8543f',
    curbB: '#f5f0e6',
    grass: '#8a6a3f',
    sky: '#2b1a33',
    accent: '#ffb347',
    weather: 'clear',
    decor: 'cactus',
  },
  {
    id: 'harbor',
    name: 'HARBOR HAIRPINS',
    tag: 'Twisty dockside · brake early, carry speed',
    difficulty: 2,
    laps: 3,
    // A pretzel: two hairpins joined by an S-bend and a kinked back straight.
    points: [
      [500, 500], [1100, 380], [1750, 420], [2150, 650], [2050, 1000],
      [1500, 1150], [1150, 950], [900, 1250], [1250, 1480], [1850, 1450],
      [2350, 1250], [2450, 850], [2200, 480], [1600, 300], [950, 320],
      [620, 700],
    ],
    ground: '#4a6b7a',
    groundDark: '#3d5a68',
    road: '#33313a',
    roadEdge: '#dfe9ee',
    curbA: '#3fa7e8',
    curbB: '#f5f0e6',
    grass: '#2e4a3a',
    sky: '#16222e',
    accent: '#4fc3f7',
    weather: 'clear',
    decor: 'crates',
  },
  {
    id: 'storm',
    name: 'STORM RIDGE',
    tag: 'Night rain · slick tarmac, blind crests',
    difficulty: 3,
    laps: 3,
    // A mountain pass: switchbacks up one side, a fast downhill sweeper back.
    points: [
      [450, 1250], [700, 900], [1050, 1050], [950, 650], [1400, 480],
      [1750, 750], [1500, 1050], [1950, 1200], [2350, 950], [2400, 550],
      [2050, 320], [1500, 300], [1000, 330], [600, 550], [380, 900],
    ],
    ground: '#232a38',
    groundDark: '#1b2130',
    road: '#2e2e38',
    roadEdge: '#c8d2dc',
    curbA: '#ffd23f',
    curbB: '#232a38',
    grass: '#1d2b26',
    sky: '#0a0e18',
    accent: '#ffd23f',
    weather: 'rain',
    decor: 'pines',
  },
];

// The three cars the player can pick (keys 1-3 on the title screen). The
// rivals drive the same three bodies in different liveries.
export const CARS = [
  {
    id: 'comet',
    name: 'COMET GT',
    tag: 'Balanced · forgiving',
    color: '#ff5a3c',
    dark: '#c22e18',
    light: '#ff9a7a',
    topSpeed: 560,
    accel: 340,
    grip: 3.4,
    brake: 620,
    offroadGrip: 0.55,
  },
  {
    id: 'zephyr',
    name: 'ZEPHYR S',
    tag: 'Top speed · loose tail',
    color: '#3fa7ff',
    dark: '#1c5fd0',
    light: '#8fd0ff',
    topSpeed: 640,
    accel: 300,
    grip: 2.6,
    brake: 560,
    offroadGrip: 0.5,
  },
  {
    id: 'boulder',
    name: 'BOULDER X',
    tag: 'Grip · launches hard',
    color: '#ffd23f',
    dark: '#c79a12',
    light: '#ffe98a',
    topSpeed: 510,
    accel: 400,
    grip: 4.4,
    brake: 700,
    offroadGrip: 0.62,
  },
];

// Rival liveries: same bodies, different paint, so the field reads at a glance.
export const RIVAL_LIVERIES = [
  { color: '#37d67a', dark: '#1d8f4c', light: '#8ff0b3', name: 'IVY' },
  { color: '#b06bff', dark: '#7a2fd0', light: '#d3a8ff', name: 'ORCHID' },
  { color: '#ff7ad9', dark: '#c23a96', light: '#ffb3e6', name: 'ROSE' },
  { color: '#e8e8e8', dark: '#9a9a9a', light: '#ffffff', name: 'GHOST' },
];

// Rubber-band limits: a rival far behind gets a little extra pace, a rival
// far ahead a little less, so the field stays close for a whole race.
export const RUBBER_BAND = 0.12;

// Boost pads: world positions are filled in by the track module (two per
// track, on the longest straights). Driving over one adds speed.
export const BOOST_PAD_LENGTH = 90;
export const BOOST_SPEED = 240;
export const BOOST_COOLDOWN = 2.5;

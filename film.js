/* The film engine: stocks, wear, shaders, geometry and rendering.
 * Loaded by the page (viewfinder) and by develop.js (the worker that
 * develops full-size photos), so both always show the same film. */
(() => {
'use strict';

/* ------------------------------------------------------------------ *
 *  Film stocks. Each one is a whole "camera": film, lens and quirks.
 *
 *  Colour
 *    wb       white-balance multiplier       sat   global saturation
 *    cs/ch    shadow / highlight contrast (0 linear, + harder, - softer)
 *    black/white  output floor / ceiling     fade  milky lift of blacks
 *    tS/tH    colour pushed into shadows / highlights (split tone)
 *    gam/lift per-channel gamma and black offset (cross-processing)
 *    bands    [hueShift°, satMul, valShift] for R, Y, G, C, B, M
 *    kelvin   white balance asked of the phone camera (film is daylight balanced)
 *    tolex    colour of the leatherette on the camera body
 *  Lens
 *    ca       chromatic aberration (lateral, grows to the corners)
 *    soft     corner softness           vig   vignette
 *    hal/halR/halC  halation strength, radius, colour
 *    bloom    diffusion glow on highlights
 *  Film & camera
 *    grain/gsize/cgrain  grain amount, clump size (px @4000), colour share
 *    edge     visible film beyond the frame in mm [top, bottom, left, right]:
 *             top/bottom show the sprocket holes, left/right the gap between frames
 *    rebate   film-base colour   holes  sprocket-hole colour   corner  frame corner radius (mm)
 *    mark     edge print: texts, colour, bars = barcode; or null      date  orange date-stamp
 *    leaks    [side 0-3 top/bottom/left/right, position 0-1, width mm, strength, colour mix]
 *             fixed for each camera: the same body leaks light in the same place every time
 *    leakC    the two leak colours that the colour mix runs between
 *    slip     how unevenly the camera winds on, mm per frame [average, spread]
 *    stain    chemical blotching    dmg  dust, scratch & edge wear amount
 *    tilt     how crooked the film sits (deg)
 * ------------------------------------------------------------------ */
const N = [0, 1, 0];
const STOCKS = [
  { id: 'CN', name: 'CLASSIC NEG', camera: 'point & shoot · 400 colour neg',
    wb: [1.02, 0.99, 0.95], sat: 1.12, cs: 0.75, ch: 0.35, black: 0.05, white: 0.95, fade: 0.06,
    tS: [-0.09, 0.03, 0.07], tH: [0.07, 0.0, -0.07], gam: [1, 1, 1], lift: [0, 0, 0],
    bands: [[-10, 1.25, -0.06], [-12, 0.9, 0], [28, 0.75, -0.12], [-4, 1.0, -0.04], [-10, 0.95, -0.1], [-6, 0.9, 0]],
    tolex: '#6e2420', kelvin: 5500, ca: 0.0018, soft: 0.006, vig: 0.38, hal: 0.16, halR: 0.006, halC: [1.0, 0.32, 0.12], bloom: 0.06,
    grain: 0.17, gsize: 2.1, cgrain: 0.55,
    edge: [2.6, 0, 0, 0], rebate: [0.035, 0.022, 0.016], holes: [0.93, 0.86, 0.76], corner: 0.45,
    mark: { text: ['CN 400', 'CN 400'], color: '#ff9a3a', bars: true }, date: true,
    leaks: [[0, 0.84, 9, 0.8, 0.3]], leakC: [[1.0, 0.45, 0.08], [1.0, 0.15, 0.05]], slip: [1.3, 0.5],
    stain: 0.0, dmg: 1.0, tilt: 0.0 },

  { id: 'CC', name: 'CLASSIC CHROME', camera: 'rangefinder · reversal slide',
    wb: [1.03, 1.0, 0.96], sat: 0.62, cs: 1.0, ch: 0.05, black: 0.0, white: 0.96, fade: 0.0,
    tS: [-0.03, 0.0, 0.03], tH: [0.06, 0.03, -0.04], gam: [1, 1, 1.04], lift: [0, 0, 0],
    bands: [[6, 0.95, -0.1], [-10, 0.6, -0.04], [-18, 0.5, -0.1], [-8, 0.7, -0.1], [-14, 0.85, -0.2], [0, 0.6, 0]],
    tolex: '#2a2a2a', kelvin: 5500, ca: 0.0007, soft: 0.002, vig: 0.55, hal: 0.05, halR: 0.004, halC: [1.0, 0.5, 0.3], bloom: 0.0,
    grain: 0.13, gsize: 1.5, cgrain: 0.25,
    edge: [2.85, 2.85, 1.0, 1.0], rebate: [0.012, 0.012, 0.012], holes: [0.97, 0.96, 0.92], corner: 0.25,
    mark: { text: ['64', 'SAFETY FILM'], color: '#e8e0c8' }, date: false,
    leaks: [], leakC: [[1, 1, 1], [1, 1, 1]], slip: [0.9, 0.2],
    stain: 0.0, dmg: 1.6, tilt: 0.25 },

  { id: 'NN', name: 'NOSTALGIC NEG', camera: '70s instamatic · expired 200',
    wb: [1.08, 1.0, 0.86], sat: 1.05, cs: 0.25, ch: 0.3, black: 0.08, white: 0.94, fade: 0.1,
    tS: [0.04, 0.0, -0.05], tH: [0.09, 0.04, -0.08], gam: [0.96, 1.0, 1.1], lift: [0.03, 0.0, -0.02],
    bands: [[6, 1.1, 0], [-8, 1.2, 0.04], [-22, 0.65, -0.04], [-6, 0.8, 0], [10, 0.7, -0.04], [0, 0.85, 0]],
    tolex: '#8a5a34', kelvin: 5500, ca: 0.0025, soft: 0.02, vig: 0.45, hal: 0.22, halR: 0.01, halC: [1.0, 0.55, 0.15], bloom: 0.18,
    grain: 0.2, gsize: 2.5, cgrain: 0.6,
    edge: [0, 2.45, 0, 0], rebate: [0.05, 0.03, 0.015], holes: [0.95, 0.85, 0.65], corner: 1.1,
    mark: { text: ['NN 200', '200-2'], color: '#ffb050', bars: true }, date: false,
    leaks: [[3, 0.3, 12, 1.0, 0.25], [1, 0.12, 5, 0.6, 0.8]], leakC: [[1.0, 0.65, 0.15], [1.0, 0.3, 0.1]], slip: [1.9, 0.9],
    stain: 0.35, stainC: [1.0, 0.85, 0.6], dmg: 1.3, tilt: 0.45 },

  { id: 'PV', name: 'PROVIA', camera: 'pro SLR · 100 slide',
    wb: [1.0, 1.0, 1.0], sat: 1.25, cs: 0.55, ch: 0.3, black: 0.0, white: 0.99, fade: 0.0,
    tS: [-0.01, 0.0, 0.03], tH: [0.02, 0.01, 0.0], gam: [1, 1, 1], lift: [0, 0, 0],
    bands: [[-2, 1.2, -0.04], [0, 1.1, 0], [4, 1.2, -0.06], [0, 1.15, -0.04], [-4, 1.25, -0.1], [0, 1.1, 0]],
    tolex: '#2a3a62', kelvin: 5500, ca: 0.0006, soft: 0.002, vig: 0.22, hal: 0.06, halR: 0.004, halC: [1.0, 0.4, 0.2], bloom: 0.0,
    grain: 0.1, gsize: 1.3, cgrain: 0.3,
    edge: [2.2, 2.2, 0.6, 0.6], rebate: [0.01, 0.01, 0.014], holes: [0.96, 0.97, 1.0], corner: 0.2,
    mark: { text: ['RDP', '100'], color: '#d8e4ff' }, date: false,
    leaks: [[2, 0.92, 4, 0.35, 0.4]], leakC: [[1.0, 0.5, 0.2], [1.0, 0.8, 0.5]], slip: [0.7, 0.1],
    stain: 0.0, dmg: 0.6, tilt: 0.0 },

  { id: 'VV', name: 'VELVIA', camera: 'plastic toy cam · cross-processed',
    wb: [0.98, 1.02, 0.96], sat: 1.6, cs: 1.0, ch: 0.55, black: 0.0, white: 0.99, fade: 0.0,
    tS: [-0.06, 0.02, 0.12], tH: [0.06, 0.08, -0.12], gam: [0.95, 0.9, 1.25], lift: [0.0, 0.02, 0.06],
    bands: [[-6, 1.3, -0.08], [4, 1.35, 0.04], [14, 1.4, -0.12], [8, 1.35, -0.06], [10, 1.3, -0.15], [0, 1.3, -0.06]],
    tolex: '#24675e', kelvin: 5500, ca: 0.006, soft: 0.03, vig: 0.75, hal: 0.1, halR: 0.008, halC: [1.0, 0.25, 0.25], bloom: 0.05,
    grain: 0.15, gsize: 1.9, cgrain: 0.5,
    edge: [3.2, 3.2, 0, 0], rebate: [0.02, 0.01, 0.03], holes: [1.0, 0.95, 0.85], corner: 0.6,
    mark: null, date: false,
    leaks: [[1, 0.14, 10, 1.05, 0.2], [3, 0.7, 7, 0.75, 0.8]], leakC: [[1.0, 0.1, 0.25], [1.0, 0.55, 0.0]], slip: [2.0, 1.2],
    stain: 0.0, dmg: 0.8, tilt: 0.7 },

  { id: 'AS', name: 'ASTIA', camera: 'compact · expired portrait',
    wb: [1.04, 0.98, 1.0], sat: 0.85, cs: -0.05, ch: -0.25, black: 0.11, white: 0.95, fade: 0.14,
    tS: [0.05, -0.02, 0.06], tH: [0.06, 0.02, 0.0], gam: [0.95, 1.02, 0.97], lift: [0.03, 0.0, 0.03],
    bands: [[4, 0.9, 0.08], [-6, 0.85, 0.06], [12, 0.7, 0.0], [0, 0.8, 0.04], [-8, 0.9, 0.04], [-4, 1.1, 0.04]],
    tolex: '#8a4a56', kelvin: 5500, ca: 0.0015, soft: 0.012, vig: 0.2, hal: 0.12, halR: 0.012, halC: [1.0, 0.6, 0.6], bloom: 0.35,
    grain: 0.16, gsize: 2.3, cgrain: 0.6,
    edge: [2.5, 0, 0, 0], rebate: [0.04, 0.025, 0.03], holes: [0.95, 0.88, 0.86], corner: 0.5,
    mark: { text: ['AS 160', 'AS 160'], color: '#ffa070', bars: true }, date: true,
    leaks: [[2, 0.35, 11, 0.65, 0.35]], leakC: [[1.0, 0.45, 0.55], [1.0, 0.75, 0.5]], slip: [1.2, 0.4],
    stain: 0.5, stainC: [1.0, 0.75, 0.9], dmg: 1.0, tilt: 0.15 },

  { id: 'ET', name: 'ETERNA', camera: 'cine camera · tungsten 800T',
    wb: [0.92, 0.99, 1.1], sat: 0.85, cs: 0.35, ch: -0.15, black: 0.04, white: 0.95, fade: 0.04,
    tS: [-0.07, 0.04, 0.07], tH: [0.09, 0.02, -0.06], gam: [1.0, 1.0, 0.95], lift: [0.0, 0.01, 0.02],
    bands: [[2, 1.1, 0], [-10, 1.0, 0], [30, 0.6, -0.08], [-6, 1.05, -0.04], [-12, 1.0, -0.08], [0, 0.8, 0]],
    tolex: '#4a5232', kelvin: 4300, ca: 0.0012, soft: 0.006, vig: 0.3, hal: 0.55, halR: 0.009, halC: [1.0, 0.12, 0.04], bloom: 0.08,
    grain: 0.16, gsize: 1.9, cgrain: 0.45,
    edge: [2.5, 2.5, 0.8, 0.8], rebate: [0.015, 0.012, 0.012], holes: [0.9, 0.92, 0.95], corner: 0.3,
    mark: { text: ['800T 5219', 'EASTERN'], color: '#ffcf70', bars: true }, date: false,
    leaks: [[3, 0.8, 7, 0.8, 0.3]], leakC: [[1.0, 0.2, 0.05], [1.0, 0.5, 0.1]], slip: [1.0, 0.15],
    stain: 0.0, dmg: 1.2, tilt: 0.2 },

  { id: 'AC', name: 'ACROS', camera: 'beat-up SLR · pushed B&W 1600',
    mono: 1, mix: [0.42, 0.5, 0.08],
    wb: [1, 1, 1], sat: 1, cs: 1.15, ch: 0.6, black: 0.0, white: 0.97, fade: 0.0,
    tS: [0, 0, 0], tH: [0, 0, 0], gam: [1, 1, 1], lift: [0, 0, 0], bands: [N, N, N, N, N, N],
    tolex: '#4a4c50', kelvin: 5500, ca: 0.0, soft: 0.008, vig: 0.5, hal: 0.08, halR: 0.007, halC: [1, 1, 1], bloom: 0.05,
    grain: 0.3, gsize: 2.8, cgrain: 0,
    edge: [0, 2.75, 1.1, 0], rebate: [0.01, 0.01, 0.01], holes: [0.92, 0.92, 0.92], corner: 0.3,
    mark: { text: ['1600 PUSH', 'SAFETY'], color: '#f2f2f2' }, date: false,
    leaks: [[0, 0.55, 5, 0.5, 0.0]], leakC: [[1.0, 0.95, 0.85], [1.0, 1.0, 1.0]], slip: [1.5, 0.7],
    stain: 0.15, stainC: [0.85, 0.85, 0.85], dmg: 2.2, tilt: 0.35 },
];

/* ------------------------------------------------------------------ *
 *  Small helpers
 * ------------------------------------------------------------------ */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DEG = Math.PI / 180;
/* seedable random, so a given frame of a given roll always looks the same */
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(...parts) {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/* REAL mode: the same camera, but a plain print. No film edge, sprocket
 * holes, edge printing or crooked frame, and every effect pulled back a bit. */
const realCache = new Map();
function realOf(st) {
  if (realCache.has(st)) return realCache.get(st);
  const toward = (v, n, k) => n + (v - n) * k;
  const r = Object.assign({}, st, {
    real: true, edge: [0, 0, 0, 0], mark: null, corner: 0, tilt: 0,
    wb: st.wb.map(v => toward(v, 1, 0.85)), sat: toward(st.sat, 1, 0.85),
    cs: st.cs * 0.85, ch: st.ch * 0.85, black: st.black * 0.8, white: toward(st.white, 1, 0.8), fade: st.fade * 0.7,
    tS: st.tS.map(v => v * 0.8), tH: st.tH.map(v => v * 0.8),
    gam: st.gam.map(v => toward(v, 1, 0.8)), lift: st.lift.map(v => v * 0.8),
    bands: st.bands.map(([h, sm, v]) => [h * 0.85, toward(sm, 1, 0.85), v * 0.85]),
    ca: st.ca * 0.55, soft: st.soft * 0.6, vig: st.vig * 0.7, hal: st.hal * 0.8, bloom: st.bloom * 0.75,
    grain: st.grain * 0.7, stain: st.stain * 0.5, dmg: st.dmg * 0.5,
    leaks: st.leaks.map(([side, pos, w, k, mix]) => [side, pos, w * 0.85, k * 0.45, mix]),
  });
  realCache.set(st, r);
  return r;
}
const byId = (id, mode) => { const st = STOCKS.find(s => s.id === id) || STOCKS[0]; return mode === 'real' ? realOf(st) : st; };

/* ------------------------------------------------------------------ *
 *  The roll. Film winds through the camera from left to right in 36
 *  frames, so holes, edge printing and wear all move on with each shot.
 *  One frame is 38 mm (8 holes); no camera winds on perfectly, so the
 *  holes never land in quite the same place twice.
 * ------------------------------------------------------------------ */
const FRAMES = 36, PITCH = 38, HOLE = 4.75;
function filmPos(st, roll, n) {
  const r = mulberry32(hash('roll', st.id, roll));
  let x = PITCH + r() * HOLE;
  for (let i = 0; i < n; i++) x += PITCH + st.slip[0] + (r() * 2 - 1) * st.slip[1];
  return x;
}

/* Ten kinds of wear. Each camera runs through all ten in its own order, so
 * any ten shots in a row have ten different edges and sets of marks. Where
 * exactly the marks fall is new on every frame of every roll.
 *    rough  ragged picture edge [mm, how fine]   chip   torn sprocket holes
 *    scuff  rubbed film edge    grime  dirt      flake  emulsion lifting
 *    crack  cracks from the holes    tram  tramlines along the film edge
 *    run    scratches along the film [from, to]  cut    scratches across it [from, to]
 *    dust   specks [from, to]   hair  fibres     ring   drying marks   kink  crescent creases */
const WEAR = [
  { name: 'light scuffs',   rough: [0.05, 5],    chip: 0.05, scuff: 0.7, grime: 0.2, flake: 0.0, crack: 0.0, tram: 0.2, run: [1, 1], cut: [0, 1], dust: [2, 4],  hair: 0, ring: 0, kink: 0 },
  { name: 'filed gate',     rough: [0.16, 1.3],  chip: 0.1, scuff: 0.4, grime: 0.3, flake: 0.1, crack: 0.0, tram: 0.0, run: [0, 1], cut: [1, 2], dust: [3, 5],  hair: 0, ring: 0, kink: 0 },
  { name: 'tramlines',      rough: [0.05, 5],    chip: 0.05, scuff: 0.5, grime: 0.2, flake: 0.0, crack: 0.0, tram: 1.0, run: [3, 3], cut: [0, 0], dust: [1, 3],  hair: 0, ring: 0, kink: 0 },
  { name: 'torn holes',     rough: [0.08, 3.5],  chip: 0.6, scuff: 0.6, grime: 0.3, flake: 0.0, crack: 0.6, tram: 0.1, run: [1, 2], cut: [0, 1], dust: [2, 4],  hair: 0, ring: 0, kink: 1 },
  { name: 'grimy',          rough: [0.09, 3],    chip: 0.1, scuff: 0.3, grime: 1.0, flake: 0.0, crack: 0.0, tram: 0.2, run: [0, 1], cut: [0, 1], dust: [7, 10], hair: 0, ring: 1, kink: 0 },
  { name: 'lifting',        rough: [0.12, 2.4],  chip: 0.1, scuff: 0.3, grime: 0.3, flake: 0.7, crack: 0.1, tram: 0.0, run: [1, 1], cut: [1, 2], dust: [3, 5],  hair: 0, ring: 0, kink: 0 },
  { name: 'drying marks',   rough: [0.05, 5],    chip: 0.0, scuff: 0.2, grime: 0.6, flake: 0.0, crack: 0.0, tram: 0.0, run: [0, 1], cut: [0, 1], dust: [2, 5],  hair: 0, ring: 2, kink: 0 },
  { name: 'hair in gate',   rough: [0.07, 4],    chip: 0.05, scuff: 0.4, grime: 0.4, flake: 0.0, crack: 0.0, tram: 0.1, run: [1, 1], cut: [0, 0], dust: [4, 7],  hair: 2, ring: 0, kink: 0 },
  { name: 'creased',        rough: [0.1, 2],     chip: 0.15, scuff: 0.7, grime: 0.3, flake: 0.1, crack: 0.3, tram: 0.1, run: [1, 1], cut: [0, 1], dust: [2, 4],  hair: 0, ring: 0, kink: 2 },
  { name: 'dragged',        rough: [0.16, 2.6],  chip: 0.25, scuff: 1.0, grime: 0.6, flake: 0.2, crack: 0.3, tram: 0.6, run: [2, 3], cut: [2, 3], dust: [4, 7],  hair: 1, ring: 0, kink: 0 },
];
const wearOrder = {};
function wearFor(st, n) {
  if (!wearOrder[st.id]) {
    const r = mulberry32(hash('wear', st.id)), o = WEAR.map((_, i) => i);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    wearOrder[st.id] = o;
  }
  return wearOrder[st.id][n % WEAR.length];
}

/* everything that is particular to one frame of film */
function frameFx(st, roll, n) {
  /* counted across rolls, so the last frames of one roll and the first of the next differ too */
  const wi = wearFor(st, roll * FRAMES + n), w = WEAR[wi], r = mulberry32(hash('frame', st.id, roll, n));
  const dmg = st.dmg, k = 0.65 + 0.35 * Math.min(dmg, 2);
  const between = ([a, b]) => a + Math.floor(r() * (b - a + 1));
  const fx = {
    wear: wi, pos: filmPos(st, roll, n), seed: [r() * 500, r() * 500],
    tilt: (r() < 0.5 ? -1 : 1) * st.tilt * (0.5 + r()) * DEG,
    w0: [w.rough[0] * k, w.rough[1], w.chip * k, w.scuff * k],
    w1: [w.grime * k, w.flake * k, w.crack * k, w.tram * k],
    scrA: new Float32Array(12), scrB: new Float32Array(12), cut: new Float32Array(12), cutK: new Float32Array(3),
    dust: new Float32Array(40), hair: new Float32Array(8), ring: new Float32Array(8), kink: new Float32Array(8),
  };
  /* scratches along the film, dragged in as it winds */
  const runs = Math.min(3, Math.round(between(w.run) * (dmg < 0.7 ? 0.6 : 1)));
  for (let i = 0; i < runs; i++) {
    const full = r() < 0.4, a = full ? -0.1 : r() * 0.55, b = full ? 1.1 : Math.min(1.1, a + 0.25 + r() * 0.8);
    const light = r() < 0.8;
    fx.scrA.set([0.04 + r() * 0.92, 0.6 + r() * (0.6 + dmg * 0.6), (light ? 1 : -1) * (0.14 + r() * 0.2) * (0.6 + dmg * 0.4), r() * 6.283], i * 4);
    fx.scrB.set([a, b, 0.5 + r() * 3, 0.5 + r() * 2], i * 4);
  }
  /* short scratches across it, in film mm */
  const cuts = Math.min(3, between(w.cut) + (dmg > 1.5 && r() < 0.5 ? 1 : 0));
  for (let i = 0; i < cuts; i++) {
    const x = 2 + r() * 32, y = 2 + r() * 20, a = (r() - 0.5) * 2.4, len = 1.5 + r() * r() * 11;
    fx.cut.set([x, y, x + Math.cos(a) * len, y + Math.sin(a) * len], i * 4);
    fx.cutK[i] = (0.2 + r() * 0.3) * (0.55 + dmg * 0.4);
  }
  const specks = Math.min(10, Math.round(between(w.dust) * (0.55 + dmg * 0.4)));
  for (let i = 0; i < specks; i++) {
    const dark = r() < 0.12;
    fx.dust.set([r(), r(), 1.0 + r() * r() * (4 + dmg * 2.5), (dark ? -0.5 : 1) * (0.25 + r() * 0.45)], i * 4);
  }
  /* fibres poking in from the edge of the gate: side, position, length mm, bend */
  const few = (n) => (dmg < 0.7 ? Math.min(n, 1) : n);                 // cleaner cameras get fewer of the big marks
  for (let i = 0; i < few(w.hair); i++) fx.hair.set([Math.floor(r() * 4), 0.1 + r() * 0.8, 2 + r() * 5, (r() - 0.5) * 0.5], i * 4);
  for (let i = 0; i < few(w.ring); i++) fx.ring.set([r() * 36, r() < 0.5 ? r() * 7 - 2 : 19 + r() * 7, 1.6 + r() * 4, (0.07 + r() * 0.09) * k], i * 4);
  for (let i = 0; i < few(w.kink); i++) fx.kink.set([4 + r() * 28, 3 + r() * 18, (r() - 0.5) * 2.2, (0.35 + r() * 0.35) * k], i * 4);
  return fx;
}

/* ------------------------------------------------------------------ *
 *  Shaders
 * ------------------------------------------------------------------ */
const VS = `
attribute vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

const GL_BASE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
precision highp int;
#else
precision mediump float;
#endif
uniform vec2 uOut;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash12(i), b = hash12(i+vec2(1.0,0.0)), c = hash12(i+vec2(0.0,1.0)), d = hash12(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y);
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/* colour: white balance, hue bands, contrast, cross-processing, split tone */
const GL_GRADE = `
uniform vec3 uWB, uTS, uTH, uMix, uGam, uLift;
uniform float uSat, uCS, uCH, uMono;
uniform vec3 uBand[6];
vec3 rgb2hsv(vec3 c){
  vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y); float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0*d + e)), d / (q.x + e), q.x);
}
vec3 hsv2rgb(vec3 c){
  vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
float curve(float x){
  x = clamp(x, 0.0, 1.0);
  return x < 0.5 ? 0.5*pow(2.0*x, 1.0 + uCS) : 1.0 - 0.5*pow(2.0*(1.0 - x), 1.0 + uCH);
}
vec3 grade(vec3 c){
  vec3 hsv = rgb2hsv(clamp(c * uWB, 0.0, 1.0));
  float h = hsv.x * 360.0;
  vec3 adj = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float d = abs(mod(h - float(i) * 60.0 + 180.0, 360.0) - 180.0);
    adj += max(0.0, 1.0 - d / 60.0) * uBand[i];
  }
  hsv.x = fract((h + adj.x * smoothstep(0.02, 0.2, hsv.y)) / 360.0);
  hsv.y = clamp(hsv.y * adj.y, 0.0, 1.0);
  hsv.z = hsv.z * (1.0 + adj.z * hsv.y);
  c = hsv2rgb(hsv);
  c = mix(vec3(luma(c)), c, uSat);
  c = mix(c, vec3(dot(c, uMix)), uMono);
  c = clamp(c, 0.0, 1.0);
  c = vec3(curve(c.r), curve(c.g), curve(c.b));
  c = pow(max(c, 0.0), uGam) + uLift;
  float l = luma(c);
  return c + uTS * (1.0 - l) * (1.0 - l) + uTH * l * l;
}
`;

/* output pixel -> film millimetres (the frame is 36 x 24, landscape) */
const GL_GEOM = `
uniform float uPortrait, uTilt;
uniform vec4 uView;
vec2 PL, D;                                      /* landscape pixel space, before tilt */
vec2 filmAt(){
  vec2 P = vec2(gl_FragCoord.x, uOut.y - gl_FragCoord.y);
  D = uOut;
  if (uPortrait > 0.5) { P = vec2(P.y, uOut.x - P.x); D = uOut.yx; }
  PL = P;
  vec2 q = P - D * 0.5;
  float ct = cos(uTilt), st = sin(uTilt);
  P = vec2(ct * q.x + st * q.y, -st * q.x + ct * q.y) + D * 0.5;
  vec2 span = uView.zw - uView.xy;
  float s = min(D.x / span.x, D.y / span.y);
  return (P - (D - span * s) * 0.5 + uView.xy * s) / s;
}
`;

/* picture -> camera texture, for a turned or cropped source */
const GL_SRC = `
uniform sampler2D uTex;
uniform vec2 uTexel, uCropOff, uCropScale;
uniform float uRot, uCA;
vec2 toSrc(vec2 o){
  vec2 u = uCropOff + o * uCropScale;
  if (uRot > 0.5) return vec2(u.y, 1.0 - u.x);
  if (uRot < -0.5) return vec2(1.0 - u.y, u.x);
  return u;
}
vec2 TC;   /* optical centre in texture space */
vec3 sampCA(vec2 t){
  vec2 d = t - TC;
  return vec3(texture2D(uTex, TC + d * (1.0 + uCA)).r, texture2D(uTex, t).g, texture2D(uTex, TC + d * (1.0 - uCA)).b);
}
`;

/* everything about the film itself that doesn't depend on the picture.
 * Wear is laid out in film coordinates (X), so it moves with the film. */
const GL_FILM = `
uniform vec3 uRebate, uHoleCol, uFlakeCol, uLeakCol[2];
uniform vec4 uLeak[2];
uniform vec4 uW0, uW1;                           /* rough mm, rough scale, chip, scuff / grime, flake, crack, tram */
uniform vec2 uSeed, uLeakSeed;
uniform float uFilmX, uCorner, uFrameEdge;
float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/* soft clouds: three octaves, each turned so the noise grid doesn't show */
float cloud(vec2 p){
  mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
  float v = vnoise(p) * 0.5; p = R * p * 2.1 + 7.7;
  v += vnoise(p) * 0.3; p = R * p * 2.3 + 3.1;
  return v + vnoise(p) * 0.2;
}
float gateDist(vec2 F){
  float n = (vnoise(F * uW0.y + uSeed * 0.31) - 0.5) + (vnoise(F * uW0.y * 3.1 + uSeed.yx * 0.17) - 0.5) * 0.45;
  return sdBox(F - vec2(18.0, 12.0), vec2(18.0, 12.0), uCorner) + n * uW0.x + uW0.x * 0.15;
}
float inFrameAt(float sd){ return mix(1.0, 1.0 - smoothstep(-0.05, 0.07, sd), uFrameEdge); }
vec3 rebateAt(vec2 F, float sdF){
  vec2 X = vec2(F.x + uFilmX, F.y), S = uSeed;
  float side = F.y > 12.0 ? 1.0 : 0.0;
  vec3 rb = uRebate * (0.75 + 0.5 * vnoise(X * 1.7 + S * 0.2));

  /* dirt and fogging, rubbed streaks, tramlines */
  float gr = smoothstep(0.42, 0.8, cloud(X * 0.7 + S));
  rb += gr * uW1.x * (uRebate * 1.6 + vec3(0.075, 0.062, 0.05));
  float sc = smoothstep(0.6, 0.9, vnoise(vec2(X.x * 0.45, X.y * 13.0) + S)) * smoothstep(0.3, 0.8, vnoise(X * 1.1 + S.yx));
  rb += sc * uW0.w * vec3(0.36, 0.34, 0.30);
  if (uW1.w > 0.01) {
    float ty = side * 24.0 + (side * 2.0 - 1.0) * (0.35 + 1.1 * hash12(S + side));
    float tl = exp(-pow((F.y - ty - 0.05 * sin(X.x * 0.4 + S.x)) / 0.035, 2.0)) + 0.6 * exp(-pow((F.y - ty - 0.22) / 0.025, 2.0));
    rb += tl * uW1.w * vec3(0.5, 0.48, 0.43) * (0.4 + 0.8 * vnoise(vec2(X.x * 0.7, side * 9.0) + S));
  }

  /* sprocket holes, some of them torn */
  float id = floor(X.x / 4.75);
  vec2 h = vec2(mod(X.x, 4.75) - 2.375, F.y - (side > 0.5 ? 26.65 : -2.65));
  float r1 = hash12(vec2(id * 1.7 + side * 31.0, S.x)), r2 = hash12(vec2(id * 2.3 + side * 17.0, S.y));
  float sdH = sdBox(h, vec2(1.4, 0.99), 0.45);
  sdH -= uW0.z * max(0.0, vnoise(X * 2.4 + S) - 0.5) * 0.3;
  vec2 cn = vec2(r1 > 0.5 ? 1.3 : -1.3, (side > 0.5 ? -1.0 : 1.0) * 0.85);   /* the corner nearest the picture */
  if (r2 < uW0.z * 0.5 - 0.06) {
    vec2 tq = (h - cn) * vec2(sign(cn.x), sign(cn.y));
    float tear = max(-min(tq.x + 0.3, tq.y + 0.3), tq.x * 0.9 + tq.y * 1.3 - 0.25 - 0.45 * r1) + (vnoise(X * 5.0 + S) - 0.5) * 0.12
               + 1.5 * smoothstep(1.9, 2.3, abs(h.x));
    sdH = min(sdH, tear);
  }
  if (r1 * 0.999 < uW1.z * 0.6) {
    vec2 cq = h - cn; float ca = 0.5 + 1.1 * r2;
    vec2 cd = vec2(cos(ca) * sign(cn.x), sin(ca) * sign(cn.y)); float al = dot(cq, cd);
    float off = abs(dot(cq, vec2(-cd.y, cd.x)) + (vnoise(vec2(al * 4.0, id)) - 0.5) * 0.3);
    float len = 0.5 + 0.9 * r2;
    rb += (1.0 - smoothstep(0.02, 0.07, off)) * step(0.0, al) * (1.0 - smoothstep(len * 0.6, len, al)) * uHoleCol * 0.75;
  }
  float hole = 1.0 - smoothstep(-0.04, 0.05, sdH);
  rb += uHoleCol * exp(-max(sdH, 0.0) / 0.18) * 0.12;            /* light spilling round the holes */
  vec3 hc = uHoleCol * (0.92 + 0.08 * vnoise(X * 3.0)) * (1.0 - uW1.x * 0.3 * smoothstep(0.42, 0.85, cloud(X * 1.1 + S.yx)));
  hc *= 1.0 - 0.25 * smoothstep(-0.25, 0.0, sdH);                /* thickness of the film at the hole's edge */
  rb = mix(rb, hc, hole);

  /* emulsion lifting off next to the picture */
  float fl = smoothstep(0.62, 0.72, vnoise(X * 2.2 + S.yx) * 0.7 + vnoise(X * 7.0 + S) * 0.3 - max(sdF, 0.0) * 0.16);
  rb = mix(rb, uFlakeCol * (0.55 + 0.4 * vnoise(X * 9.0)), fl * uW1.y * 0.75);
  return rb;
}
/* light leaks: what is left of 1 - colour after fogging from the film's edges */
vec3 leakAt(vec2 F){
  vec3 keep = vec3(1.0);
  for (int i = 0; i < 2; i++) {
    vec4 L = uLeak[i];
    if (L.w <= 0.0) continue;
    float d, lat;
    if (L.x < 0.5)      { d = F.y + 5.5;  lat = F.x - L.y * 36.0; }
    else if (L.x < 1.5) { d = 29.5 - F.y; lat = F.x - L.y * 36.0; }
    else if (L.x < 2.5) { d = F.x + 1.5;  lat = F.y - L.y * 24.0; }
    else                { d = 37.5 - F.x; lat = F.y - L.y * 24.0; }
    float w = L.z;
    float k = L.w * exp(-max(d, 0.0) / w) * exp(-lat * lat / (w * w * 7.0));
    k *= 0.55 + 0.9 * vnoise(F * 0.22 + float(i) * 9.0 + uLeakSeed);
    keep *= 1.0 - clamp(k, 0.0, 1.0) * uLeakCol[i];
  }
  return keep;
}
/* chemical stains on old / badly stored film */
float blotAt(vec2 F){ return smoothstep(0.55, 0.85, vnoise(F * 0.16 + uSeed * 0.13) * 0.65 + vnoise(F * 0.7 + uSeed.yx * 0.17) * 0.35); }
`;

/* what happens to the picture after colour: glow, fade, stains, vignette */
const GL_PRINT = `
uniform vec3 uHalC, uStainC;
uniform float uHal, uHalR, uBloom, uVig, uFade, uBlack, uWhite, uStain, uExpo;
vec3 printed(vec3 c, float hm, vec3 bl, float blot, float r2){
  c += uHalC * hm * uHal;                        /* halation: red glow back through the base */
  c += bl * uBloom;                              /* diffusion */
  c = mix(c, c * 0.88 + 0.12, uFade);
  c = uBlack + (uWhite - uBlack) * clamp(c, 0.0, 1.0);
  c = mix(c, c * uStainC + (1.0 - uStainC) * 0.25, blot * uStain);
  return c * (1.0 - uVig * pow(r2, 1.25));
}
float corner2(vec2 fu){ vec2 oc = (fu - 0.5) * vec2(1.5, 1.0); return dot(oc, oc) / 0.8125; }   /* 1.0 in the corners */
`;

/* ---- the full-size photo, in one careful pass ---- */
const DEVELOP_FS = GL_BASE + GL_GRADE + GL_GEOM + GL_SRC + GL_FILM + GL_PRINT + `
uniform float uSoft, uRef, uGrain, uGrainSize, uCGrain;
uniform vec4 uScrA[3], uScrB[3], uCut[3], uDust[10], uHair[2], uRing[2], uKink[2];
uniform float uCutK[3];
void main(){
  vec2 F = filmAt(), fu = F / vec2(36.0, 24.0);
  float sdF = gateDist(F), inFrame = inFrameAt(sdF);

  vec3 c = vec3(0.0);
  if (inFrame > 0.0) {
    vec2 o = clamp(uPortrait > 0.5 ? vec2(1.0 - fu.y, fu.x) : fu, 0.0, 1.0);
    vec2 t = toSrc(o);
    TC = toSrc(vec2(0.5));
    float r2 = corner2(fu);

    /* lens: chromatic aberration + softness that grows towards the corners */
    float srcLong = max(1.0 / uTexel.x, 1.0 / uTexel.y);
    vec2 br = uTexel * max(0.7, uSoft * r2 * srcLong);
    c = sampCA(t) * 0.2;
    for (int k = 0; k < 12; k++) {                 /* golden-angle spiral: smooth, no ghosting */
      float a = float(k) * 2.39996 + uSeed.x;
      c += sampCA(t + br * sqrt((float(k) + 0.5) / 12.0) * vec2(cos(a), sin(a))) * (0.8 / 12.0);
    }
    vec2 hr = uTexel * uHalR * srcLong;
    float hm = 0.0; vec3 bl = vec3(0.0);
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.7854;
      vec3 sm = texture2D(uTex, t + hr * vec2(cos(a), sin(a)) * (k == 0 || k == 4 ? 1.0 : 1.8)).rgb;
      float hv = smoothstep(0.62, 1.0, luma(sm));
      hm += hv; bl += sm * hv;
    }
    float ex = pow(2.0, uExpo / 2.2);
    c = printed(grade(c * ex), hm * 0.125, bl * 0.125 * ex, uStain > 0.0 ? blotAt(F) : 0.0, r2);
  }
  if (inFrame < 1.0) c = mix(rebateAt(F, sdF), c, inFrame);
  c = 1.0 - (1.0 - c) * leakAt(F);

  /* ---- grain: clumped, strongest in the midtones ---- */
  float gs = max(1.0, uGrainSize * uRef);
  vec2 gp = PL / gs;
  float g = (vnoise(gp + uSeed) - 0.5) * 0.9
          + (vnoise(gp * 0.45 + uSeed.yx + 19.0) - 0.5) * 0.6
          + (hash12(PL + uSeed * 7.0) - 0.5) * 0.45;
  float lg = luma(c);
  float gw = 0.35 + 2.4 * lg * (1.0 - lg);
  c += g * uGrain * gw;
  if (uCGrain > 0.0) {
    vec2 cp = gp * 0.8;
    vec3 cg = vec3(vnoise(cp + uSeed + 3.1), vnoise(cp + uSeed + 17.3), vnoise(cp + uSeed + 41.7)) - 0.5;
    c += cg * uGrain * uCGrain * gw * 1.3;
  }

  /* ---- scratches along the film ---- */
  float L0 = D.x, S0 = D.y;
  for (int i = 0; i < 3; i++) {
    vec4 a = uScrA[i]; vec4 b = uScrB[i];
    if (a.z == 0.0) continue;
    float c0 = a.x * S0 + b.z * uRef * sin(PL.x / L0 * b.w * 6.2832 + a.w);
    float d = abs(PL.y - c0) / max(0.6, a.y * uRef);
    if (d > 4.0) continue;
    float seg = smoothstep(b.x * L0, b.x * L0 + 0.03 * L0, PL.x) * (1.0 - smoothstep(b.y * L0 - 0.03 * L0, b.y * L0, PL.x));
    float flick = smoothstep(0.2, 0.55, vnoise(vec2(PL.x / (220.0 * max(uRef, 0.3)), float(i) * 13.0 + uSeed.x)));
    float m = exp(-d * d) * seg * flick;
    if (a.z > 0.0) c = mix(c, vec3(1.0), m * a.z); else c *= 1.0 + m * a.z;
  }
  /* ---- scratches across it, thinning out towards the ends ---- */
  for (int i = 0; i < 3; i++) {
    if (uCutK[i] <= 0.0) continue;
    vec2 a = uCut[i].xy, ab = uCut[i].zw - a, ap = F - a;
    float h = dot(ap, ab) / dot(ab, ab);
    if (h < 0.0 || h > 1.0) continue;
    float len = length(ab);
    float off = dot(ap, vec2(-ab.y, ab.x)) / len + (vnoise(vec2(h * len * 0.6, float(i) * 7.0) + uSeed) - 0.5) * 0.35;
    float wd = max(0.012, 0.03 * sin(h * 3.1416)) * (0.5 + vnoise(vec2(h * len * 3.0, float(i)) + uSeed));
    c = mix(c, vec3(0.97), exp(-off * off / (wd * wd)) * uCutK[i] * smoothstep(0.15, 0.5, vnoise(vec2(h * len * 2.0, 40.0 + float(i)) + uSeed)));
  }
  /* ---- drying marks and creases ---- */
  for (int i = 0; i < 2; i++) {
    vec4 R = uRing[i];
    if (R.w > 0.0) {
      vec2 q = F - R.xy;
      float d = length(q) + (vnoise(q * 0.55 + uSeed) - 0.5) * R.z * 0.6 - R.z;
      if (d < 0.6) {
        float rim = exp(-d * d / 0.012) + 0.4 * exp(-(d + 0.28) * (d + 0.28) / 0.03);
        c = mix(c, c * 0.8 + 0.2, clamp(rim * R.w * 2.2 * (0.4 + vnoise(q * 1.3 + uSeed.yx)), 0.0, 1.0));
        c = mix(c, c * 0.93 + 0.05, (1.0 - smoothstep(-0.3, 0.0, d)) * R.w * 3.0);
      }
    }
    vec4 K = uKink[i];
    if (K.w > 0.0) {
      vec2 q = F - K.xy; float ck = cos(K.z), sk = sin(K.z);
      q = vec2(ck * q.x + sk * q.y, -sk * q.x + ck * q.y);
      float kr = hash12(K.xy);
      float y = q.y - (0.05 + 0.2 * kr) * q.x * q.x, u = abs(q.x) / (1.1 + 1.6 * fract(kr * 7.0));
      if (u < 1.0) {
        float w = 0.13 * (1.0 - u * u) + 0.015;
        c = mix(c, vec3(0.96, 0.93, 0.88), exp(-y * y / (w * w)) * K.w * (1.0 - u * u * u));
        c *= 1.0 - 0.35 * K.w * exp(-(y + 0.22) * (y + 0.22) / 0.02) * (1.0 - u);
      }
    }
    /* fibres stuck in the gate: they block the light, so they print dark */
    vec4 H = uHair[i];
    if (H.z > 0.0) {
      vec2 e = H.x < 0.5 ? vec2(F.y, F.x - H.y * 36.0) : H.x < 1.5 ? vec2(24.0 - F.y, F.x - H.y * 36.0)
             : H.x < 2.5 ? vec2(F.x, F.y - H.y * 24.0) : vec2(36.0 - F.x, F.y - H.y * 24.0);
      if (e.x > -0.6 && e.x < H.z) {
        float y = e.y - H.w * e.x * e.x * 0.35 - 0.35 * sin(e.x * 1.7 + uSeed.x + float(i) * 2.0);
        float w = 0.05 * (1.0 - 0.6 * e.x / H.z);
        c = mix(c, uRebate, exp(-y * y / (w * w)) * 0.9 * (1.0 - smoothstep(H.z * 0.93, H.z, e.x)));
      }
    }
  }
  /* ---- dust ---- */
  for (int i = 0; i < 10; i++) {
    vec4 d = uDust[i];
    if (d.w == 0.0) continue;
    float r = max(0.7, d.z * uRef);
    float dist = length(PL - d.xy * D);
    if (dist > r * 2.0) continue;
    float n = vnoise(PL / max(r * 0.6, 0.8) + float(i) * 7.3);
    float m = 1.0 - smoothstep(r * 0.55, r, dist * (0.75 + 0.5 * n));
    if (d.w > 0.0) c = mix(c, vec3(0.96), m * d.w); else c *= 1.0 + m * d.w;
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/* ---- the viewfinder: the same film, split so each camera frame is cheap.
 * Colour is baked into a lookup table and the film edge and leaks into two
 * textures. Those are only redrawn when the film, the switch or the frame
 * number changes. Every camera frame then costs a few texture reads. ---- */
const LUT_FS = GL_BASE + GL_GRADE + `
void main(){
  vec2 p = floor(gl_FragCoord.xy);
  gl_FragColor = vec4(clamp(grade(vec3(mod(p.x, 32.0), p.y, floor(p.x / 32.0)) / 31.0), 0.0, 1.0), 1.0);
}`;
const EDGE_FS = GL_BASE + GL_GEOM + GL_FILM + `
void main(){
  vec2 F = filmAt(); float sd = gateDist(F), a = inFrameAt(sd);
  gl_FragColor = vec4(a < 1.0 ? clamp(rebateAt(F, sd), 0.0, 1.0) : vec3(0.0), a);
}`;
const LEAK_FS = GL_BASE + GL_GEOM + GL_FILM + `
void main(){ vec2 F = filmAt(); gl_FragColor = vec4(leakAt(F), blotAt(F)); }`;
const SMALL_FS = GL_BASE + `
uniform sampler2D uTex;
void main(){
  vec2 t = gl_FragCoord.xy / uOut, d = 0.3 / uOut;
  gl_FragColor = vec4((texture2D(uTex, t + d).rgb + texture2D(uTex, t - d).rgb
    + texture2D(uTex, t + vec2(d.x, -d.y)).rgb + texture2D(uTex, t + vec2(-d.x, d.y)).rgb) * 0.25, 1.0);
}`;
const GLOW_FS = GL_BASE + `
uniform sampler2D uTex;
uniform float uHalR;
void main(){
  vec2 t = gl_FragCoord.xy / uOut, hr = uHalR * max(uOut.x, uOut.y) / uOut;
  float hm = 0.0; vec3 bl = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.7854;
    vec3 sm = texture2D(uTex, t + hr * vec2(cos(a), sin(a)) * (k == 0 || k == 4 ? 1.0 : 1.8)).rgb;
    float hv = smoothstep(0.6, 0.98, luma(sm));
    hm += hv; bl += sm * hv;
  }
  gl_FragColor = vec4(bl, hm) * 0.125;
}`;
const VIEW_FS = GL_BASE + GL_GEOM + GL_SRC + GL_PRINT + `
uniform sampler2D uLut, uEdge, uLeakTex, uSmall, uGlow, uNoise;
uniform vec2 uSeed;
uniform float uSoft, uRef, uGrain, uGrainSize, uCGrain;
vec3 lut(vec3 c){
  c = clamp(c, 0.0, 1.0);
  float b = c.b * 31.0, s = min(floor(b), 30.0);
  vec2 u = vec2((c.r * 31.0 + 0.5) / 1024.0, (c.g * 31.0 + 0.5) / 32.0);
  return mix(texture2D(uLut, vec2(u.x + s / 32.0, u.y)).rgb, texture2D(uLut, vec2(u.x + (s + 1.0) / 32.0, u.y)).rgb, b - s);
}
void main(){
  vec2 F = filmAt(), fu = F / vec2(36.0, 24.0), uv = gl_FragCoord.xy / uOut;
  vec4 E = texture2D(uEdge, uv), K = texture2D(uLeakTex, uv);
  vec3 c = E.rgb;
  if (E.a > 0.0) {
    vec2 o = clamp(uPortrait > 0.5 ? vec2(1.0 - fu.y, fu.x) : fu, 0.0, 1.0);
    vec2 t = toSrc(o);
    TC = toSrc(vec2(0.5));
    float r2 = corner2(fu), srcLong = max(1.0 / uTexel.x, 1.0 / uTexel.y);
    vec3 p = sampCA(t);
    float rad = uSoft * r2;
    vec2 br = uTexel * srcLong * rad * 0.7;
    vec3 sf = (texture2D(uSmall, t + br * vec2(1.0, 0.3)).rgb + texture2D(uSmall, t + br * vec2(-0.3, 1.0)).rgb
             + texture2D(uSmall, t + br * vec2(-1.0, -0.3)).rgb + texture2D(uSmall, t + br * vec2(0.3, -1.0)).rgb) * 0.25;
    p = mix(p, sf, clamp(rad * 220.0, 0.0, 1.0));
    vec4 gl = texture2D(uGlow, t);
    float ex = pow(2.0, uExpo / 2.2);
    p = printed(lut(p * ex), gl.a, gl.rgb * ex, K.a, r2);
    c = mix(E.rgb, p, E.a);
  }
  c = 1.0 - (1.0 - c) * K.rgb;
  vec2 gp = PL / (max(1.0, uGrainSize * uRef) * 256.0);
  vec4 n1 = texture2D(uNoise, gp + uSeed), n2 = texture2D(uNoise, gp * 0.45 + uSeed.yx), n3 = texture2D(uNoise, PL / 256.0 + uSeed * 1.7);
  float g = (n1.a - 0.5) * 0.9 + (n2.g - 0.5) * 0.6 + (n3.b - 0.5) * 0.45;
  float lg = luma(c), gw = uGrain * (0.35 + 2.4 * lg * (1.0 - lg));
  c += (g + (n1.rgb - 0.5) * uCGrain * 1.3) * gw;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/* ------------------------------------------------------------------ *
 *  Film geometry: the picture is a 36 x 24 mm frame on a strip of 35mm
 *  film. Some cameras show film beyond the frame (sprocket holes etc).
 * ------------------------------------------------------------------ */
function viewOf(st) { const e = st.edge; return [-e[2], -e[0], 36 + e[3], 24 + e[1]]; }
function geom(st, W, H) {
  const portrait = H > W, Dw = portrait ? H : W, Dh = portrait ? W : H, v = viewOf(st);
  const sx = v[2] - v[0], sy = v[3] - v[1], s = Math.min(Dw / sx, Dh / sy);
  return { W, H, portrait, Dw, Dh, s, v, ox: (Dw - sx * s) / 2 - v[0] * s, oy: (Dh - sy * s) / 2 - v[1] * s };
}
/* film mm -> output pixels (mirrors the shader's inverse mapping) */
function filmToPx(g, fx, fy, tilt) {
  let x = fx * g.s + g.ox, y = fy * g.s + g.oy;
  const cx = g.Dw / 2, cy = g.Dh / 2, dx = x - cx, dy = y - cy, c = Math.cos(tilt), s = Math.sin(tilt);
  x = cx + dx * c - dy * s; y = cy + dx * s + dy * c;
  return g.portrait ? [g.W - y, x] : [x, y];
}

/* edge printing on the rebate, and the orange date stamp. The printing is
 * part of the film: frame numbers count up as it winds past. */
function drawOverlay(ctx, W, H, st, fx, when, quick) {
  const g = geom(st, W, H), tilt = fx.tilt;
  ctx.save();
  if (st.mark) {
    ctx.save();
    if (g.portrait) ctx.setTransform(0, 1, -1, 0, W, 0); else ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.translate(g.Dw / 2, g.Dh / 2); ctx.rotate(tilt); ctx.translate(-g.Dw / 2, -g.Dh / 2);
    ctx.translate(g.ox, g.oy); ctx.scale(g.s / 10, g.s / 10);          // units: 0.1 mm
    ctx.font = '700 8.2px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = st.mark.color; ctx.shadowColor = st.mark.color; ctx.shadowBlur = quick ? 0 : Math.max(1, g.s * 0.3);
    ctx.globalAlpha = 0.75; ctx.textBaseline = 'middle';
    const X0 = fx.pos * 10, from = Math.floor((fx.pos + g.v[0]) / PITCH) - 1, to = Math.ceil((fx.pos + g.v[2]) / PITCH);
    const [ta, tb] = st.mark.text;
    const band = (y, shift) => {
      for (let n = from; n <= to; n++) {
        const no = ((n - 1) % 44 + 44) % 44, x = n * PITCH * 10 - X0 + shift;
        ctx.fillText('▸ ' + no, x + 10, y);
        ctx.fillText(ta, x + 86, y);
        ctx.fillText('▸ ' + no + 'A', x + 200, y);
        if (!st.mark.bars) { ctx.fillText(tb, x + 285, y); continue; }
        const r = mulberry32(hash('dx', st.id, no));                    // latent-image barcode
        for (let b = 0, bx = x + 290; b < 13; b++) { const w = r() < 0.5 ? 1.5 : 3; if (b % 2 === 0) ctx.fillRect(bx, y - 4, w, 8); bx += w + 0.6; }
      }
    };
    if (st.edge[0] >= 1.6) band(-9, 0);
    if (st.edge[1] >= 1.6) band(249, 95);
    ctx.restore();
  }
  if (st.date && when) {
    const yy = String(when.getFullYear()).slice(2), mm = String(when.getMonth() + 1).padStart(2, '0'), dd = String(when.getDate()).padStart(2, '0');
    const a = g.portrait ? filmToPx(g, 34.3, 1.7, tilt) : filmToPx(g, 34.3, 22.3, tilt);
    const size = g.s * 1.35;
    ctx.translate(a[0], a[1]); ctx.rotate(tilt);
    ctx.font = `700 ${size}px ui-monospace, Menlo, Consolas, monospace`;
    try { ctx.letterSpacing = (size * 0.12) + 'px'; } catch (e) {}
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = 'rgba(255,90,20,0.9)'; ctx.shadowBlur = size * 0.45;
    ctx.fillStyle = 'rgba(255,120,40,0.85)';
    ctx.fillText(`'${yy} ${mm} ${dd}`, 0, 0);
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,190,120,0.35)';
    ctx.fillText(`'${yy} ${mm} ${dd}`, 0, 0);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 *  WebGL plumbing
 * ------------------------------------------------------------------ */
/* starts compiling straight away, but only waits for the result on first use */
function program(gl, fs) {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram(), v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, fs);
  gl.attachShader(p, v); gl.attachShader(p, f);
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  let U = null;
  return {
    use() {
      if (!U) {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || gl.getProgramInfoLog(p) || 'shader failed');
        U = {};
        for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
          const info = gl.getActiveUniform(p, i);
          U[info.name.replace(/\[0\]$/, '')] = [gl.getUniformLocation(p, info.name), info.type, info.size];
        }
      }
      gl.useProgram(p);
      return this;
    },
    /* sets the uniforms this shader has, and ignores the rest */
    set(vals) {
      for (const k in vals) {
        const u = U[k], v = vals[k];
        if (!u) continue;
        if (u[1] === gl.SAMPLER_2D) gl.uniform1i(u[0], v);
        else if (u[1] === gl.FLOAT) { if (u[2] > 1) gl.uniform1fv(u[0], v); else gl.uniform1f(u[0], v); }
        else if (u[1] === gl.FLOAT_VEC2) gl.uniform2fv(u[0], v);
        else if (u[1] === gl.FLOAT_VEC3) gl.uniform3fv(u[0], v);
        else gl.uniform4fv(u[0], v);
      }
      return this;
    },
    draw() { gl.drawArrays(gl.TRIANGLES, 0, 3); },
  };
}
function context(canvas, preserve) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: preserve, antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false });
  if (!gl) throw new Error('WebGL unavailable');
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.disable(gl.DITHER);
  return gl;
}
function texture(gl, unit, w, h, wrap, data) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w || 1, h || 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
  return t;
}

/* centred 3:2 crop of the (upright) source, as on a 35mm negative */
function cropFor(sw, sh, rot) {
  const uw = rot ? sh : sw, uh = rot ? sw : sh;
  const ar = uw >= uh ? 3 / 2 : 2 / 3;
  let cw = uw, ch = uh;
  if (cw / ch > ar) cw = ch * ar; else ch = cw / ar;
  return { uw, uh, cw, ch };
}

/* uniforms, grouped by what they depend on */
const lookU = (st) => ({
  uWB: st.wb, uTS: st.tS, uTH: st.tH, uGam: st.gam, uLift: st.lift, uMix: st.mix || [0.2126, 0.7152, 0.0722],
  uSat: st.sat, uCS: st.cs, uCH: st.ch, uMono: st.mono || 0, uBand: st.bands.flat(),
  uHalC: st.halC, uStainC: st.stainC || [1, 1, 1], uFade: st.fade, uBlack: st.black, uWhite: st.white,
  uHal: st.hal, uHalR: st.halR, uBloom: st.bloom, uVig: st.vig, uStain: st.stain,
  uCA: st.ca, uSoft: st.soft, uGrain: st.grain, uGrainSize: st.gsize, uCGrain: st.cgrain,
});
function filmU(st, fx, ow, oh) {
  const g = geom(st, ow, oh), leak = new Float32Array(8), col = new Float32Array(6);
  st.leaks.forEach(([side, pos, w, k, mix], i) => {
    leak.set([side, pos, w, k], i * 4);
    col.set([0, 1, 2].map(j => st.leakC[0][j] * (1 - mix) + st.leakC[1][j] * mix), i * 3);
  });
  return {
    uOut: [ow, oh], uPortrait: g.portrait ? 1 : 0, uTilt: fx.tilt, uView: g.v, uRef: g.s * 36 / 4000,
    uRebate: st.rebate, uHoleCol: st.holes, uFlakeCol: st.holes.map((v, i) => v * (st.mono ? 0.8 : [0.95, 0.72, 0.5][i])), uCorner: st.corner, uFrameEdge: st.real ? 0 : 1,
    uW0: fx.w0, uW1: fx.w1, uFilmX: fx.pos, uSeed: fx.seed,
    uLeak: leak, uLeakCol: col, uLeakSeed: [hash('leak', st.id) % 97, hash('leaky', st.id) % 89],
  };
}
function srcU(sw, sh, rot) {
  const c = cropFor(sw, sh, rot);
  return { uTexel: [1 / sw, 1 / sh], uRot: rot, uCropOff: [(c.uw - c.cw) / 2 / c.uw, (c.uh - c.ch) / 2 / c.uh], uCropScale: [c.cw / c.uw, c.ch / c.uh] };
}

/* ------------------------------------------------------------------ *
 *  Viewfinder renderer
 * ------------------------------------------------------------------ */
function createViewfinder(canvas) {
  const gl = context(canvas, false), P = {};
  for (const [k, fs] of Object.entries({ lut: LUT_FS, edge: EDGE_FS, leak: LEAK_FS, small: SMALL_FS, glow: GLOW_FS, view: VIEW_FS })) P[k] = program(gl, fs);
  const r = mulberry32(7), noise = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < noise.length; i++) noise[i] = r() * 256;
  const T = { tex: 0, lut: 1, edge: 2, leak: 3, small: 4, glow: 5, noise: 6 };
  const tex = {}, fbo = {}, size = {};
  for (const k in T) tex[k] = k === 'noise' ? texture(gl, T.noise, 256, 256, gl.REPEAT, noise) : texture(gl, T[k]);
  const target = (k, w, h) => {
    if (!fbo[k]) fbo[k] = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[k]);
    if (size[k] !== w + 'x' + h) {
      gl.activeTexture(gl.TEXTURE0 + T[k]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[k], 0);
      size[k] = w + 'x' + h;
    }
    gl.viewport(0, 0, w, h);
  };
  let sw = 0, sh = 0, small = [1, 1], glow = [1, 1], lutFor = null, leakFor = '', edgeFor = '';
  return {
    gl, ready: () => sw > 0,
    /* a new camera frame */
    upload(video) {
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      if (sw !== video.videoWidth || sh !== video.videoHeight) {
        sw = video.videoWidth; sh = video.videoHeight;
        const fit = (n) => { const k = n / Math.max(sw, sh); return [Math.max(1, Math.round(sw * k)), Math.max(1, Math.round(sh * k))]; };
        small = fit(320); glow = fit(128);
      }
      return this;
    },
    draw(st, fx, expo, grainSeed) {
      const w = canvas.width, h = canvas.height, look = lookU(st), film = filmU(st, fx, w, h);
      if (lutFor !== st) { target('lut', 1024, 32); P.lut.use().set(look).set({ uOut: [1024, 32] }).draw(); lutFor = st; }
      const leakKey = [st.id, !!st.real, w, h, st.stain ? fx.seed : '', fx.tilt].join();
      if (leakFor !== leakKey) { target('leak', w, h); P.leak.use().set(film).draw(); leakFor = leakKey; }
      const edgeKey = [st.id, !!st.real, w, h, fx.seed, fx.pos, fx.tilt].join();
      if (edgeFor !== edgeKey) { target('edge', w, h); P.edge.use().set(film).draw(); edgeFor = edgeKey; }
      target('small', small[0], small[1]); P.small.use().set({ uTex: T.tex, uOut: small }).draw();
      target('glow', glow[0], glow[1]); P.glow.use().set({ uTex: T.small, uOut: glow, uHalR: st.halR }).draw();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      P.view.use().set(look).set(film).set(srcU(sw, sh, 0)).set({
        uTex: T.tex, uLut: T.lut, uEdge: T.edge, uLeakTex: T.leak, uSmall: T.small, uGlow: T.glow, uNoise: T.noise,
        uExpo: expo || 0, uSeed: grainSeed }).draw();
    },
  };
}

/* ------------------------------------------------------------------ *
 *  Developer: turns a captured picture into the finished JPEG.
 *  job: { bmp, rot, id, mode, roll, n, time (ms), expo }
 * ------------------------------------------------------------------ */
const newCanvas = (w, h) => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
const breathe = () => new Promise(r => setTimeout(r, 0));
let dev = null;
function developer() {
  if (dev && !dev.gl.isContextLost()) return dev;
  const canvas = newCanvas(1, 1), gl = context(canvas, true), prog = program(gl, DEVELOP_FS);
  texture(gl, 0);
  const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  dev = { canvas, gl, prog, maxTex: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192),
          maxOut: Math.min(vp[0], vp[1], gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), 8192) };
  return dev;
}
async function develop(job) {
  const { gl, canvas, prog, maxTex, maxOut } = developer();
  const stock = byId(job.id, job.mode), rot = job.rot || 0;
  let bmp = job.bmp, sw = bmp.width, sh = bmp.height;
  if (Math.max(sw, sh) > maxTex) {
    const s = maxTex / Math.max(sw, sh);
    const nb = await createImageBitmap(bmp, { resizeWidth: Math.floor(sw * s), resizeHeight: Math.floor(sh * s), resizeQuality: 'high' });
    bmp.close(); bmp = nb; sw = bmp.width; sh = bmp.height;
  }
  /* the frame keeps the source's resolution; the film edge adds to it */
  const c = cropFor(sw, sh, rot), portrait = c.uh > c.uw, v = viewOf(stock);
  const ppm = Math.max(c.cw, c.ch) / 36;
  const lw = (v[2] - v[0]) * ppm, lh = (v[3] - v[1]) * ppm;
  let ow = Math.round(portrait ? lh : lw), oh = Math.round(portrait ? lw : lh);
  const fit = (s) => { if (s < 1) { ow = Math.floor(ow * s); oh = Math.floor(oh * s); } canvas.width = ow; canvas.height = oh; };
  fit(maxOut / Math.max(ow, oh));
  if (gl.drawingBufferWidth < ow || gl.drawingBufferHeight < oh) fit(Math.min(gl.drawingBufferWidth / ow, gl.drawingBufferHeight / oh));

  gl.activeTexture(gl.TEXTURE0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  bmp.close();
  const fx = frameFx(stock, job.roll, job.n);
  gl.viewport(0, 0, ow, oh);
  prog.use().set(lookU(stock)).set(filmU(stock, fx, ow, oh)).set(srcU(sw, sh, rot)).set({
    uTex: 0, uExpo: job.expo || 0, uScrA: fx.scrA, uScrB: fx.scrB, uCut: fx.cut, uCutK: fx.cutK, uDust: fx.dust,
    uHair: fx.hair, uRing: fx.ring, uKink: fx.kink });
  /* in strips, so the viewfinder gets its turn on the graphics chip */
  gl.enable(gl.SCISSOR_TEST);
  const strips = Math.max(1, Math.round(ow * oh / 8e5)), dot = new Uint8Array(4), inWorker = typeof document === 'undefined';
  for (let i = 0; i < strips; i++) {
    const a = Math.floor(oh * i / strips), b = Math.floor(oh * (i + 1) / strips);
    gl.scissor(0, a, ow, b - a); prog.draw();
    if (inWorker) gl.readPixels(0, a, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); else gl.flush();   // wait for it, rather than queueing them all at once
    await breathe();
  }
  gl.disable(gl.SCISSOR_TEST);

  /* edge printing and date stamp go on in 2D, then encode */
  const out = newCanvas(ow, oh), ctx = out.getContext('2d'), when = new Date(job.time);
  ctx.drawImage(canvas, 0, 0);
  if (gl.isContextLost()) throw new Error('graphics context lost');
  drawOverlay(ctx, ow, oh, stock, fx, when);
  const blob = out.convertToBlob ? await out.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    : await new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('encode failed')), 'image/jpeg', 0.92));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);   // free GPU memory
  canvas.width = canvas.height = 1; out.width = out.height = 1;
  return stamp(blob, when, stock);
}

/* EXIF: when it was taken and with which camera, so galleries sort it right
 * even if the photo waited on the roll before it was saved */
function stamp(blob, d, st) {
  const p = (n) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}:${p(d.getMonth() + 1)}:${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  const camera = `35 ${st.name}`;
  const heap = [], put = (s) => { const at = heap.length; for (const c of s + '\0') heap.push(c.charCodeAt(0) & 127); if (heap.length & 1) heap.push(0); return at; };
  const cam = put(camera), when = put(date), base = 8 + 2 + 3 * 12 + 4 + 2 + 12 + 4;    // header, IFD0, Exif IFD
  const b = [0x4D, 0x4D, 0, 42, 0, 0, 0, 8], u16 = (n) => b.push(n >> 8 & 255, n & 255), u32 = (n) => { u16(n >>> 16); u16(n & 65535); };
  const tag = (id, type, count, val) => { u16(id); u16(type); u32(count); u32(val); };
  u16(3);
  tag(0x0110, 2, camera.length + 1, base + cam); tag(0x0132, 2, date.length + 1, base + when); tag(0x8769, 4, 1, 8 + 2 + 36 + 4);
  u32(0);
  u16(1); tag(0x9003, 2, date.length + 1, base + when); u32(0);
  const body = [0x45, 0x78, 0x69, 0x66, 0, 0, ...b, ...heap], n = body.length + 2;
  return new Blob([new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, n >> 8, n & 255, ...body]), blob.slice(2)], { type: 'image/jpeg' });
}

self.Film = { STOCKS, WEAR, FRAMES, byId, realOf, frameFx, wearFor, filmPos, viewOf, geom, drawOverlay, createViewfinder, developer, develop, clamp, DEG };
})();

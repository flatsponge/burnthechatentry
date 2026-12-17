import { Model, colors as c, TAU, type Point } from "./model.js";
import { tracks } from "./track.js";

/** Deterministic placement so the same program always gets the same three-dimensional set. */
function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function bench(m: Model) {
  m.slab([0, -.68, 0], [13.56, .34, 8.64], 1.38, c.deep, .1);
  m.slab([0, -.485, 0], [13.56, .055, 8.66], 1.38, c.gold, .014);
  m.slab([0, -.33, 0], [13.55, .26, 8.66], 1.38, c.teal, .065);
  m.slab([0, -.182, 0], [13.47, .118, 8.57], 1.32, c.oak, .033);
  m.slab([0, -.078, 0], [13.42, .16, 8.52], 1.32, c.grass, .06);
  for (const x of [-5, 5]) {
    for (const z of [-3.03, 3.03]) {
      m.cylinder([x, -.86, z], .55, .23, c.deep);
      m.cylinder([x, -.91, z], .57, .048, c.gold);
    }
    m.cylinder([x, -.332, -4.34], .08, .034, c.gold, .08, 12, Math.PI / 2);
    m.box([x, -.332, -4.36], [.09, .016, .012], c.bark, 0, .45);
  }
  for (let i = 0; i < 6; i++) m.box([4 - i * .165, -.332, -4.335], [.082, .147, .017], c.deep, 0, .25);
  m.box([-3.75, -.343, -4.335], [1.72, .225, .03], c.gold);
  for (let i = 0; i < 15; i++) m.box([-4.47 + .102 * i, -.343, -4.353], [.018, i % 5 ? .068 : .14, .005], c.bark);
}

function creek(m: Model) {
  const rand = random(247);
  const center = (z: number) => .51 + .54 * Math.sin(-z * .79) + .11 * Math.cos(z * 1.55);
  const width = (z: number) => 1.02 + .48 * (.5 + .5 * Math.sin(z * 2.1));
  const rows = 58;
  for (const [w, y, color] of [[.39, .009, c.meadow], [.22, .016, c.shallows], [0, .025, c.water]] as const) {
    const banks: [Point, Point][] = [];
    for (let i = 0; i <= rows; i++) {
      const z = -4.25 + 8.5 * i / rows, x = center(z), r = (width(z) + w) / 2;
      banks.push([[x - r, y, z], [x + r, y, z]]);
    }
    m.strip(banks, color);
  }
  for (let i = 0; i < rows; i++) {
    const z = -4.18 + i / rows * 8.36;
    if (i % 3 === 0) m.slab([center(z) - .38 + rand() * .69, .035, z], [.12 + rand() * .31, .008, .028], .012, c.froth, .002, 2);
    if (i % 2) {
      const size = .073 + rand() * .18;
      const x = center(z) + (width(z) / 2 + rand() * .17) * (rand() < .5 ? -1 : 1);
      m.ball([x, .021, z], [size, size * .85, size * 1.32], rand() > .5 ? c.stone : c.chrome, 3);
    }
  }
  m.box([center(-4.18), -.05, -4.255], [width(-4.18), .11, .02], c.water);
}

function cedar(m: Model, x: number, y: number, z: number, s: number, warm = false) {
  m.cylinder([x + .055 * s, y + .01, z + .085 * s], .34 * s, .012, "#729855", .34 * s, 11);
  m.cylinder([x, y + .21 * s, z], .073 * s, .42 * s, c.bark, .06 * s, 8);
  for (let i = 0; i < 3; i++) {
    const radius = (.44 - i * .075) * s;
    const p: Point = [x, y + (.54 + i * .273) * s, z];
    const color = warm ? ["#B75E28", "#D8772B", "#F29E30"][i] : [c.spruce, c.pine, c.green][i];
    m.cylinder(p, radius, (.71 - i * .045) * s, color, .026 * s, 9);
  }
}

function hills(m: Model) {
  m.slab([-3.72, .165, 3.30], [4.18, .365, 1.67], .815, c.green, .1);
  m.slab([-3.68, .417, 3.42], [3.35, .25, 1.47], .68, c.grass, .083);
  m.slab([-3.23, .135, .63], [2.59, .27, 1.79], .87, c.green, .072);
  m.slab([3.33, .075, .04], [2.63, .15, 1.83], .87, c.meadow, .051);
  for (const [x, y, z, s, warm] of [
    [-5.78, 0, 2.75, 1.08], [-5.38, .29, 3.4, .78], [-4.87, .54, 3.65, 1.12], [-4.37, .54, 3.06, .99, 1],
    [-3.82, .54, 3.56, 1.41], [-3.11, .54, 3.16, .94], [-2.6, .51, 3.52, .91], [-1.95, .32, 3.19, .77],
    [-4.15, .24, .65, .84], [-3.43, .27, .38, 1.13], [-2.83, .25, .95, .63, 1], [-2.4, .24, .37, .73],
    [-4.5, .02, -.92, .62], [-4.02, .02, -1.5, .8, 1],
    [2.36, .11, .12, .58], [2.96, .13, .42, 1.03, 1], [3.55, .15, -.27, .78],
    [3.98, .12, .35, .63], [4.36, .12, -.31, .93], [4.73, .03, 3.54, 1.11], [5.22, .01, 3.18, .73],
    [5.67, .02, 2.34, .7, 1], [5.74, 0, -2.82, .79], [5.04, 0, -3.36, .65], [4.42, 0, -3.71, .49],
    [-5.29, 0, -3.14, .72], [-5.94, .01, -2.49, .53], [-4.68, .01, -3.53, .44]
  ]) cedar(m, x, y, z, s, !!warm);

  const rand = random(373);
  for (let i = 0; i < 135; i++) {
    const x = -5.87 + rand() * 11.74, z = rand() > .4 ? -3.89 + rand() * .6 : -.69 + rand() * 1.7;
    if (x > -.52 && x < 1.72 || z > -1 && Math.abs(x) > 5) continue;
    const s = .07 + rand() * .19;
    m.ball([x, .018, z], [s, s * .76, s * .9], rand() < .055 ? c.signal : rand() < .52 ? c.meadow : "#78A756", 2);
  }
}

function depot(m: Model) {
  const x = 3.02, z = 3.31;
  m.slab([x, .124, z], [3.34, .25, 1.7], .135, c.stone);
  m.slab([x, .272, z], [3.38, .082, 1.73], .135, c.wheat);
  m.box([x, .78, z], [2.21, .94, 1.04], c.white);
  m.box([x, .4, z], [2.24, .2, 1.08], c.burgundy);
  for (const dx of [-.82, -.435, .435, .82]) {
    m.box([x + dx, .845, z - .53], [.273, .406, .052], c.teal);
    m.box([x + dx, .839, z - .56], [.21, .326, .012], c.signal);
    m.box([x + dx, .85, z - .573], [.02, .34, .016], c.bark);
    m.box([x + dx, .885, z - .573], [.22, .022, .016], c.bark);
  }
  m.box([x, .67, z - .541], [.36, .735, .065], c.teal);
  m.box([x, .788, z - .577], [.226, .265, .02], c.signal);
  for (const side of [-1, 1]) {
    m.box([x, 1.425, z + side * .343], [2.52, .103, .836], c.coral, 0, 0, side * .5);
    for (let i = 0; i < 14; i++) m.box([x - 1.192 + .184 * i, 1.468, z + side * .343], [.029, .047, .834], c.burgundy, 0, 0, side * .5);
    m.box([x + 1.109 * side, 1.261, z], [.069, .661, .661], c.wheat, 0, 0, TAU / 8);
    m.box([x + 1.113 * side, .84, z], [.067, .409, .344], c.teal);
    m.box([x + 1.154 * side, .84, z], [.026, .32, .265], c.signal);
  }
  m.box([x, 1.651, z], [2.61, .115, .115], c.coral);
  m.box([x + .71, 1.61, z + .22], [.213, .549, .238], c.burgundy);
  m.box([x + .71, 1.89, z + .22], [.278, .083, .29], c.slate);
  // Clock, canopy, posts.
  m.box([x, 1.119, z - .694], [2.74, .06, .439], c.teal, 0, 0, -.07);
  for (const dx of [-1.2, 1.2]) m.cylinder([x + dx, .716, z - .72], .034, .85, c.teal);
  m.cylinder([x, 1.301, z - .87], .207, .103, c.teal, .207, 24, Math.PI / 2);
  m.cylinder([x, 1.301, z - .928], .157, .02, c.white, .157, 24, Math.PI / 2);
  m.box([x + .026, 1.338, z - .948], [.025, .119, .012], c.teal, 0, -.49);
  m.box([x - .041, 1.311, z - .951], [.089, .022, .015], c.teal, 0, -.27);
}

function tower(m: Model) {
  const x = -4.89, z = -.123;
  for (const a of [-.263, .263]) for (const b of [-.263, .263]) {
    m.box([x + a, .588, z + b], [.091, 1.18, .093], c.bark);
    m.beam([x + a, .19, z + b], [x - a, 1.085, z + b], .044, .057, c.oak);
    m.beam([x + a, .19, z + b], [x + a, 1.085, z - b], .044, .057, c.oak);
  }
  m.cylinder([x, 1.46, z], .448, .73, c.oak, .448, 16);
  for (const y of [1.124, 1.472, 1.797]) m.cylinder([x, y, z], .461, .066, c.slate);
  m.cylinder([x, 1.976, z], .565, .318, c.burgundy, .055);
  m.ball([x, 2.152, z], [.16, .16, .16], c.signal);
}

export function landscape() {
  const m = new Model();
  bench(m); creek(m); hills(m); tracks(m); depot(m); tower(m);
  // Device posts. The display itself is a real independently pickable Babylon mesh.
  for (const x of [-.93, .57]) {
    m.cylinder([x, .637, 3.49], .078, 1.29, c.teal, .078, 12);
    m.cylinder([x, .085, 3.49], .165, .177, c.slate);
    m.cylinder([x, .205, 3.49], .112, .13, c.gold);
  }
  return m;
}

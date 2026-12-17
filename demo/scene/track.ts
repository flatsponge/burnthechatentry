import { Model, type Point, colors as c } from "./model.js";

export type Route = "river" | "ridge";
export const STRAIGHT = 7.1, RADIUS = 2.45, ARC = Math.PI * RADIUS;
export const LOOP = 2 * (STRAIGHT + ARC);
export const railTop = .205;
const front = -2.75;
export const wrap = (d: number) => (d % LOOP + LOOP) % LOOP;

/** Common return path and a smoothly diverging grade. Distance zero is the turnout. */
export function sample(d: number, route: Route): Point {
  d = wrap(d);
  if (d < STRAIGHT) {
    const t = d / STRAIGHT;
    const rise = route === "ridge" ? Math.sin(Math.PI * t) ** 2 : 0;
    return [d - STRAIGHT / 2, railTop + rise * .79, front + rise * 2.83];
  }
  d -= STRAIGHT;
  if (d < ARC) return [STRAIGHT / 2 + Math.sin(d / RADIUS) * RADIUS, railTop, front + RADIUS * (1 - Math.cos(d / RADIUS))];
  d -= ARC;
  if (d < STRAIGHT) return [STRAIGHT / 2 - d, railTop, front + RADIUS * 2];
  d -= STRAIGHT;
  return [-STRAIGHT / 2 - Math.sin(d / RADIUS) * RADIUS, railTop, front + RADIUS * (1 + Math.cos(d / RADIUS))];
}

export function sampleOffset(d: number, route: Route, offset: number, dy = 0): Point {
  const [x, y, z] = sample(d, route), q = sample(d + .005, route);
  const a = Math.atan2(q[2] - z, q[0] - x);
  return [x - Math.sin(a) * offset, y + dy, z + Math.cos(a) * offset];
}

export function tracks(m: Model) {
  for (const route of ["river", "ridge"] as const) {
    const ridge = route === "ridge";
    const length = ridge ? STRAIGHT : LOOP;
    const at = (d: number, offset: number, dy: number) => sampleOffset(d, route, offset, dy);
    const n = Math.ceil(length * 6.7);
    for (let i = 0; i < n; i++) {
      const a = i * length / n, b = (i + 1) * length / n;
      const bridge = !ridge && a > 3.38 && a < 5.57;
      if (!bridge) m.beam(at(a, 0, -.142), at(b, 0, -.142), .81, .15, ridge ? c.stone : "#B7A684");
      if (ridge && i % 4 === 0 && a > .28 && a < STRAIGHT - .28) {
        const [x, y, z] = sample(a, route);
        m.cylinder([x, (y - .14) / 2, z], .265, y - .14, "#9C9076", .235, 12);
        m.cylinder([x, .069, z], .315, .13, c.stone, .29, 12);
      }
      if (!(ridge && (a < .11 || a > STRAIGHT - .11))) {
        if (i % 2 === 0 && (!ridge || a > .55 && a < STRAIGHT - .55)) m.beam(at(a, -.345, -.075), at(a, .345, -.075), .113, .063, c.bark);
        for (const side of [-.214, .214]) {
          m.beam(at(a, side, -.04), at(b, side, -.04), .07, .07, c.slate);
          m.beam(at(a, side, -.003), at(b, side, -.003), .048, .02, c.chrome);
        }
      }
    }
  }
  // Coral truss over the creek.
  for (const z of [-3.18, -2.32]) {
    m.box([1, .055, z], [2.24, .14, .102], c.burgundy);
    for (let i = 0; i <= 4; i++) {
      const x = -.075 + i * .535;
      m.box([x, .315, z], [.067, .5, .068], c.coral);
      if (i < 4) {
        m.beam([x, .1, z], [x + .2675, .56, z], .047, .05, c.coral);
        m.beam([x + .2675, .56, z], [x + .535, .1, z], .047, .05, c.coral);
      }
    }
    m.box([1, .565, z], [2.22, .082, .082], c.coral);
  }
}

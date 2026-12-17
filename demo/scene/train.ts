import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { Model, type Point, colors as c } from "./model.js";
import { sample, wrap, STRAIGHT, type Route } from "./track.js";

function coach(loco: boolean) {
  const m = new Model();
  const paint = loco ? c.coral : "#E5A23F";
  m.slab([0, .162, 0], [1.48, .155, .663], .101, c.deep);
  m.slab([0, .333, 0], [1.418, .28, .65], .14, paint, .04);
  m.slab([0, .486, 0], [1.431, .074, .657], .143, c.white, .018);
  m.slab([0, .653, 0], [1.415, .313, .642], .145, c.white, .033);
  m.slab([0, .837, 0], [1.471, .182, .694], .16, loco ? paint : c.white, .058);
  m.slab([-.212, .967, 0], [.568, .107, .395], .08, c.chrome, .025);
  for (const side of [-1, 1]) {
    for (const x of [-.48, -.156, .161, .473]) {
      m.box([x, .649, side * .32], [.229, .214, .021], c.teal);
      m.box([x, .702, side * .335], [.193, .039, .01], "#579695");
    }
    for (const x of [-.447, .447]) {
      m.cylinder([x, .113, side * .239], .118, .109, c.deep, .118, 16, Math.PI / 2);
      m.cylinder([x, .113, side * .3], .063, .033, c.steel, .063, 12, Math.PI / 2);
    }
    m.box([side * .699, .653, 0], [.038, .211, .408], c.teal);
    m.box([side * .742, .167, 0], [.101, .106, .482], c.slate);
    if (loco) m.cylinder([.715, .346, side * .17], .066, .044, c.signal, .066, 12, 0, Math.PI / 2);
  }
  if (loco) {
    m.cylinder([.442, .94, 0], .077, .143, c.teal);
    m.cylinder([.442, 1.04, 0], .115, .075, c.slate);
  }
  return m;
}

export class Train {
  readonly cars: Mesh[];
  private position = 2.11;
  private history: { d: number; route: Route }[] = [];
  private selected: Route = "river";
  private last = 2.11;
  speed = 54;

  constructor(scene: Scene) {
    this.cars = [coach(true).mesh("Motor car", scene), coach(false).mesh("Trailer", scene)];
  }

  get route() { return this.selected; }
  get distance() { return this.position; }
  get onTrack() { return this.history.at(-1)?.route ?? "river"; }
  choose(route: Route) { this.selected = route; }

  tick(dt: number) {
    this.last = this.position;
    this.position = wrap(this.position + Math.max(0, Math.min(this.speed, 100)) * dt * .066);
    if (this.position < this.last || !this.history.length) this.history.push({ d: 0, route: this.selected });
    if (this.history.length > 2) this.history.shift();
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const d = this.position - i * 1.57;
      const branch = d < 0 ? this.history.at(-2)?.route : this.onTrack;
      const at = (offset: number): Point => sample(d + offset, branch ?? "river");
      const p = at(-.012), q = at(.012), pos = at(0);
      car.position.set(...pos);
      car.rotation.y = -Math.atan2(q[2] - p[2], q[0] - p[0]);
      car.rotation.z = Math.atan2(q[1] - p[1], Math.hypot(q[0] - p[0], q[2] - p[2]));
    }
  }

  get queued() { return this.position < STRAIGHT && this.selected !== this.onTrack; }
}

import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Model, colors as c, type Point } from "./model.js";
import { sampleOffset, STRAIGHT, type Route } from "./track.js";

const locations: Point[] = [[-3.39, .035, -3.49], [-2.74, .035, -1.77]];

function lamp(scene: Scene, position: Point) {
  const m = new Model();
  m.ball(position, [.157, .157, .093], "#FFFFFF", 7);
  const mesh = m.mesh("Signal lamp", scene);
  const mat = mesh.material as StandardMaterial;
  mat.disableLighting = true;
  return mat;
}

export function buildSignals(scene: Scene) {
  const body = new Model();
  const lamps = locations.map(([x, y, z]) => {
    body.cylinder([x, y + .076, z], .173, .153, c.slate);
    body.cylinder([x, y + .62, z], .053, 1.24, c.white);
    for (let i = 0; i < 3; i++) body.cylinder([x, y + .211 + .29 * i, z], .056, .136, c.teal);
    body.slab([x, y + 1.148, z], [.298, .552, .185], .08, c.deep);
    body.box([x, y + 1.438, z - .017], [.355, .055, .312], c.slate);
    return [lamp(scene, [x, y + 1.255, z - .099]), lamp(scene, [x, y + 1.04, z - .099])];
  });
  const signs = body.mesh("Signal boxes", scene);
  const pivot = new Model();
  pivot.box([.387, 0, 0], [.79, .056, .089], c.signal);
  pivot.cylinder([0, .021, 0], .085, .055, c.chrome);
  const selector = pivot.mesh("Moving turnout blade", scene);
  selector.position.set(-3.572, .207, -2.75);

  const paths = (["river", "ridge"] as const).map(route => {
    const m = new Model();
    for (let d = .46; d < STRAIGHT - .34; d += .367) {
      const p = sampleOffset(d, route, 0, -.014);
      m.cylinder(p, .066, .021, "#FFFFFF", .066, 10);
    }
    const mesh = m.mesh(route + " point lights", scene);
    const mat = mesh.material as StandardMaterial;
    mat.disableLighting = true; mat.emissiveColor = new Color3(1, .782, .26);
    return mesh;
  });

  let target = 0;
  return {
    signs, selector,
    select(route: Route, lights: boolean) {
      const chosen = route === "river" ? 0 : 1;
      target = chosen ? -.486 : 0;
      for (let i = 0; i < lamps.length; i++) {
        lamps[i][0].emissiveColor = Color3.FromHexString(i === chosen ? "#31484B" : "#FF5036");
        lamps[i][1].emissiveColor = Color3.FromHexString(i === chosen ? "#A9FF86" : "#2D4342");
        paths[i].setEnabled(lights && i === chosen);
      }
    },
    tick(dt: number) { selector.rotation.y += (target - selector.rotation.y) * (1 - Math.exp(-14 * dt)); }
  };
}

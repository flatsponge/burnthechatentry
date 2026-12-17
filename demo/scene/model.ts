import { CreateBoxVertexData } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { CreateCylinderVertexData } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { CreateSphereVertexData } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import type { Scene } from "@babylonjs/core/scene.js";

export type Point = [number, number, number];
export const TAU = Math.PI * 2;
export const v = (p: Point) => new Vector3(...p);
export const colors = {
  teal: "#193C40", deep: "#10272D", steel: "#637475", chrome: "#CAD0B4", slate: "#31474E",
  coral: "#E74F30", orange: "#FF7639", burgundy: "#8C3624", signal: "#FFCC58", gold: "#D49A45",
  white: "#FFF3DA", wheat: "#ECD3A0", wood: "#99603C", oak: "#C78046", bark: "#5B4238",
  grass: "#98BA67", meadow: "#BDCB77", green: "#407950", spruce: "#185B48", pine: "#2E7050",
  water: "#36ADAF", shallows: "#6DCBC0", froth: "#C2ECE0", stone: "#A79F86"
};

/**
 * A tiny solid modeller for the example only. Bake static details into vertex colours and
 * one indexed mesh; no downloaded assets, per-sleeper draw calls, or runtime CSG.
 */
export class Model {
  private positions: number[] = [];
  private indices: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private colorCache = new Map<string, Color3>();

  emit(data: VertexData, color: string, point: Point, rotation?: Quaternion) {
    const pos = data.positions!, normal = data.normals!;
    const base = this.positions.length / 3;
    const rgb = this.colorCache.get(color) ?? Color3.FromHexString(color);
    this.colorCache.set(color, rgb);
    const p = new Vector3(), n = new Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      p.set(pos[i], pos[i + 1], pos[i + 2]);
      n.set(normal[i], normal[i + 1], normal[i + 2]);
      if (rotation) { p.rotateByQuaternionToRef(rotation, p); n.rotateByQuaternionToRef(rotation, n); }
      this.positions.push(p.x + point[0], p.y + point[1], p.z + point[2]);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(rgb.r, rgb.g, rgb.b, 1);
    }
    for (const i of data.indices!) this.indices.push(i + base);
  }

  box(p: Point, size: Point, color: string, yaw = 0, roll = 0, pitch = 0) {
    this.emit(CreateBoxVertexData({ width: size[0], height: size[1], depth: size[2] }), color, p,
      yaw || pitch || roll ? Quaternion.RotationYawPitchRoll(yaw, pitch, roll) : undefined);
  }

  /** A rounded, bevelled extrusion; five rings catch a warm highlight along the upper edge. */
  slab(p: Point, size: Point, radius: number, color: string, bevel = .025, steps = 6) {
    const [width, height, depth] = size;
    const r = Math.min(radius, width / 2, depth / 2);
    const edge = Math.min(bevel, height * .34, r * .83);
    const pos: number[] = [], indices: number[] = [], normals: number[] = [];
    const count = 4 * (steps + 1);
    const rings = [
      [-height / 2, edge], [-height / 2 + edge, 0],
      [height / 2 - edge, 0], [height / 2 - edge * .25, edge * .25], [height / 2, edge]
    ];
    for (let j = 0; j < rings.length; j++) {
      const [y, shrink] = rings[j];
      for (let corner = 0; corner < 4; corner++) {
        const x = (corner === 0 || corner === 3 ? 1 : -1) * (width / 2 - r);
        const z = (corner < 2 ? 1 : -1) * (depth / 2 - r);
        for (let i = 0; i <= steps; i++) {
          const a = (corner + i / steps) * TAU / 4;
          const ca = Math.cos(a), sa = Math.sin(a);
          pos.push(x + ca * (r - shrink), y, z + sa * (r - shrink));
          const vertical = [-1, 0, 0, .707, 1][j];
          const horiz = Math.sqrt(1 - vertical * vertical);
          normals.push(ca * horiz, vertical, sa * horiz);
          if (j) {
            const b = (j - 1) * count + corner * (steps + 1) + i;
            const next = (j - 1) * count + ((b + 1) % count);
            indices.push(b, next, b + count, next, next + count, b + count);
          }
        }
      }
    }
    const top = count * (rings.length - 1);
    for (let i = 1; i < count - 1; i++) indices.push(0, i + 1, i, top, top + i, top + i + 1);
    const data = new VertexData();
    data.positions = pos; data.indices = indices; data.normals = normals;
    this.emit(data, color, p);
  }

  cylinder(p: Point, radius: number, h: number, color: string, top = radius, sides = 16, tilt = 0, roll = 0) {
    this.emit(CreateCylinderVertexData({
      height: h, diameterBottom: radius * 2, diameterTop: top * 2, tessellation: sides
    }), color, p, tilt || roll ? Quaternion.RotationYawPitchRoll(0, tilt, roll) : undefined);
  }

  ball(p: Point, size: Point, color: string, segments = 5) {
    this.emit(CreateSphereVertexData({ diameterX: size[0], diameterY: size[1], diameterZ: size[2], segments }), color, p);
  }

  beam(a: Point, b: Point, width: number, height: number, color: string) {
    const diff = v(b).subtract(v(a)), center = v(a).add(v(b)).scale(.5);
    this.box([center.x, center.y, center.z], [diff.length() + .005, height, width], color,
      -Math.atan2(diff.z, diff.x), Math.atan2(diff.y, Math.hypot(diff.x, diff.z)));
  }

  /** Joined strips avoid stair-stepped water banks and cracks along curved rails. */
  strip(rows: [Point, Point][], color: string) {
    const data = new VertexData(), positions: number[] = [], indices: number[] = [], normals: number[] = [];
    for (const [i, [left, right]] of rows.entries()) {
      positions.push(...left, ...right);
      normals.push(0, 1, 0, 0, 1, 0);
      if (i) {
        const n = i * 2;
        indices.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    }
    data.positions = positions; data.normals = normals; data.indices = indices;
    this.emit(data, color, [0, 0, 0]);
  }

  mesh(name: string, scene: Scene) {
    const data = new VertexData();
    data.positions = this.positions; data.indices = this.indices;
    data.normals = this.normals; data.colors = this.colors;
    const mesh = new Mesh(name, scene);
    data.applyToMesh(mesh);
    const material = new StandardMaterial(name + " • satin", scene);
    material.specularColor = new Color3(.035, .04, .035);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }
}

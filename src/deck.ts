import "@babylonjs/core/Culling/ray.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { OpenUIMessage } from "./message.js";
import { layout, type Box } from "./layout.js";
import { attachMesh, type BabylonSurface, type SurfaceOptions } from "./surface.js";

export interface DeckOptions {
  /** Dimensions in scene units. Local negative Z faces the player. */
  width: number;
  height: number;
  /** Logical width used to resolve Row wrapping; default 420. */
  logicalWidth?: number;
  keyboard?: boolean;
  surface?: Pick<SurfaceOptions, "theme">;
  onFocus?: (key?: DeckKey) => void;
  onPress?: (key: DeckKey) => void;
}

export interface DeckKey {
  readonly path: string;
  readonly mesh: Mesh;
  readonly face: Mesh;
  box: Box;
}

type Key = DeckKey & {
  label: DynamicTexture;
  size: string;
  painted: string;
  travel: number;
};

type Placement = { box: Box; path: string; x: number; y: number };

/** Traverse the same measured tree as the GUI. A form, text, field, chart or overflow
 * gets a full pickable GUI surface; never silently drop siblings to fit hardware. */
function placeKeys(message: OpenUIMessage, width: number) {
  const keys: Placement[] = [];
  let fits = true;
  function take(box: Box, path = "", x = 0, y = 0) {
    path += "/" + box.id; x += box.x; y += box.y;
    if (box.kind === "button" && !box.selectRole && !box.escape && message.library.components[box.node?.typeName ?? ""]?.component === "button") {
      keys.push({ box, path, x, y });
      return;
    }
    const kind = box.node && message.library.components[box.node.typeName]?.component;
    if (box.kind !== "box" || (kind && !["card", "stack", "row", "buttons"].includes(kind))) fits = false;
    for (const child of box.children) take(child, path, x, y);
  }
  take(layout(message, width));
  const rows = new Set(keys.map(k => k.y)).size;
  return fits && rows <= 2 && keys.length <= 6 ? keys : null;
}

// A retaining ring, dark well, and bevelled key in one mesh. Label is a separate
// plane so changing text, active state or focus doesn't re-upload geometry.
function mould(mesh: Mesh, w: number, h: number, d: number) {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], colors: number[] = [];
  const n = 36;
  const rings = [
    [0, .06, "#171820"], [.1, 0, "#281C26"], [.24, .025, "#624D47"],
    [.29, .065, "#F7E5BC"], [.3, .11, "#F1BE72"], [.34, .15, "#3D2526"],
    [.42, .17, "#302333"], [.81, .17, "#922F23"], [.94, .195, "#FFE6CA"], [1, .24, "#FFFDEF"]
  ] as const;
  for (const [j, [depth, inset, hex]] of rings.entries()) {
    const color = Color3.FromHexString(hex);
    const r = Math.min(w, h) * .32;
    const radius = r - inset * Math.min(w, h) * .4;
    for (let i = 0; i < n; i++) {
      const q = Math.floor(i / 9);
      const angle = (q + (i % 9) / 8) * Math.PI / 2;
      const x = Math.cos(angle), y = Math.sin(angle);
      positions.push((q === 0 || q === 3 ? 1 : -1) * (w / 2 - r) + x * radius,
        (q < 2 ? 1 : -1) * (h / 2 - r) + y * radius, -depth * d);
      normals.push(x * .45, y * .45, -.89);
      colors.push(color.r, color.g, color.b, 1);
      const a = i + j * n, b = (i + 1) % n + j * n;
      if (j) indices.push(a - n, b - n, a, b - n, b, a);
    }
  }
  const vertices = new VertexData();
  Object.assign(vertices, { positions, indices, normals, colors });
  vertices.applyToMesh(mesh);
}

/** Physical keyboard surface. Translates OpenUI boxes, not raw strings or domain state.
 * A focusable engine canvas owns keyboard events. No global document key listeners. */
export class BabylonDeck {
  readonly root: TransformNode;
  readonly display: Mesh;
  private items = new Map<string, Key>();
  private fallback?: BabylonSurface;
  private release: () => void;
  private input = true;
  private focused?: string;
  private hover?: string;
  private held?: { item: Key; pointer: number; action: string };
  private pending = false;
  private base: StandardMaterial;
  private lastPress = -Infinity;
  private canvas: HTMLCanvasElement | null;
  private bindings: (() => void)[] = [];

  constructor(readonly scene: Scene, readonly message: OpenUIMessage, readonly options: DeckOptions) {
    this.root = new TransformNode("OpenUI deck", scene);
    this.base = new StandardMaterial("OpenUI key bed", scene);
    this.base.backFaceCulling = false;
    this.base.specularColor = new Color3(.16, .12, .09);
    this.base.emissiveColor = new Color3(.06, .04, .02);
    this.display = CreatePlane("OpenUI composite", { width: options.width, height: options.height }, scene);
    this.display.parent = this.root;
    this.display.setEnabled(false);
    this.canvas = scene.getEngine().getRenderingCanvas();
    this.input = options.keyboard ?? true;
    const canvas = this.canvas;
    const observer = scene.onPointerObservable.add(info => {
      const which = info.type;
      const mesh = info.pickInfo?.pickedMesh;
      const item = mesh && this.keys.find(k => k.face === mesh || k.mesh === mesh);
      const pointer = (info.event as PointerEvent).pointerId ?? 0;
      if (which === PointerEventTypes.POINTERMOVE) {
        const path = item?.path;
        if (path === this.hover) return;
        this.hover = path;
        if (canvas) canvas.style.cursor = item?.box.active ? "pointer" : "";
        if (item?.box.active) this.setFocus(path);
      } else if (which === PointerEventTypes.POINTERDOWN && item?.box.active && info.event.button === 0 && !this.held) {
        canvas?.focus({ preventScroll: true });
        this.setFocus(item.path);
        if (item.box.active) {
          this.held = { item, pointer, action: JSON.stringify(item.box.node?.props.action) };
          item.travel = 1;
        }
      } else if (which === PointerEventTypes.POINTERUP && this.held && this.held.pointer === pointer) {
        const held = this.held;
        this.held = undefined;
        if (item === held.item && JSON.stringify(item.box.node?.props.action) === held.action) void this.invoke(item);
      }
    });
    this.bindings.push(() => scene.onPointerObservable.remove(observer));
    if (canvas) {
      const keydown = (event: KeyboardEvent) => {
        if (!this.input || this.fallback || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
        const keys = this.keys.filter(item => item.box.active);
        if (!keys.length) return;
        const i = Math.max(0, keys.findIndex(item => item.path === this.focused));
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          if (!event.repeat && !this.held) void this.invoke(keys[i]);
        } else if (["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"].includes(event.key)) {
          event.preventDefault();
          const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
          this.setFocus(keys[(i + delta + keys.length) % keys.length].path);
        }
      };
      const cancel = () => { this.held = undefined; };
      canvas.addEventListener("keydown", keydown);
      canvas.addEventListener("blur", cancel);
      canvas.addEventListener("pointercancel", cancel);
      this.bindings.push(() => {
        canvas.removeEventListener("keydown", keydown);
        canvas.removeEventListener("blur", cancel);
        canvas.removeEventListener("pointercancel", cancel);
      });
    }
    const tick = scene.onBeforeRenderObservable.add(() => {
      for (const k of this.items.values()) {
        if (this.held?.item !== k && k.travel > 0) k.travel = Math.max(0, k.travel - scene.getEngine().getDeltaTime() / 158);
        k.mesh.position.z = .054 * k.travel;
      }
    });
    this.bindings.push(() => scene.onBeforeRenderObservable.remove(tick));
    this.release = message.subscribe(() => {
      try { this.draw(); message.reportRenderError(this, null); }
      catch (error) { this.clear(); message.reportRenderError(this, error, "Deck"); }
    });
  }

  get keys() { return Array.from(this.items.values()); }
  get activeKey() { return this.items.get(this.focused ?? ""); }
  get screen() { return this.fallback; }
  set keyboardEnabled(value: boolean) {
    this.input = value;
    if (this.fallback) this.fallback.keyboardEnabled = value;
  }
  get keyboardEnabled() { return this.input; }

  private setFocus(path?: string) {
    this.focused = path;
    for (const k of this.items.values()) this.paint(k);
    this.options.onFocus?.(this.activeKey);
  }

  private async invoke(k: Key) {
    if (this.pending || !k.box.active || !k.box.node || this.items.get(k.path) !== k) return;
    const now = performance.now();
    if (now - this.lastPress < 80) return;
    this.lastPress = now;
    this.pending = true;
    k.travel = 1;
    this.options.onPress?.(k);
    try { await this.message.press(k.box.node, k.box.form); }
    catch (error) { this.message.reportRenderError(k, error, k.box.node.typeName); }
    finally { this.pending = false; }
  }

  private make(p: Placement, w: number, h: number): Key {
    const mesh = new Mesh("Key " + p.path, this.scene);
    mesh.parent = this.root;
    mesh.material = this.base;
    const depth = Math.min(.17, h * .25);
    mould(mesh, w, h, depth);
    const face = CreatePlane("Legend " + p.path, { width: w, height: h }, this.scene);
    face.parent = mesh; face.position.z = -depth - .002;
    face.enablePointerMoveEvents = mesh.enablePointerMoveEvents = true;
    const material = new StandardMaterial("OpenUI legend", this.scene);
    const label = new DynamicTexture("Keyboard label", { width: Math.round(224 * w / h), height: 224 }, this.scene, true);
    label.hasAlpha = true;
    material.diffuseTexture = label;
    material.useAlphaFromDiffuseTexture = true;
    material.disableLighting = true;
    material.emissiveColor = Color3.White();
    material.specularColor = Color3.Black();
    face.material = material;
    return { mesh, face, label, box: p.box, path: p.path, painted: "", size: w + "/" + h, travel: 0 };
  }

  private paint(k: Key) {
    const { box: b, label } = k;
    const active = b.active, focus = k.path === this.focused;
    const value = JSON.stringify([b.text, b.fill, active, focus]);
    if (value === k.painted) return;
    k.painted = value;
    const { width: w, height: h } = label.getSize();
    const ctx = label.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, w, h);
    const secondary = !!b.stroke, light = secondary && active;
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(.15, !active ? "#A89B92" : light ? "#FFF5D5" : "#FF7347");
    gradient.addColorStop(.43, !active ? "#998478" : light ? "#FFE7AD" : "#C7361B");
    gradient.addColorStop(.93, !active ? "#735E5A" : light ? "#EEC283" : "#CB2D17");
    const inset = h * .088;
    ctx.beginPath(); ctx.roundRect(inset, inset, w - 2 * inset, h - 2 * inset, h * .235);
    ctx.fillStyle = gradient; ctx.fill();
    ctx.strokeStyle = focus && active ? light ? "#56202A" : "#FFEB8A" : "#FFF8EE55";
    ctx.lineWidth = focus && active ? 9 : 4; ctx.stroke();
    ctx.fillStyle = light ? "#402326" : "#FFFAE3";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "850 " + h * .45 + "px 'Manrope Variable', sans-serif";
    const span = ctx.measureText(b.text ?? "").width;
    if (span > w - h * .5) ctx.font = "850 " + h * Math.max(.22, .45 * (w - h * .5) / span) + "px 'Manrope Variable', sans-serif";
    ctx.shadowColor = light ? "#FFFFFF66" : "#63181380"; ctx.shadowOffsetY = 3;
    ctx.fillText(b.text ?? "", w / 2, h * .497, w - h * .5);
    ctx.shadowOffsetY = 0;
    label.update();
  }

  private remove(k: Key) {
    if (this.held?.item === k) this.held = undefined;
    k.face.dispose(false, true);
    k.mesh.dispose();
  }

  private clear() {
    this.held = undefined;
    for (const k of this.items.values()) this.remove(k);
    this.items.clear();
    this.fallback?.dispose(); this.fallback = undefined;
    if (this.display.material) {
      this.display.material.dispose(false, true);
      this.display.material = null;
    }
    this.display.setEnabled(false);
  }

  private draw() {
    const logical = this.options.logicalWidth ?? 420;
    const placements = placeKeys(this.message, logical);
    const { width, height } = this.options;
    if (!placements) {
      if (!this.fallback) {
        this.clear();
        this.display.setEnabled(true);
        this.fallback = attachMesh(this.display, this.message, {
          ...this.options.surface, keyboard: this.input, idealWidth: Math.max(logical, Math.ceil(216 * width / height)),
          width: 1100, height: Math.round(1100 * height / width)
        });
        (this.display.material as StandardMaterial).disableLighting = true;
      }
      return;
    }
    if (this.fallback) this.clear();
    const rows = [...new Set(placements.map(p => p.y))].sort((a,b) => a - b);
    const next = new Map<string, Key>();
    for (const p of placements) {
      const peers = placements.filter(other => other.y === p.y);
      const row = rows.indexOf(p.y), col = peers.indexOf(p);
      const h = Math.min(height / rows.length - .035, 1.02);
      const w = Math.min(width / peers.length - .048, h * 5.2, 3.36);
      let k = this.items.get(p.path);
      if (k && k.size !== w + "/" + h) { this.remove(k); k = undefined; }
      k ??= this.make(p, w, h);
      k.box = p.box;
      k.mesh.position.x = (col - (peers.length - 1) / 2) * (w + .045);
      k.mesh.position.y = ((rows.length - 1) / 2 - row) * (h + .03);
      next.set(k.path, k);
    }
    for (const [id, k] of this.items) if (!next.has(id)) this.remove(k);
    this.items = next;
    this.setFocus(this.activeKey && (this.activeKey.box.active || !this.keys.some(k => k.box.active)) ? this.focused : (this.keys.find(k => k.box.active) ?? this.keys[0])?.path);
  }

  dispose() {
    this.release();
    for (const release of this.bindings) release();
    this.clear(); this.root.dispose(); this.base.dispose();
    this.message.reportRenderError(this, null);
  }
}

export function attachDeck(scene: Scene, message: OpenUIMessage, options: DeckOptions) {
  return new BabylonDeck(scene, message, options);
}

// Register ray picking even when the host imports only tree-shaken Babylon modules.
import "@babylonjs/core/Culling/ray.js";
import "@babylonjs/core/Materials/standardMaterial.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { AdvancedDynamicTexture } from "@babylonjs/gui/2D/advancedDynamicTexture.js";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { Rectangle } from "@babylonjs/gui/2D/controls/rectangle.js";
import { Slider } from "@babylonjs/gui/2D/controls/sliders/slider.js";
import { ControlTree, place, type NativeRecord } from "./controls.js";
import { layout, signalTheme, type Bounds, type Theme } from "./layout.js";
import type { OpenUIMessage } from "./message.js";
import { openuiCompatibilityId } from "./react-lang/schema.js";

export interface SurfaceOptions {
  /** Position and size in logical pixels, relative to the full texture. */
  rect?: Bounds;
  /** Logical width of the entire texture, for HiDPI or a supersampled mesh. */
  idealWidth?: number;
  theme?: Partial<Theme>;
  radius?: number;
  /** Set false on a secondary projection to keep Tab in the active viewport. */
  keyboard?: boolean;
}

export class BabylonSurface {
  readonly viewport = new Rectangle("OpenUI viewport");
  private content = new Container("OpenUI content");
  private rail = new Slider("Scroll");
  private tree: ControlTree;
  private release: () => void;
  private y = 0;
  private limit = 0;
  private rect: Bounds;
  private theme: Theme;
  private syncing = false;
  private keyboard = true;
  private releaseKeys?: () => void;

  constructor(readonly texture: AdvancedDynamicTexture, readonly message: OpenUIMessage, options: SurfaceOptions = {}, private readonly ownsTexture = false) {
    const { width, height } = texture.getSize();
    if (options.idealWidth) texture.idealWidth = options.idealWidth;
    const w = options.idealWidth ?? width;
    this.rect = options.rect ?? { x: 0, y: 0, width: w, height: w * height / width };
    this.theme = { ...signalTheme, ...options.theme };
    const { viewport, rail } = this;
    viewport.background = this.theme.canvas; viewport.thickness = 0;
    viewport.cornerRadius = options.radius ?? 12;
    viewport.isPointerBlocker = true;
    viewport.clipChildren = true;
    viewport.onWheelObservable.add(v => this.scrollBy(Math.sign(v.y) * 44));
    texture.addControl(viewport);
    viewport.addControl(this.content);
    rail.isVertical = true; rail.isThumbCircle = false; rail.thumbWidth = "26px"; rail.barOffset = "3px";
    rail.color = this.theme.border; rail.thumbColor = this.theme.muted; rail.borderColor = this.theme.muted;
    rail.background = this.theme.field; rail.displayValueBar = false;
    rail.minimum = 0; rail.maximum = 1;
    rail.onValueChangedObservable.add(v => { if (!this.syncing) this.scrollTo((1 - v) * this.limit); });
    viewport.addControl(rail);
    this.tree = new ControlTree(this.content, message, this.theme);
    this.tree.onFocus = ({ bounds }) => {
      if (bounds.y < this.y) this.scrollTo(bounds.y - 8);
      if (bounds.y + bounds.height > this.y + this.rect.height) this.scrollTo(bounds.y + bounds.height - this.rect.height + 8);
    };
    const input = texture.getScene()?.getEngine().getInputElement();
    if (input && this.ownsTexture && message.library.id === openuiCompatibilityId) {
      // ADT caches the previous tabbable length at the canvas edge. A streaming/menu
      // patch can add controls while the user is still on the previous final stop.
      const tab = (e: KeyboardEvent) => {
        if (!this.keyboard || !this.visible || e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented) return;
        const controls = this.records.filter(record => record.control.tabIndex >= 0);
        const current = controls.findIndex(record => record.control === texture.focusedControl);
        const next = controls[current === -1
          ? e.shiftKey ? controls.length - 1 : 0
          : current + (e.shiftKey ? -1 : 1)];
        if (!next) { texture.focusedControl = null; return; }
        e.preventDefault();
        texture.moveFocusToControl(next.control);
      };
      input.addEventListener("keydown", tab, true);
      this.releaseKeys = () => input.removeEventListener("keydown", tab, true);
    }
    this.keyboardEnabled = options.keyboard ?? true;
    this.release = message.subscribe(() => this.draw());
  }

  get records(): readonly NativeRecord[] { return this.tree.records; }
  get bounds() { return { ...this.rect }; }
  get scrollTop() { return this.y; }
  get maxScroll() { return this.limit; }

  resize(rect: Bounds, idealWidth?: number) {
    if (idealWidth) this.texture.idealWidth = idealWidth;
    this.rect = rect;
    this.draw();
  }

  set keyboardEnabled(value: boolean) {
    this.keyboard = value;
    this.tree.keyboardEnabled = value;
    if (this.ownsTexture) this.texture.disableTabNavigation = !value || Boolean(this.releaseKeys);
  }

  get visible() { return this.viewport.isVisible; }
  set visible(value: boolean) {
    if (this.viewport.isVisible === value) return;
    if (!value && this.records.some(r => r.control === this.texture.focusedControl)) this.texture.focusedControl = null;
    this.keyboardEnabled = value;
    this.viewport.isVisible = value;
  }

  scrollBy(dy: number) { this.scrollTo(this.y + dy); }
  scrollTo(y: number) {
    this.y = Math.min(this.limit, Math.max(0, y));
    this.content.top = -this.y + "px";
    this.syncing = true;
    this.rail.value = 1 - this.y / Math.max(1, this.limit);
    this.syncing = false;
  }

  private draw() {
    const rect = this.rect;
    try {
      const root = layout(this.message, rect.width, this.theme);
      this.limit = Math.max(0, root.height - rect.height);
      place(this.viewport, rect);
      place(this.content, { ...rect, x: 0, y: 0, height: Math.max(1, root.height) });
      place(this.rail, { x: rect.width - 13, y: 10, width: 12, height: Math.max(40, rect.height - 20) });
      this.rail.isVisible = this.limit > 0;
      this.scrollTo(this.y);
      this.tree.render(root);
      this.message.reportRenderError(this, null);
    } catch (error) {
      this.message.reportRenderError(this, error);
    }
  }

  dispose() {
    this.release();
    this.releaseKeys?.();
    this.tree.dispose();
    this.viewport.dispose();
    if (this.ownsTexture) this.texture.dispose();
    this.message.reportRenderError(this, null);
  }
}

export function attachFullscreen(scene: Scene, message: OpenUIMessage, options?: SurfaceOptions) {
  const texture = AdvancedDynamicTexture.CreateFullscreenUI("OpenUI HUD", true, scene);
  return new BabylonSurface(texture, message, options, true);
}

export function attachMesh(mesh: AbstractMesh, message: OpenUIMessage,
                           options: SurfaceOptions & { width?: number; height?: number } = {}) {
  const texture = AdvancedDynamicTexture.CreateForMesh(mesh, options.width ?? 800, options.height ?? 1100, true);
  return new BabylonSurface(texture, message, { idealWidth: 400, radius: 0, ...options }, true);
}

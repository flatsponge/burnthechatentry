import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Vector3, Quaternion } from "@babylonjs/core/Maths/math.vector.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator.js";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import type { Bounds, OpenUIMessage } from "../../src/index.js";
import { attachFullscreen, attachMesh } from "../../src/index.js";
import { Model, colors as c } from "./model.js";
import { Train } from "./train.js";
import { landscape } from "./landscape.js";
import { finishing } from "./finishing.js";
import { buildSignals } from "./signals.js";

const boardWidth = 2.05, boardHeight = boardWidth * 518 / 374;
const dock = new Vector3(-.18, 2.54, 3.49);
const center = new Vector3(0, .82, 0);
const theme = { font: "Manrope Variable, sans-serif", mono: "IBM Plex Mono, monospace" };

function board(scene: Scene) {
  const body = new Model();
  const w = boardWidth + .139, h = boardHeight + .15;
  body.slab([0, 0, .118], [w, h, .196], .082, c.deep, .019, 4);
  body.box([0, 0, .019], [w - .039, h - .026, .038], c.slate);
  for (const side of [-1, 1]) {
    for (const y of [-1, 1]) body.cylinder(
      [side * (w / 2 - .04), y * (h / 2 - .045), -.003], .018, .013, c.gold, .018, 12, Math.PI / 2);
    body.box([side * w / 2, .64, .126], [.021, .319, .1], c.oak);
  }
  const root = new TransformNode("Tilting board", scene);
  const frame = body.mesh("Instrument bezel", scene);
  frame.parent = root;
  const display = CreatePlane("Signal board face", { width: boardWidth, height: boardHeight }, scene);
  display.parent = root;
  display.position.z = -.004;
  root.position.copyFrom(dock);
  return { root, frame, display };
}

export function createYard(canvas: HTMLCanvasElement, message: OpenUIMessage) {
  const engine = new Engine(canvas, true, { alpha: true, premultipliedAlpha: false, stencil: true, preserveDrawingBuffer: false });
  engine.setHardwareScalingLevel(1 / Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const camera = new FreeCamera("Workshop", new Vector3(0, 14, -19), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.minZ = .25; camera.maxZ = 72;
  camera.inputs.clear();
  const ambient = new HemisphericLight("Skylight", new Vector3(-.25, 1, -.23), scene);
  ambient.intensity = .88;
  ambient.diffuse = new Color3(1, 1, .99); ambient.groundColor = new Color3(.64, .66, .76);
  const sun = new DirectionalLight("Window", new Vector3(.49, -1, .49).normalize(), scene);
  sun.position = new Vector3(-8, 16, -8); sun.intensity = .48;
  sun.diffuse = new Color3(1, .949, .84);
  sun.shadowFrustumSize = 18; sun.shadowMinZ = 6; sun.shadowMaxZ = 36;
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadows.bias = .00032; shadows.normalBias = .012; shadows.darkness = .14;

  const base = landscape().mesh("Junction", scene);
  const updateSign = finishing(scene);
  const train = new Train(scene);
  const signals = buildSignals(scene);
  const sign = board(scene);
  for (const mesh of [base, ...train.cars, signals.signs]) shadows.addShadowCaster(mesh);
  const meshView = attachMesh(sign.display, message, { width: 748, height: 1036, idealWidth: 374, theme, keyboard: false });
  const panel = sign.display.material as StandardMaterial;
  panel.disableLighting = true;
  panel.specularColor = Color3.Black();
  const hud = attachFullscreen(scene, message, { theme, idealWidth: canvas.clientWidth, radius: 17 });

  let angle = .36, elevation = .565, zoom = 1, pin = false, mix = 0;
  let sceneRect: Bounds = { x: 0, y: 0, width: 1, height: 1 }, panelRect = sceneRect;
  let ppu = 1, ox = 0, oy = 0;
  let right = Vector3.Right(), up = Vector3.Up(), toward = Vector3.Backward();
  const homeQ = Quaternion.RotationYawPitchRoll(-.065, .078, 0);

  function aim() {
    const sw = canvas.clientWidth, sh = canvas.clientHeight;
    const ca = Math.cos(angle), sa = Math.sin(angle), ce = Math.cos(elevation), se = Math.sin(elevation);
    right = new Vector3(ca, 0, sa);
    up = new Vector3(-sa * se, ce, ca * se);
    toward = new Vector3(sa * ce, se, -ca * ce);
    camera.position.copyFrom(center.add(toward.scale(29)));
    camera.setTarget(center);
    ox = sceneRect.x + sceneRect.width / 2;
    oy = sceneRect.y + sceneRect.height / 2;
    const span = 13.8 * Math.abs(ca) + 8.65 * Math.abs(sa);
    ppu = Math.min(sceneRect.width / (span + .14), sceneRect.height / (span * .335 + 4.96)) * zoom;
    camera.orthoLeft = -ox / ppu; camera.orthoRight = (sw - ox) / ppu;
    camera.orthoTop = oy / ppu; camera.orthoBottom = -(sh - oy) / ppu;
    updateBoard();
  }
  function updateBoard() {
    const t = mix * mix * (3 - 2 * mix);
    const dx = (panelRect.x + panelRect.width / 2 - ox) / ppu;
    const dy = (oy - panelRect.y - panelRect.height / 2) / ppu;
    const front = center.add(right.scale(dx)).add(up.scale(dy)).add(toward.scale(10));
    const q = Quaternion.RotationYawPitchRoll(-angle + .109, elevation - .075, .012);
    sign.root.position = Vector3.Lerp(dock, front, t);
    sign.root.rotationQuaternion = Quaternion.Slerp(homeQ, q, t);
    const endScale = .935 * Math.min(panelRect.width / boardWidth, panelRect.height / boardHeight) / ppu;
    sign.root.scaling.setAll(1 + (endScale - 1) * t);
    updateSign.visible(mix > .07);
    sign.display.isPickable = mix === 0 || mix === 1;
    hud.visible = mix === 0 && !pin;
  }

  function resize(model: Bounds, plate: Bounds) {
    sceneRect = model; panelRect = plate;
    engine.resize();
    // Keep controls large at narrow window heights without losing pointer alignment.
    const scale = Math.min(1.17, Math.max(.775, Math.min(plate.width / 354, plate.height / 505)));
    hud.resize({ x: plate.x / scale, y: plate.y / scale, width: plate.width / scale, height: plate.height / scale }, canvas.clientWidth / scale);
    aim();
  }

  let dragging: { x: number; y: number; angle: number; elevation: number } | null = null;
  const ac = new AbortController();
  const opts = { signal: ac.signal };
  canvas.addEventListener("pointerdown", e => {
    const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (x > sceneRect.x + sceneRect.width || y > sceneRect.y + sceneRect.height || y < sceneRect.y ||
        scene.pick(x, y, mesh => mesh === sign.display)?.hit) return;
    dragging = { x, y, angle, elevation }; canvas.setPointerCapture(e.pointerId);
    canvas.classList.add("dragging");
  }, opts);
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    const rect = canvas.getBoundingClientRect();
    angle = dragging.angle + (e.clientX - rect.left - dragging.x) * .006;
    elevation = Math.max(.25, Math.min(1.17, dragging.elevation + (e.clientY - rect.top - dragging.y) * .005));
    aim();
  }, opts);
  canvas.addEventListener("lostpointercapture", () => { dragging = null; canvas.classList.remove("dragging"); }, opts);
  const release = message.subscribe(({ state }) => {
    train.choose(state.$line === "ridge" ? "ridge" : "river");
    train.speed = typeof state.$throttle === "number" ? state.$throttle : 54;
    updateSign.route(train.route);
    signals.select(train.route, state.$lights === true);
  });
  let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tick(dt: number) {
    if (pin ? mix < 1 : mix > 0) {
      mix = Math.max(0, Math.min(1, mix + (pin ? 1 : -1) * dt * (paused ? 120 : 1.75)));
      updateBoard();
    }
    signals.tick(dt); train.tick(paused ? 0 : dt); scene.render();
  }
  const render = () => tick(Math.min(.12, engine.getDeltaTime() / 1000));
  engine.runRenderLoop(render);
  return {
    scene, camera, engine, hud, meshView, sign, train, resize,
    zoom(delta: number) { zoom = Math.max(.73, Math.min(1.65, zoom + delta)); aim(); },
    home() { angle = .36; elevation = .565; zoom = 1; aim(); },
    pin(value: boolean) {
      pin = value;
      meshView.keyboardEnabled = pin;
      if (!pin) meshView.texture.focusedControl = null;
      updateBoard();
    },
    get pinned() { return pin; },
    get settled() { return mix === (pin ? 1 : 0); },
    get paused() { return paused; },
    set paused(value: boolean) { paused = value; },
    dispose() {
      ac.abort(); release(); engine.stopRenderLoop(render); hud.dispose(); meshView.dispose();
      scene.dispose(); engine.dispose();
    }
  };
}

import "./style.css";
import repositories from "../../tests/upstream/react-lang/repositories.oui?raw";
import analytics from "../../tests/upstream/react-lang/analytics.oui?raw";
import tickets from "../../tests/upstream/react-lang/tickets.oui?raw";
import tabs from "../../tests/upstream/react-lang/tabs.oui?raw";
import signup from "../../tests/upstream/react-lang/signup.oui?raw";
import { OpenUIMessage, openuiBabylonLibrary, attachFullscreen, attachMesh } from "../../src/index.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Color4 } from "@babylonjs/core/Maths/math.color.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { makeRecipeHost } from "./host.js";

const el = <T extends HTMLElement = HTMLElement>(key: string) => document.querySelector<T>(key)!;
const examples = { repositories, analytics, tickets, tabs, signup };
const steps = {
  repositories: 'Type “ray” in Search, then switch the sort from Stars to Forks.',
  analytics: 'Switch from 7 to 14 days. The three readings and both lines come from the new local query.',
  tickets: 'Tap Edit on “Order glass”. Change the title and save. This writes only to the fixture in memory.',
  tabs: 'Switch to Top Endpoints, then change the date range. Both views share the same OpenUI state.',
  signup: 'Submit with both fields empty. Fix the validation, then submit an example address, not your personal email.'
};

const canvas = el<HTMLCanvasElement>("#recipes"), editor = el<HTMLTextAreaElement>("#source");
const live = el("#action-log"), status = el("#status"), errors = el("#errors"), projection = el<HTMLButtonElement>("#projection");
const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-example]")];
let selected: keyof typeof examples = "repositories";
const host = makeRecipeHost(call => { live.textContent = "Local tool · " + call; });
const message = new OpenUIMessage({
  library: openuiBabylonLibrary, tools: host.tools, authorizeTool: host.authorizeTool,
  onAction: e => {
    live.textContent = e.type === "continue_conversation"
      ? "Local event · " + String(e.params.message ?? e.humanFriendlyMessage) + " (not sent)"
      : "Local event · " + e.humanFriendlyMessage + " (not sent)";
  }
});
let stage: ReturnType<typeof setup> | undefined;
try { stage = setup(); }
catch {
  canvas.hidden = true; el("#fallback").hidden = false; projection.hidden = true;
}

function setup() {
  const engine = new Engine(canvas, true);
  engine.setHardwareScalingLevel(1 / Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromHexString("#261621ff");
  const camera = new FreeCamera("Panel camera", new Vector3(0, 0, -12), scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.setTarget(Vector3.Zero()); camera.inputs.clear();
  const theme = {
    canvas: "#40252F", field: "#633F3E", panel: "#523037", accent: "#FFD37D", accentInk: "#35202A",
    ink: "#FFF8DF", muted: "#F1C7A4", border: "#965F56", positive: "#7DE1C1", danger: "#FF9A8B",
    font: "Manrope Variable, sans-serif", mono: "IBM Plex Mono, monospace"
  };
  const hud = attachFullscreen(scene, message, { theme, radius: 8 });
  const panel = CreatePlane("OpenUI recipe panel", { width: 9.2, height: 8.9 }, scene);
  panel.rotation.x = .035; panel.rotation.y = Math.PI / 14;
  const board = attachMesh(panel, message, { width: 880, height: 855, idealWidth: Math.max(300, canvas.clientWidth), theme });
  panel.setEnabled(false); board.visible = false;
  function fit() {
    engine.resize();
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    const halfWidth = Math.max(5.3, h ? 5.2 * w / h : 0);
    camera.orthoLeft = -halfWidth; camera.orthoRight = halfWidth;
    camera.orthoTop = halfWidth * h / w; camera.orthoBottom = -camera.orthoTop;
    hud.resize({ x: 14, y: 13, width: Math.max(1, w - 39), height: Math.max(1, h - 26) }, w);
    const worldWidth = Math.min(halfWidth * 1.86, 9.2);
    const worldHeight = Math.min(camera.orthoTop * 1.86, 8.9);
    panel.scaling.set(worldWidth / 9.2, worldHeight / 8.9, 1);
    const bw = Math.max(272, Math.floor(w * .85)), bh = 855 * bw / 880;
    board.resize({ x: 12, y: 12, width: bw - 24, height: bh - 24 }, bw);
  }
  projection.onclick = () => {
    const mesh = !panel.isEnabled();
    hud.visible = !mesh; panel.setEnabled(mesh); board.visible = mesh;
    projection.setAttribute("aria-pressed", String(mesh));
    projection.textContent = mesh ? "Flat panel" : "On a mesh";
  };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  engine.runRenderLoop(() => scene.render());
  window.addEventListener("pagehide", event => {
    if (event.persisted) return;
    ro.disconnect(); hud.dispose(); board.dispose(); message.dispose(); scene.dispose(); engine.dispose();
  });
  return { engine, scene, camera, hud, panel, board };
}

message.subscribe(frame => {
  status.textContent = new TextEncoder().encode(frame.source).length + " B · " + (editor.value === examples[selected] ? "Docs source" : "Edited source");
  errors.textContent = frame.policyError ?? [...frame.errors, ...frame.queryErrors].map(e => e.message).filter((e,i,a)=>a.indexOf(e) === i).slice(0, 3).join(" · ");
  if (!stage) el("#tree").textContent = JSON.stringify(frame.root, null, 2);
});
function run(source: string) {
  if (new TextEncoder().encode(source).length > 16000) { errors.textContent = "Enter at most 16 KB of OpenUI source."; return; }
  live.textContent = "";
  stage?.hud.scrollTo(0); stage?.board.scrollTo(0);
  message.reset(); message.set(source);
}
function choose(next: keyof typeof examples) {
  selected = next;
  for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.example === next));
  el("#what-to-try").textContent = steps[next];
  editor.value = examples[next]; run(examples[next]);
}
for (const button of buttons) button.onclick = () => choose(button.dataset.example as keyof typeof examples);
el<HTMLButtonElement>("#run").onclick = () => run(editor.value);
el<HTMLButtonElement>("#restore").onclick = () => choose(selected);
choose(selected);
if (new URLSearchParams(location.search).has("test")) Object.assign(window, { __recipes: { host, message, stage } });

import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { attachDeck, attachFullscreen, type DeckKey, type OpenUIMessage } from "../../src/index.js";
import { cabinet } from "./cabinet.js";
import type { Machine } from "./machine.js";

export function createStation(canvas: HTMLCanvasElement, message: OpenUIMessage, game: Machine,
                              onFocus: (key?: DeckKey) => void, onPress: (key: DeckKey) => void) {
  const engine = new Engine(canvas, true, { alpha: true, premultipliedAlpha: false, stencil: true });
  engine.setHardwareScalingLevel(1 / Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0,0,0,0);
  const camera = new FreeCamera("Counter",new Vector3(3.9,8.35,-20),scene);
  camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
  camera.inputs.clear();
  camera.minZ=.1; camera.maxZ=54;
  camera.setTarget(new Vector3(0,3.535,0));
  const ambient = new HemisphericLight("Frosted canopy",new Vector3(-.2,.89,-.39),scene);
  ambient.intensity = .84;
  ambient.diffuse = new Color3(1,.991,.976);
  ambient.groundColor = new Color3(.675,.53,.545);
  const sun = new DirectionalLight("Workshop window",new Vector3(.651,-1,.495).normalize(),scene);
  sun.intensity = .50; sun.diffuse = new Color3(1,.95,.856);
  const rim = new DirectionalLight("Teal glass",new Vector3(-1,-.28,-.85).normalize(),scene);
  rim.intensity = .365; rim.diffuse = new Color3(.65,.94,1);
  const refresh = cabinet(scene,game);
  const theme = {
    canvas: "#3D2029", field: "#623B3B", panel: "#4D2B32", accent: "#FFD77E",
    accentInk: "#401B25", ink: "#FFF7DC", muted: "#F4C8A1", border: "#965F56",
    positive: "#7BE3C1", font: "Manrope Variable, sans-serif", mono: "IBM Plex Mono, monospace"
  };
  const deck = attachDeck(scene,message,{
    width:5.07,height:1.215,logicalWidth:420,surface:{theme},onFocus,onPress
  });
  deck.root.position.set(0,1.661,-2.242);
  deck.root.rotation.x = Math.PI / 2 - 1.074;
  const hud = attachFullscreen(scene,message,{theme,idealWidth:canvas.clientWidth,radius:14,keyboard:false});
  hud.visible = false;
  function fit() {
    engine.resize();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const span=Math.max(8.17,7.23*h/w);
    camera.orthoBottom=-span/2; camera.orthoTop=span/2;
    camera.orthoLeft=-span*w/h/2; camera.orthoRight=span*w/h/2;
    const hw=Math.min(426,w-24), hh=Math.min(320, Math.max(Math.min(214,h*.85), h*.57));
    hud.resize({ x:(w-hw)/2, y:Math.max(4,h*.407-hh*.48), width:hw, height:hh },w);
  }
  let dirty = true;
  const invalidate = () => { dirty = true; };
  const resize = new ResizeObserver(() => { fit(); invalidate(); });
  resize.observe(canvas); fit();
  const aiming = () => game.scanning || !!game.pass;
  // A static presentation does not need to render the full cabinet at 60 Hz
  // while a CPU model is prefilling or the player is reading the source.
  // Request refreshes for source updates, native input feedback, and resize.
  const inputEvents = ["pointermove","pointerdown","pointerup","pointercancel","keydown","keyup","wheel","focus","blur"];
  for (const event of inputEvents) canvas.addEventListener(event,invalidate);
  const markWake = message.subscribe(invalidate);
  engine.onContextRestoredObservable.add(invalidate);
  function restoreFocus() {
    if (!hud.visible) return;
    const enabled = hud.records.filter(r => r.control.tabIndex >= 0);
    if (!enabled.some(r=>r.control === hud.texture.focusedControl)) {
      if (enabled.length) hud.texture.moveFocusToControl(enabled[0].control);
      else hud.texture.focusedControl = null;
    }
  }
  const releaseFocus = message.subscribe(restoreFocus);
  // Babylon caches the tab boundary even after a previously disabled action
  // becomes enabled. Re-read active records; let Tab out at either edge.
  const tab = (e: KeyboardEvent) => {
    if (!hud.visible || e.key !== "Tab" || e.ctrlKey || e.altKey || e.metaKey) return;
    const enabled = hud.records.filter(r => r.control.tabIndex >= 0);
    const i = enabled.findIndex(r=>r.control === hud.texture.focusedControl);
    const next = enabled[i + (e.shiftKey ? -1 : 1)];
    if (!next) return;
    e.preventDefault();
    hud.texture.moveFocusToControl(next.control);
  };
  canvas.addEventListener("keydown", tab);
  function showHud(show: boolean) {
    invalidate(); hud.visible=show;
    hud.texture.disableTabNavigation=true;
    deck.keyboardEnabled=!show;
    restoreFocus();
  }
  let last = performance.now(), wasMoving = false;
  let afterInput = 0;
  function frame() {
    const now = performance.now(), dt = Math.max(0,Math.min(.10,(now-last)/1000));
    last=now;
    const moving = aiming();
    if (dirty) afterInput=now+170;
    if (!dirty && !moving && !wasMoving && now>=afterInput) return;
    dirty=false; wasMoving=moving;
    game.tick(dt);
    refresh(); scene.render();
  }
  engine.runRenderLoop(frame);
  function dispose() {
    canvas.removeEventListener("keydown", tab); for(const event of inputEvents) canvas.removeEventListener(event,invalidate); markWake(); releaseFocus(); resize.disconnect(); engine.stopRenderLoop(); hud.dispose(); deck.dispose(); scene.dispose(); engine.dispose();
  }
  return { scene,camera,engine,game,hud,deck,showHud,dispose };
}

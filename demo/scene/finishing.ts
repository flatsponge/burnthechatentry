import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Route } from "./track.js";

/** Painted scenery only. Neither mesh handles pointer input; the interactive display uses ADT. */
export function finishing(scene: Scene) {
  const matte = CreatePlane("Soft contact shadow", { width: 17.4, height: 12.47 }, scene);
  const mat = new StandardMaterial("Table shadow", scene);
  const shadow = new DynamicTexture("Shadow penumbra", { width: 768, height: 550 }, scene);
  const ctx = shadow.getContext() as unknown as CanvasRenderingContext2D;
  for (let i = 0; i <= 32; i++) {
    const extra = i * 2;
    ctx.fillStyle = "rgba(36, 40, 26, " + (.023 * (1 - i / 33)) + ")";
    ctx.beginPath();
    ctx.roundRect(100 - extra, 98 - extra, 565 + extra * 2, 354 + extra * 2, 52 + extra);
    ctx.fill();
  }
  shadow.hasAlpha = true; shadow.update();
  mat.disableLighting = true; mat.emissiveColor = Color3.White(); mat.diffuseTexture = shadow;
  mat.useAlphaFromDiffuseTexture = true;
  matte.material = mat;
  matte.rotation.x = Math.PI / 2;
  matte.position.set(.115, -1.02, -.076);
  matte.isPickable = false;

  const sign = CreatePlane("Enamel destination sign", { width: 2.18, height: .5 }, scene);
  sign.position.set(-.18, 1.27, 3.806);
  const enamel = new StandardMaterial("Paint", scene);
  const paint = new DynamicTexture("Destination lettering", { width: 512, height: 120 }, scene, true);
  const gc = paint.getContext() as unknown as CanvasRenderingContext2D;
  enamel.emissiveColor = Color3.White();
  enamel.disableLighting = true; enamel.diffuseTexture = paint; enamel.backFaceCulling = false;
  sign.material = enamel; sign.isPickable = false;
  let last = "";
  const routeLabel = (route: Route) => {
    if (last === route) return;
    last = route;
    gc.fillStyle = "#133036"; gc.fillRect(0, 0, 512, 120);
    gc.fillStyle = "#FF794D"; gc.fillRect(7, 7, 106, 106);
    gc.font = "800 76px Manrope Variable, sans-serif"; gc.textAlign = "center"; gc.textBaseline = "middle";
    gc.fillStyle = "#133036"; gc.fillText(route === "river" ? "A" : "B", 60, 59);
    gc.fillStyle = "#FFF3DA"; gc.font = "760 59px Manrope Variable, sans-serif";
    gc.fillText(route === "river" ? "RIVER" : "RIDGE", 311, 60);
    paint.update();
  };
  return { route: routeLabel, visible: (show: boolean) => sign.setEnabled(show) };
}

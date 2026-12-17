import { preview } from "vite";
import { chromium } from "playwright";

export async function startBrowser({ webgl = true } = {}) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    args: webgl ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"]
  });
  return browser;
}

export async function serve() {
  const server = await preview({
    configFile: false, build: { outDir: "site" }, preview: { host: "127.0.0.1", port: 4217 }
  });
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}

/** Project a real control's ADT coordinate through the mesh world matrix and the active camera.
 * Do not call handlers or write state to emulate a pointer. */
export async function point(page, kind, index = 0, x = .5, surface = "hud") {
  return page.evaluate(({ kind, index, x, surface }) => {
    const { yard } = window.__yard;
    const view = yard[surface];
    const rec = view.records.filter(r => r.box.kind === kind)[index];
    if (!rec) throw Error("No " + kind + " #" + index + " on " + surface);
    const m = rec.control._currentMeasure;
    const size = view.texture.getSize();
    const u = (m.left + m.width * x) / size.width;
    const v = (m.top + m.height * .5) / size.height;
    const rect = document.querySelector("#yard").getBoundingClientRect();
    if (surface === "hud") return { x: rect.left + u * rect.width, y: rect.top + v * rect.height };
    const display = yard.sign.display, { minimum, maximum } = display.getBoundingInfo().boundingBox;
    const Vec3 = minimum.constructor;
    const local = new Vec3(minimum.x + (maximum.x - minimum.x) * u, maximum.y - (maximum.y - minimum.y) * v, 0);
    const p = Vec3.Project(local, display.getWorldMatrix(), yard.scene.getTransformMatrix(),
      yard.camera.viewport.toGlobal(rect.width, rect.height));
    return { x: p.x + rect.left, y: p.y + rect.top };
  }, { kind, index, x, surface });
}

export async function settle(page) {
  await page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

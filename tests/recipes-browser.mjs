import assert from "node:assert/strict";
import { preview } from "vite";
import { startBrowser, settle } from "./browser-helpers.mjs";

const server = await preview({ configFile: false, build: { outDir: "site" },
  preview: { host: "127.0.0.1", port: 4220, strictPort: false } });
const browser = await startBrowser();
const errors = [], external = [];
try {
  const page = await browser.newPage({ viewport: { width: 1160, height: 900 }, reducedMotion: "reduce" });
  page.on("pageerror", e => errors.push(e.message));
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  await page.route("**/*", route => new URL(route.request().url()).origin === origin
    ? route.continue() : (external.push(route.request().url()), route.abort()));
  await page.goto(origin + "/recipes.html?test=1");
  await page.waitForFunction(() => window.__recipes?.stage?.hud.records.some(r => r.box.text === "raycaster"));
  await settle(page);

  async function getPoint(matcher, surface = "hud") {
    return page.evaluate(({ matcher, surface }) => {
      const { stage } = window.__recipes;
      const view = stage[surface];
      const rec = view.records.find(r => (matcher.kind === undefined || r.box.kind === matcher.kind)
        && (matcher.text === undefined || matcher.text === r.box.text)
        && (matcher.path === undefined || r.path.includes(matcher.path)));
      if (!rec) throw new Error("Missing control: " + JSON.stringify(matcher));
      const { left, top, width, height } = rec.control._currentMeasure;
      const size = view.texture.getSize(), rect = document.getElementById("recipes").getBoundingClientRect();
      const u = (left + width / 2) / size.width, v = (top + height / 2) / size.height;
      if (surface === "hud") return { x: rect.left + rect.width * u, y: rect.top + rect.height * v };
      const { minimum, maximum } = stage.panel.getBoundingInfo().boundingBox;
      const V = minimum.constructor;
      const local = new V(minimum.x + (maximum.x - minimum.x) * u, maximum.y - (maximum.y - minimum.y) * v, 0);
      const screen = V.Project(local, stage.panel.computeWorldMatrix(true), stage.scene.getTransformMatrix(),
        stage.camera.viewport.toGlobal(rect.width, rect.height));
      return { x: rect.left + screen.x, y: rect.top + screen.y };
    }, { matcher, surface });
  }
  async function click(matcher, surface) {
    await settle(page);
    const { x, y } = await getPoint(matcher, surface);
    await page.mouse.click(x, y); await settle(page);
  }
  const choice = (text, surface) => click({ text, kind: "button" }, surface);
  const title = text => page.waitForFunction(expected => window.__recipes.stage.hud.records.some(record => record.box.text === expected), text);
  const state = (key, value) => page.waitForFunction(([key, value]) => window.__recipes.message.frame.state[key] === value, [key, value]);

  await click({ kind: "input" }); await page.keyboard.type("ray"); await state("$search", "ray");
  // Exercise the new dynamic Tab order, not just pointer → keyboard confirmation.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await title("Forks");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await state("$sortBy", "forks");
  await page.waitForFunction(() => {
    const { stage } = window.__recipes;
    const rows = stage.hud.records.map(r => r.box.text);
    return rows.indexOf("clay-ray") < rows.indexOf("raycaster") &&
      !rows.includes("letterpress") && !rows.includes("Recent") &&
      stage.hud.records.some(r => r.control === stage.hud.texture.focusedControl && r.box.text === "Forks  ▾");
  });
  assert.deepEqual(await page.evaluate(() => window.__recipes.host.history), ["get_repos()"]);

  await page.locator("#projection").click();

  await choice("Forks  ▾", "board"); await title("Recent");
  await choice("Recent", "board"); await state("$sortBy", "updated");

  await page.locator("#projection").click();
  await page.locator('[data-example="analytics"]').click();
  await title("478");

  await choice("7 days  ▾");
  // Arrow nav also operates a native select to support the familiar select gesture.
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter"); await title("977");
  assert.equal(await page.evaluate(() => window.__recipes.stage.hud.records.filter(r => r.box.kind === "line").length), 12);

  await page.locator('[data-example="tickets"]').click(); await title("Order glass");
  await click({ text: "Edit", kind: "button", path: "row2" });
  await state("$editId", "T-77");
  await click({ kind: "input" });
  await page.keyboard.press("Control+a"); await page.keyboard.type("Order frosted glass");
  await choice("Save");
  await title("Order frosted glass");
  await state("$showEdit", false);
  assert.equal(await page.evaluate(() => window.__recipes.host.history.filter(s => s === "update_ticket(T-77)").length), 1);

  await page.locator('[data-example="tabs"]').click();
  await choice("Top Endpoints"); await title("/catalog");
  await choice("7 days  ▾"); await choice("14 days"); await title("530");
  await choice("Overview");
  assert.equal(await page.evaluate(() => window.__recipes.stage.hud.records.filter(r => r.box.kind === "line").length), 6);

  const mobile = await browser.newPage({ viewport: { width: 360, height: 815 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  mobile.on("pageerror", e => errors.push(e.message));
  await mobile.goto(origin + "/recipes.html?test=1");
  await mobile.waitForFunction(() => window.__recipes?.stage?.hud.records.some(r => r.box.text === "raycaster"));
  await mobile.locator("#recipes").scrollIntoViewIfNeeded();
  await settle(mobile);
  const tap = async label => {
    const point = await mobile.evaluate(text => {
      const { stage } = window.__recipes, rect = document.getElementById("recipes").getBoundingClientRect();
      const at = stage.hud.records.find(r => r.box.kind === "button" && r.box.text === text).control._currentMeasure;
      const size = stage.hud.texture.getSize();
      return { x: rect.left + rect.width * (at.left + at.width / 2) / size.width,
        y: rect.top + rect.height * (at.top + at.height / 2) / size.height };
    }, label);
    await mobile.touchscreen.tap(point.x, point.y); await settle(mobile);
  };
  await tap("Stars  ▾"); await tap("Forks");
  await mobile.waitForFunction(() => window.__recipes.message.frame.state.$sortBy === "forks");
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 360);
  assert.deepEqual(errors, []); assert.deepEqual(external, []);
  console.log("Recipes: PASS literal docs, native pointer and keyboard sorting, mesh picking, KPI, CRUD, tabs, responsive touch, local data only.");
} finally {
  await browser.close(); await server.close();
}

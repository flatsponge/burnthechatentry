import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { point, serve, settle, startBrowser } from "./browser-helpers.mjs";

const dir = process.env.PROOF_DIR || ".test-results";
await mkdir(dir, { recursive: true });
const server = await serve();
let browser;
const errors = [], offsite = [];
async function open(options, webgl = true) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(30_000);
  page.on("pageerror", e => errors.push(String(e)));
  await page.route("**/*", route => {
    if (route.request().url().startsWith(server.url)) return route.continue();
    offsite.push(route.request().url()); return route.abort();
  });
  await page.goto(server.url + "switchyard.html?test=1");
  await page.waitForFunction(() => !!window.__yard);
  assert.equal(await page.evaluate(() => !!window.__yard.yard), webgl);
  return page;
}
const snap = async (p, name) => p.screenshot({ path: dir + "/" + name + ".png", fullPage: true, animations: "disabled" });
const hit = async (p, kind, i = 0, surface = "hud") => {
  const target = await point(p, kind, i, .5, surface);
  await p.mouse.click(target.x, target.y);
  await settle(p);
};
const state = p => p.evaluate(() => window.__yard.message.frame.state);
const tools = p => p.evaluate(() => window.__yard.events.filter(e => e.tool).map(e => e.tool).reverse());
const pin = async (p, enabled) => {
  await p.click(enabled ? "#meshMode" : "#hudMode");
  await p.waitForFunction(value => window.__yard.yard.settled && window.__yard.yard.pinned === value, enabled);
  await settle(p);
};
async function manualStage(page, t) {
  // A deterministic source clock only. All native input below goes through Playwright.
  await page.evaluate(t => window.__yard.player.advance(t), t);
  await settle(page);
}
try {
  browser = await startBrowser();
  const p = await open({ viewport: { width: 1440, height: 900 } });
  await p.evaluate(() => {
    const { player } = window.__yard;
    player.load(player.text, player.name); player.stop();
  });
  await manualStage(p, 3.9);
  assert.equal(await p.evaluate(() => window.__yard.message.frame.streaming), true);
  await hit(p, "radio", 1);
  assert.equal((await state(p)).$line, "ridge");
  assert.equal(await p.evaluate(() => window.__yard.yard.train.route), "ridge");
  assert.deepEqual(await tools(p), []);
  const originalIDs = await p.evaluate(() => {
    const { hud, meshView } = window.__yard.yard;
    return [hud, meshView].map(v => v.records.find(r => r.box.kind === "slider").control.uniqueId);
  });
  const start = await point(p, "slider", 0, .45);
  await p.mouse.move(start.x, start.y); await p.mouse.down();
  await manualStage(p, 5.6);
  const end = await point(p, "slider", 0, .81);
  await p.mouse.move(end.x, end.y, { steps: 4 }); await p.mouse.up(); await settle(p);
  assert.ok(Math.abs((await state(p)).$throttle - 81) <= 1);
  assert.deepEqual(await p.evaluate(() => {
    const { hud, meshView } = window.__yard.yard;
    return [hud, meshView].map(v => v.records.find(r => r.box.kind === "slider").control.uniqueId);
  }), originalIDs);
  await hit(p, "input"); await p.keyboard.type("CEDR");
  await p.keyboard.press("ArrowLeft");
  const inputId = await p.evaluate(() => window.__yard.yard.hud.texture.focusedControl.uniqueId);
  await manualStage(p, 10.6);
  assert.equal(await p.evaluate(() => window.__yard.yard.hud.texture.focusedControl.uniqueId), inputId);
  await p.keyboard.type("A"); await settle(p);
  assert.equal((await state(p)).$call, "CEDAR");
  assert.deepEqual(await tools(p), []);
  await snap(p, "streaming");
  await p.click("#skip"); await settle(p);
  assert.deepEqual(await tools(p), ["platform"]);
  assert.equal((await state(p)).$call, "CEDAR");
  await snap(p, "desktop");
  await pin(p, true);
  await hit(p, "radio", 0, "meshView");
  assert.equal((await state(p)).$line, "river");
  await hit(p, "button", 0, "meshView");
  await p.waitForFunction(() => window.__yard.events.some(e => e.humanFriendlyMessage === "Dispatch confirmed"));
  assert.deepEqual(await tools(p), ["platform", "platform", "dispatch"]);
  await snap(p, "mesh");
  await pin(p, false);
  assert.deepEqual(await tools(p), ["platform", "platform", "dispatch"]);
  assert.equal(await p.evaluate(() => window.__yard.yard.hud.records.find(r => r.box.kind === "radio").control.isChecked), true);
  console.log("PASS native interaction during streaming, retained drag and caret, mesh picking, exact tool calls");

  await p.selectOption("#example", "contact"); await p.click("#skip"); await settle(p);
  await hit(p, "button");
  assert.equal(await p.evaluate(() => window.__yard.events.length), 0);
  assert.equal(await p.evaluate(() => window.__yard.yard.hud.records.filter(r => r.box.id === "$error").length), 2);
  for (const [idx, value] of ["Ada", "ada@example.org"].entries()) {
    await hit(p, "input", idx); await p.keyboard.type(value);
  }
  await hit(p, "button");
  assert.equal(await p.evaluate(() => window.__yard.events[0].formState.contact.email.value), "ada@example.org");
  await snap(p, "contact");
  await p.selectOption("#example", "metrics"); await p.click("#skip"); await settle(p);
  await hit(p, "button"); assert.equal((await state(p)).$growth, true);
  console.log("PASS second form validation + scoped submit, independent chart example");

  await p.click("#inspect");
  await p.fill("#program", 'root = Card([x, t, b])\nx = NotRegistered("oops")\nt = Header("Pasted")\nb = Button("Go", @Set($n, 3))');
  await p.evaluate(() => { const d = document.querySelector("#editor"); d.scrollTop = d.scrollHeight; });
  await p.click("#run"); await settle(p);
  assert.ok(await p.evaluate(() => window.__yard.message.frame.errors.some(e => e.code === "unknown-component")));
  await hit(p, "button"); assert.equal((await state(p)).$n, 3);
  await p.click("#inspect");
  assert.equal(await p.locator("#editor").evaluate(e => e.scrollTop), 0);
  await p.fill("#program", 'x = Text("Fixed")\nt = Header("After edit")');
  await p.click("#merge"); await settle(p);
  assert.equal((await state(p)).$n, 3);
  assert.equal(await p.evaluate(() => window.__yard.message.frame.errors.length), 0);
  console.log("PASS arbitrary source, partial recovery and state-preserving edit");
  await p.close();

  const keyboard = await open({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const focus = () => keyboard.evaluate(() => {
    const { hud, meshView } = window.__yard.yard;
    return [hud, meshView].map(v => v.records.find(r => r.control === v.texture.focusedControl)?.box.kind ?? null);
  });
  const key = async name => { await keyboard.keyboard.press(name); await settle(keyboard); };
  await keyboard.focus("#yard");
  await key("Tab"); await key("Tab"); await key("Space");
  assert.deepEqual(await focus(), ["radio", null]);
  assert.equal((await state(keyboard)).$line, "ridge");
  await key("Tab"); await key("ArrowRight");
  assert.equal((await state(keyboard)).$throttle, 55);
  await key("Tab"); await keyboard.keyboard.type("EXPRESS"); await key("Tab"); await key("Enter");
  await keyboard.waitForFunction(() => window.__yard.events.some(e => e.humanFriendlyMessage === "Dispatch confirmed"));
  assert.equal((await state(keyboard)).$call, "EXPRESS");
  assert.deepEqual(await tools(keyboard), ["platform", "platform", "dispatch"]);
  await pin(keyboard, true);
  await keyboard.focus("#yard"); await key("Tab");
  assert.deepEqual(await focus(), [null, "radio"]);
  await keyboard.close();
  console.log("PASS desktop keyboard, active texture focus and single Enter dispatch");

  const mobile = await open({
    viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    deviceScaleFactor: 2, reducedMotion: "reduce"
  });
  await settle(mobile);
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const mobileHit = await point(mobile, "radio", 1);
  await mobile.touchscreen.tap(mobileHit.x, mobileHit.y); await settle(mobile);
  assert.equal((await state(mobile)).$line, "ridge");
  await snap(mobile, "mobile");
  await pin(mobile, true);
  const tapped = await point(mobile, "radio", 0, .5, "meshView");
  await mobile.touchscreen.tap(tapped.x, tapped.y); await settle(mobile);
  assert.equal((await state(mobile)).$line, "river");
  await snap(mobile, "mobile-mesh");
  await mobile.close();
  console.log("PASS emulated mobile touch in both projections, no horizontal overflow");
  await browser.close();

  browser = await startBrowser({ webgl: false });
  const flat = await open({ viewport: { width: 1040, height: 720 }, reducedMotion: "reduce" }, false);
  await flat.waitForSelector(".fallback");
  assert.match(await flat.innerText("#fallbackTree"), /RadioGroup/);
  await flat.click("#inspect"); await flat.fill("#program", 'root=Header("No GPU required to inspect source")');
  await flat.click("#run");
  assert.match(await flat.innerText("#fallbackTree"), /No GPU/);
  await flat.close();
  assert.deepEqual(offsite, []); assert.deepEqual(errors, []);
  console.log("PASS disabled-WebGL inspector, no uncaught errors or off-origin requests");
} finally {
  await browser?.close();
  await server.close();
}

/**
 * Independent end-to-end check for the Catch production build.
 * Read-only hooks supply CSS coordinates and state, never execute a command.
 * The OpenRouter responses here are injected test traffic, not live inference.
 */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";

const output = ".test-results/catch";
const endpoint = "https://openrouter.ai/api/v1/chat/completions";
const fakeKey = "sk-or-LocallyFakeCatchTest123";
const CAPY = [
  "root = Card([capy])",
  'capy = PrizeKey("Capy", "Catch key", @Run(pickup))',
  'pickup = Mutation("grab", {})'
].join("\n");
const FROG = [
  "root = Card([frog])",
  'frog = PrizeKey("Frog", "Hold left-right", @Run(lock))',
  'lock = Mutation("align", {axis:"x"})'
].join("\n");
const bad = [
  "root = Card([bun])",
  'bun = PrizeKey("Bun", "Unexpected", @Run(pickup))',
  'pickup = Mutation("grab", {})'
].join("\n");
const traceCount = (s, v) => s.trace.filter(x => x === v).length;
const requestSources = [CAPY, FROG, bad];
const evidence = { checks: [], errors: [], endpointMode: "simulated, permanent network block", versions: {} };
await mkdir(output, { recursive: true });

let server, browser, page;
try {
  server = await preview({
    configFile: false, build: { outDir: "site" },
    preview: { host: "127.0.0.1", port: 4367, strictPort: true }
  });
  const url = new URL("catch.html?test=1", server.resolvedUrls.local[0]);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  });
  evidence.versions.chromium = browser.version();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  page.on("pageerror", e => evidence.errors.push(String(e)));
  const calls = [];
  await page.route("https://openrouter.ai/**", async route => {
    const req = route.request();
    assert.equal(req.url(), endpoint);
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization,content-type"
    };
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    assert.equal(req.method(), "POST");
    assert.equal(await req.headerValue("authorization"), "Bearer " + fakeKey);
    const data = req.postDataJSON();
    assert.equal(data.model, "openrouter/free");
    assert.deepEqual(data.provider.max_price, { prompt: 0, completion: 0, request: 0 });
    assert.ok(!JSON.stringify(data).includes(fakeKey));
    const i = calls.length;
    calls.push(data.messages.at(-1).content);
    const chunk = requestSources[i];
    assert.ok(chunk, "Unplanned request");
    const model = "qwen/test-fixture:free";
    const line = obj => "data: " + JSON.stringify(obj) + "\n\n";
    await route.fulfill({
      status: 200, headers, contentType: "text/event-stream",
      body: ": intercepted simulated HTTP, not model output\n\n"
        + line({ model, choices: [{ index: 0, delta: { content: chunk.slice(0, 29) }, finish_reason: null }] })
        + line({ model, choices: [{ index: 0, delta: { content: chunk.slice(29) }, finish_reason: null }] })
        + line({ model, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })
        + "data: [DONE]\n\n"
    });
  });
  const state = () => page.evaluate(() => window.__catchQA.snapshot());
  const points = () => page.evaluate(() => window.__catchQA.points());
  const awaitGame = () => page.waitForFunction(() => window.__catchQA?.snapshot().phase === "ready");
  const phase = (wanted) => page.waitForFunction(p => window.__catchQA.snapshot().phase === p, wanted);
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const clickAt = async (id) => {
    const pt = (await points())[id];
    assert.ok(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y), "Missing projection: " + id);
    const target = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, pt);
    assert.equal(target, "game", "Projected mesh " + id + " must be on the actual canvas");
    await page.mouse.click(pt.x, pt.y);
    await settle();
  };
  const show = async (name) => {
    const s = await state();
    console.log(name, JSON.stringify(s));
    evidence.checks.push({ name, state: s });
    await page.screenshot({ path: output + "/" + String(evidence.checks.length).padStart(2, "0") + "-" + name + ".png" });
  };
  const enterKey = async () => {
    await page.locator("#api-key").fill(fakeKey);
    await page.locator("#save-key").click();
    assert.equal(await page.locator("#provider").evaluate(d => d.open), false);
    assert.equal(await page.locator("#api-key").inputValue(), "");
  };
  const request = async (prompt) => {
    await page.locator("#instruction").fill(prompt);
    await page.locator("#ask").click();
    await page.waitForFunction(() => document.getElementById("provider-status").dataset.state !== "loading");
  };
  const checkNoKey = async () => {
    assert.equal(await page.evaluate(token =>
      [localStorage, sessionStorage].some(s => Object.entries(s).some(([k, v]) => k.includes(token) || v.includes(token)))
      || document.body.outerHTML.includes(token), fakeKey), false);
  };

  await page.goto(url.href);
  await awaitGame();
  assert.ok(await page.locator("#game").evaluate(c => !!(c.getContext("webgl2") || c.getContext("webgl"))));
  assert.equal(await page.locator("#ask").isDisabled(), true);
  await show("real-ready");
  await clickAt("slot");
  await phase("rewire");
  let s = await state();
  assert.equal(s.keyState, "in-bin");
  assert.deepEqual(s.owned, ["Capy", "Frog"]);
  assert.equal(s.targeted, false);

  await clickAt("slot");
  await page.locator("#game").focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Digit1");
  await page.keyboard.press("Digit2");
  await settle();
  s = await state();
  assert.equal(s.phase, "rewire");
  assert.equal(traceCount(s, "claw"), 0);
  assert.equal(traceCount(s, "lock"), 0);
  await show("slot-and-shortcuts-dead");

  await request("Make Capy grab the key");
  await page.waitForFunction(() => document.querySelector("#provider").open);
  assert.equal(calls.length, 0, "No live request without opt-in/key.");
  await enterKey();
  await request("Make Capy grab the key");
  await page.waitForFunction(src => document.getElementById("code").textContent === src, CAPY);
  await checkNoKey();
  await clickAt("capy");
  await page.waitForFunction(() => window.__catchQA.snapshot().trace.includes("miss"));
  s = await state();
  assert.equal(s.phase, "rewire");
  assert.equal(s.keyState, "in-bin");
  assert.equal(traceCount(s, "claw"), 1);
  assert.equal(traceCount(s, "catch"), 0);
  await show("real-miss-when-away");

  await request("Remove Capy. Let Frog lock left-to-right only.");
  await page.waitForFunction(src => document.getElementById("code").textContent === src, FROG);
  await clickAt("capy");
  await page.keyboard.press("Digit1");
  assert.equal(traceCount(await state(), "claw"), 1);
  await clickAt("frog");
  s = await state();
  assert.equal(s.locked.x, true);
  assert.equal(s.locked.depth, false);
  assert.equal(traceCount(s, "lock"), 1);
  await show("swapped-mesh-and-host-verb");

  await request("Try a toy you cannot own");
  assert.match(await page.locator("#provider-status").innerText(), /unchanged/);
  assert.equal(await page.locator("#code").textContent(), FROG);
  await checkNoKey();
  await page.locator("#clear-wiring").click();
  s = await state();
  const old = traceCount(s, "lock");
  await clickAt("frog");
  await page.keyboard.press("Digit2");
  assert.equal(traceCount(await state(), "lock"), old);
  assert.equal(await page.locator("#code").textContent(), "root = Card([])");

  const release = page.locator("#release-aim");
  if (await release.isVisible()) await release.click();
  await page.locator("#offline-capy").click();
  assert.match(await page.locator("#provenance").innerText(), /offline/i);
  await clickAt("target");
  s = await state();
  assert.ok(s.targeted, "Real pointer must move the aim over the key");
  await clickAt("capy");
  await page.waitForFunction(() => window.__catchQA.snapshot().keyState === "carried");
  await show("real-key-carried");
  await phase("restored");
  s = await state();
  assert.equal(s.keyState, "restored");
  assert.equal(traceCount(s, "claw"), 2);
  assert.equal(traceCount(s, "catch"), 1);
  assert.equal(traceCount(s, "win"), 1);
  assert.equal(calls.length, 3);
  assert.deepEqual(evidence.errors, []);
  await show("restored");

  const narrow = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await narrow.route("https://openrouter.ai/**", route => route.abort());
  await narrow.goto(url.href);
  await narrow.waitForFunction(() => window.__catchQA?.snapshot().phase === "ready");
  assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await narrow.locator("#start").tap();
  await narrow.waitForFunction(() => window.__catchQA.snapshot().phase === "rewire");
  await narrow.locator("#offline-capy").tap();
  const mobilePoints = await narrow.evaluate(() => window.__catchQA.points());
  await narrow.touchscreen.tap(mobilePoints.target.x, mobilePoints.target.y);
  assert.equal(await narrow.evaluate(() => window.__catchQA.snapshot().targeted), true);
  await narrow.touchscreen.tap(mobilePoints.capy.x, mobilePoints.capy.y);
  await narrow.waitForFunction(() => window.__catchQA.snapshot().phase === "restored");
  await narrow.screenshot({ path: output + "/mobile-restored.png" });
  console.log("Desktop WebGL + mobile touch emulation; simulated provider only.");
} catch (error) {
  evidence.failure = String(error);
  if (page) await page.screenshot({ path: output + "/fail.png" }).catch(() => undefined);
  throw error;
} finally {
  await writeFile(output + "/evidence.json", JSON.stringify(evidence, null, 2));
  await browser?.close();
  await server?.close();
}

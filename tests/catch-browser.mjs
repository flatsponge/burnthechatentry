/** Browser assertions on the exact build, with an opt-in simulated provider for QA. */
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";

const output = ".test-results/catch";
const endpoint = "https://openrouter.ai/api/v1/chat/completions";
const fakeKey = "sk-or-LocallyFakeCatchTest123";
const brake = [
  "root = Card([coin, flap])",
  'coin = PartKey("CoinSlot", "Brake rail", @Run(stop))',
  'flap = PartKey("PrizeFlap", "Advance", @Run(step))',
  'stop = Mutation("brake", {})',
  'step = Mutation("pedal", {})'
].join("\n");
const rescue = [
  "root = Card([coin, flap])",
  'coin = PartKey("CoinSlot", "One step", @Run(step))',
  'flap = PartKey("PrizeFlap", "Grab key", @Run(drop))',
  'step = Mutation("pedal", {})',
  'drop = Mutation("grab", {})'
].join("\n");
const invalid = rescue.replace('"PrizeFlap"', '"PanelScrew"');
const empty = "root = Card([])";
const requestSources = [brake, brake, rescue, invalid, empty, empty];
const cnt = (s, v) => s.trace.filter(x => x === v).length;
const evidence = { checks: [], errors: [], endpointMode: "simulated, permanent network block", versions: {} };
await mkdir(output, { recursive: true });

let server, browser, page;
try {
  server = await preview({
    configFile: false, build: { outDir: "site-catch" },
    preview: { host: "127.0.0.1", port: 4367, strictPort: true }
  });
  const url = new URL("catch.html?test=1", server.resolvedUrls.local[0]);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
    headless: true,
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
  });
  evidence.versions.chromium = browser.version();
  page = await browser.newPage({ viewport: { width:1280, height:900 }, reducedMotion:"reduce" });
  page.on("pageerror", e => evidence.errors.push(String(e)));
  const calls = [];
  let releaseDelayed;
  let delayFirst = new Promise(resolve => { releaseDelayed = resolve; });
  await page.route("https://openrouter.ai/**", async route => {
    const req = route.request();
    assert.equal(req.url(), endpoint);
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "authorization,content-type"
    };
    if (req.method() === "OPTIONS") { await route.fulfill({ status:204, headers }); return; }
    assert.equal(req.method(), "POST");
    assert.equal(await req.headerValue("authorization"), "Bearer " + fakeKey);
    const data = req.postDataJSON();
    assert.equal(data.model, "openrouter/free");
    assert.deepEqual(data.provider.max_price, { prompt:0, completion:0, request:0 });
    assert.ok(!JSON.stringify(data).includes(fakeKey));
    const i = calls.length;
    calls.push(data.messages.at(-1).content);
    const chunk = requestSources[i];
    assert.ok(chunk, "Unplanned request");
    if (i === 0) await delayFirst;
    const model = "qwen/test-fixture:free";
    const line = obj => "data: " + JSON.stringify(obj) + "\n\n";
    await route.fulfill({
      status:200, headers, contentType:"text/event-stream",
      body:": simulated HTTP; not model output\n\n"
        + line({ model, choices:[{ index:0, delta:{ content:chunk.slice(0,27) }, finish_reason:null }] })
        + line({ model, choices:[{ index:0, delta:{ content:chunk.slice(27) }, finish_reason:null }] })
        + line({ model, choices:[{ index:0, delta:{}, finish_reason:"stop" }] })
        + "data: [DONE]\n\n"
    });
  });
  const state = () => page.evaluate(() => window.__catchQA.snapshot());
  const points = () => page.evaluate(() => window.__catchQA.points());
  const phase = wanted => page.waitForFunction(p => window.__catchQA.snapshot().phase === p, wanted);
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const clickAt = async id => {
    const pt = (await points())[id];
    assert.ok(pt && Number.isFinite(pt.x) && Number.isFinite(pt.y), "Missing projection: " + id);
    assert.equal(await page.evaluate(({ x, y }) => document.elementFromPoint(x,y)?.id, pt), "game");
    await page.mouse.click(pt.x, pt.y);
    await settle();
  };
  const show = async name => {
    const s = await state();
    console.log(name, JSON.stringify(s));
    evidence.checks.push({ name, state:s });
    await page.screenshot({path:output + "/" + String(evidence.checks.length).padStart(2,"0") + "-" + name + ".png"});
  };
  const ask = async prompt => {
    await page.locator("#instruction").fill(prompt);
    await page.locator("#ask").click();
  };
  const done = async () => {
    await page.waitForFunction(() => document.getElementById("provider-status").dataset.state !== "loading");
  };
  const checkNoKey = async () => {
    assert.equal(await page.evaluate(token =>
      [localStorage,sessionStorage].some(s => Object.entries(s).some(([k,v]) => k.includes(token) || v.includes(token)))
      || document.body.outerHTML.includes(token), fakeKey), false);
  };
  const inactive = async (label) => {
    const prior=(await state()).trace;
    await clickAt("slot"); await page.locator("#game").focus();
    for(const key of ["Space","1","2"]) await page.keyboard.press(key);
    assert.deepEqual((await state()).trace,prior,label);
  };

  await page.goto(url.href);
  await page.waitForFunction(() => window.__catchQA?.points()?.slot);
  assert.ok(await page.locator("#game").evaluate(c => !!(c.getContext("webgl2") || c.getContext("webgl"))));
  assert.equal(await page.locator("#ask").isDisabled(),true);
  await show("real-ready");
  await clickAt("slot"); await phase("rewire");
  assert.equal((await state()).keyState,"in-bin");
  await inactive("Old physical slot and shortcuts must be inert");
  await show("slot-and-shortcuts-dead");

  await ask("Make the coin slot brake and the flap move a notch");
  await page.waitForFunction(() => document.querySelector("#provider").open);
  assert.equal(calls.length,0);
  await page.locator("#api-key").fill(fakeKey);
  await page.locator("#save-key").click();
  assert.equal(await page.locator("#api-key").inputValue(),"");
  await page.locator("#offline-pedal").click();
  const priorProgram = await page.locator("#code").textContent();
  // A real click changes the cabinet epoch while the response is outstanding.
  await ask("Give the coin slot Brake and the flap Pedal");
  await clickAt("coin");
  assert.equal((await state()).braked,true);
  releaseDelayed();
  await done();
  assert.match(await page.locator("#provider-status").innerText(),/cabinet changed/i);
  assert.equal(await page.locator("#code").textContent(),priorProgram);
  await ask("Give the coin slot Brake and the flap Pedal");
  await done();
  assert.equal(await page.locator("#code").textContent(),brake);
  await checkNoKey();
  const held=await state();
  await clickAt("flap");
  await page.waitForFunction(() => !window.__catchQA.snapshot().stepping && window.__catchQA.snapshot().trace.includes("pedal"));
  let s=await state();
  assert.equal(s.braked,true);
  assert.ok(Math.abs(Math.abs(s.x-held.x)-.43)<.001);
  assert.equal(cnt(s,"claw"),0);
  await show("brake-and-pedal");

  await ask("Instead use the slot as pedal and the flap as Grab");
  await done();
  assert.equal(await page.locator("#code").textContent(),rescue);
  await clickAt("flap");
  await page.waitForFunction(() => window.__catchQA.snapshot().trace.includes("miss"));
  s=await state();
  assert.equal(s.phase,"rewire"); assert.equal(s.keyState,"in-bin");
  assert.equal(cnt(s,"catch"),0);
  await show("same-flap-now-drops");
  await ask("Try a part that doesn't exist"); await done();
  assert.match(await page.locator("#provider-status").innerText(),/unchanged/);
  assert.equal(await page.locator("#code").textContent(),rescue);
  await ask("Make the coin slot a brake"); await done();
  assert.match(await page.locator("#provider-status").innerText(),/unchanged/);
  assert.equal(await page.locator("#code").textContent(),rescue);
  await ask("Clear all switches"); await done();
  assert.equal(await page.locator("#code").textContent(),empty);
  const trail=(await state()).trace;
  await clickAt("coin"); await clickAt("flap");
  await page.keyboard.press("1"); await page.keyboard.press("2");
  assert.deepEqual((await state()).trace,trail);

  await page.locator("#offline-rescue").click();
  assert.match(await page.locator("#provenance").innerText(), /offline/i);
  await clickAt("key");
  assert.ok((await state()).targeted,"Real pointer must move the aim to the visible key");
  await clickAt("flap");
  await page.waitForFunction(() => window.__catchQA.snapshot().keyState === "carried");
  await show("real-key-carried");
  await phase("restored");
  s = await state();
  assert.equal(s.keyState,"restored"); assert.equal(cnt(s,"claw"),2); assert.equal(cnt(s,"catch"),1);
  assert.equal(cnt(s,"win"),1); assert.equal(calls.length,6);
  assert.deepEqual(evidence.errors,[]);
  await show("restored");

  const narrow = await browser.newPage({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
  await narrow.route("https://openrouter.ai/**", route => route.abort());
  await narrow.goto(url.href);
  await narrow.waitForFunction(() => window.__catchQA?.points()?.slot);
  assert.equal(await narrow.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await narrow.locator("#start").tap();
  await narrow.waitForFunction(() => window.__catchQA.snapshot().phase === "rewire");
  await narrow.locator("#offline-rescue").tap();
  const mobilePoints = await narrow.evaluate(() => window.__catchQA.points());
  await narrow.touchscreen.tap(mobilePoints.key.x,mobilePoints.key.y);
  assert.equal(await narrow.evaluate(() => window.__catchQA.snapshot().targeted),true);
  await narrow.touchscreen.tap(mobilePoints.flap.x,mobilePoints.flap.y);
  await narrow.waitForFunction(() => window.__catchQA.snapshot().phase === "restored");
  await narrow.screenshot({path:output + "/mobile-restored.png"});
  console.log("Desktop WebGL + mobile touch emulation; simulated provider only.");
} catch (error) {
  evidence.failure=String(error);
  if (page) await page.screenshot({path:output + "/fail.png"}).catch(() => undefined);
  throw error;
} finally {
  await writeFile(output + "/evidence.json", JSON.stringify(evidence,null,2));
  await browser?.close();
  await server?.close();
}

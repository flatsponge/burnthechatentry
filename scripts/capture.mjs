/**
 * Offline score for a 59-second demo. The production site is not replaced or composited.
 * Playwright advances its clock at fixed steps and drives real controls. The only added UI is
 * a high-contrast mouse pointer for the recording. Frames are not an FPS measurement.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { point, serve, startBrowser } from "../tests/browser-helpers.mjs";

const out = resolve(process.env.CAPTURE_DIR || ".test-results/frames");
await mkdir(out, { recursive: true });
const fps = Number(process.env.CAPTURE_FPS || 20);
const step = 1000 / fps;
const samples = process.env.SAMPLES_ONLY === "1";
const server = await serve();
const browser = await startBrowser();
const errors = [], checks = [];
try {
  const p = await browser.newPage({ viewport: { width: 1536, height: 792 } });
  p.on("pageerror", e => errors.push(String(e)));
  p.setDefaultTimeout(40_000);
  const origin = new Date("2026-12-17T03:00:00Z");
  await p.clock.install({ time: origin });
  await p.goto(server.url + "switchyard.html?test=1");
  await p.waitForFunction(() => !!window.__yard?.yard);
  await p.clock.pauseAt(new Date(+origin + 900_000));
  await p.clock.fastForward(60);
  await p.evaluate(() => {
    const pointer = document.createElement("div");
    pointer.style.cssText = "pointer-events:none;position:fixed;z-index:9999;width:30px;height:38px;filter:drop-shadow(0 2px 2px #0004)";
    pointer.innerHTML = '<svg viewBox="0 0 30 38" width="30" height="38"><path d="M3 3 l2 28 6-7 5 11 6-3-5-11 10-1Z" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" fill="#122f33"/></svg>';
    const ripple = document.createElement("div");
    ripple.style.cssText = "position:absolute;left:2px;top:2px;width:42px;height:42px;border:3px solid #FF6F3D;border-radius:50%";
    pointer.prepend(ripple);
    window.showPointer = (x, y, down, pulse) => {
      const target = document.querySelector("dialog[open]") ?? document.body;
      if (pointer.parentElement !== target) target.append(pointer);
      pointer.style.left = x - 3 + "px";
      pointer.style.top = y - 3 + "px";
      pointer.style.transform = "scale(" + (down ? .87 : 1) + ")";
      ripple.style.opacity = 1 - pulse;
      ripple.style.transform = "translate(-50%,-50%) scale(" + (.4 + pulse) + ")";
    };
  });

  const at = async id => {
    const b = await p.locator("#" + id).boundingBox();
    assert.ok(b, "No visible control: " + id);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const xy = (x, y) => ({ x, y });
  let cursor = await at("playback"), down = false, pulse = -10, t = 0;
  const move = async target => { cursor = target; await p.mouse.move(target.x, target.y); };
  const click = async () => { pulse = t; await p.mouse.click(cursor.x, cursor.y); };
  const native = (kind, idx = 0, fraction = .5, surface = "hud") => () => point(p, kind, idx, fraction, surface);
  const html = id => () => at(id);
  const actions = [];
  const schedule = (time, fn) => actions.push({ time, fn });
  let motion;
  const glide = (start, length, target) => {
    schedule(start, async () => {
      motion = { from: cursor, to: await target(), start, length };
    });
  };
  const tap = (time, target, duration = .62) => {
    glide(time - duration, duration - .14, target);
    schedule(time, click);
  };
  const type = (start, text, pause) => Array.from(text).forEach((ch, i) =>
    schedule(start + i * pause, () => p.keyboard.type(ch)));
  const check = (time, label, verify) => schedule(time, async () => {
    const snapshot = await p.evaluate(() => {
      const { message: m, yard: y, events } = window.__yard;
      return {
        chars: m.source.length, streaming: m.frame.streaming, state: m.frame.state,
        route: y.train.route, pinned: y.pinned, settled: y.settled,
        focus: y.hud.texture.focusedControl?.typeName, events, errors: m.frame.errors,
        fieldErrors: y.hud.records.filter(r => r.box.id === "$error").length
      };
    });
    checks.push({ time, label, snapshot });
    console.log("Checkpoint", t, label, JSON.stringify(snapshot));
    if (!verify(snapshot)) {
      await p.screenshot({ path: out + "/failure.png" });
      throw Error("Capture did not satisfy: " + label);
    }
  });

  // Start with a real replay, and select a route while later statements are missing.
  await click();
  tap(2.85, native("radio", 1), .86);
  check(3.14, "Early switch", a => a.streaming && a.state.$line === "ridge" && a.events.length === 0);
  glide(3.55, .64, native("slider", 0, .54));
  schedule(4.35, async () => { down = true; pulse = t; await p.mouse.down(); });
  glide(4.45, .97, native("slider", 0, .89));
  glide(5.6, .76, native("slider", 0, .71));
  schedule(6.5, async () => { down = false; await p.mouse.up(); });
  check(6.7, "Held native slider", a => a.streaming && Math.abs(a.state.$throttle - 71) < 2);
  tap(7.18, native("input", 0, .21), .52);
  type(7.55, "CDAR", .21);
  schedule(8.68, async () => { for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowLeft"); });
  glide(8.88, .48, () => xy(1401, 508));
  schedule(11.25, () => p.keyboard.type("E"));
  check(11.6, "Caret and focus after the chart arrived", a => a.streaming && a.state.$call === "CEDAR" && a.focus === "InputText");
  check(13.5, "One query at completion", a => !a.streaming && a.events.length === 1 && a.events[0].tool === "platform");

  // Orbit, then operate the model's mesh and verify a single dispatch.
  glide(13.6, .68, () => xy(671, 409));
  schedule(14.4, async () => { down = true; pulse = t; await p.mouse.down(); });
  glide(14.55, .94, () => xy(578, 427));
  glide(15.58, .74, () => xy(661, 411));
  schedule(16.46, async () => { down = false; await p.mouse.up(); });
  tap(17.45, html("meshMode"), .82);
  check(19, "Mesh undocked", a => a.pinned && a.settled);
  tap(20.18, native("radio", 0, .5, "meshView"), .74);
  check(20.63, "Native mesh switch", a => a.state.$line === "river" && a.events.length === 2);
  tap(22.39, native("button", 0, .58, "meshView"), .93);
  glide(22.8, .65, () => xy(1450, 550));
  check(23.22, "Exactly one dispatch", a => a.events.filter(e => e.tool === "dispatch").length === 1 &&
    a.events.filter(e => e.humanFriendlyMessage === "Dispatch confirmed").length === 1);
  tap(25.15, html("hudMode"), .75);
  check(26.65, "Shared value on HUD", a => !a.pinned && a.settled && a.state.$call === "CEDAR" && a.state.$line === "river");
  tap(27.68, html("inspect"), .57);
  glide(28.35, .46, () => xy(1509, 487));
  schedule(29.42, () => p.mouse.wheel(0, 545));
  schedule(31.55, () => p.keyboard.press("Escape"));

  // A different set of native widgets uses the same renderer.
  glide(31.7, .6, html("example"));
  schedule(32.46, () => p.selectOption("#example", "contact"));
  tap(33.75, html("skip"), .78);
  tap(35.1, native("button"));
  check(35.56, "Required-field guard", a => a.fieldErrors === 2 && !a.events.length);
  tap(36.38, native("input", 0, .28));
  type(36.58, "Ari", .13);
  tap(37.65, native("input", 1, .24));
  type(37.86, "ari@example.org", .087);
  tap(40.17, native("button"));
  check(40.76, "Scoped form submit", a => a.events[0].formState.contact.email.value === "ari@example.org");
  glide(41.08, .57, () => xy(1053, 448));

  // Replace the program via the actual source playground.
  tap(42.85, html("inspect"), .71);
  tap(43.82, html("program"), .44);
  schedule(44.13, () => p.keyboard.press("Control+a"));
  schedule(44.54, () => p.keyboard.insertText('root = Card([heading, count, add])\nheading = Header("Light meter", "A program pasted into Switchyard")\n$level = 40\ncount = Metric("Intensity", $level + "%")\nadd = Button("Add 10%", @Set($level, $level + 10))'));
  tap(47.2, html("run"), .66);
  tap(48.39, native("button"), .69);
  schedule(49.1, click);
  check(49.5, "Pasted program reacted", a => a.state.$level === 60 && a.errors.length === 0);
  glide(50.17, .63, html("example"));
  schedule(51, () => p.selectOption("#example", "junction"));
  tap(52.21, html("skip"), .82);
  glide(52.72, .73, () => xy(716, 460));
  schedule(53.57, async () => { down = true; pulse = t; await p.mouse.down(); });
  glide(53.69, 2.55, () => xy(654, 443));
  schedule(56.44, async () => { down = false; await p.mouse.up(); });
  glide(56.63, 1.22, () => xy(984, 616));
  check(58.53, "Back to the complete fixture", a => !a.streaming && a.errors.length === 0 && a.events.length === 1);

  actions.sort((a, b) => a.time - b.time);
  const moveStep = async () => {
    if (!motion) return;
    const { start, length, from, to } = motion;
    const k = Math.min(1, Math.max(0, (t - start) / length)), u = k * k * (3 - 2 * k);
    await move(xy(from.x + u * (to.x - from.x), from.y + u * (to.y - from.y)));
    if (k === 1) motion = undefined;
  };
  const log = [];
  for (let i = 0; i < 59 * fps; i++) {
    t = i / fps;
    await moveStep();
    while (actions.length && actions[0].time <= t + .00001) await actions.shift().fn();
    const delta = Math.round((i + 1) * step) - Math.round(i * step);
    await p.clock.fastForward(delta);
    if (!samples || !(i % Math.max(1, Math.round(fps / 2)))) {
      await p.evaluate(([x, y, down, pulse]) => window.showPointer(x, y, down, pulse),
        [cursor.x, cursor.y, down, Math.min(1, (t - pulse) / .4)]);
      await p.screenshot({ path: out + "/" + String(i).padStart(5, "0") + ".jpg", quality: 95 });
    }
    if (!(i % fps)) {
      const meta = await p.evaluate(() => ({
        time: window.__yard.player.time, source: window.__yard.message.source.length,
        frame: window.__yard.yard.scene.getFrameId()
      }));
      console.log("Second", t, meta); log.push(meta);
    }
  }
  assert.deepEqual(errors, []);
  await writeFile(out + "/capture.json", JSON.stringify({ fps, errors, checks, log }, null, 2));
} finally {
  await browser.close();
  await server.close();
}

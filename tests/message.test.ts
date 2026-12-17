import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { InputText } from "@babylonjs/gui/2D/controls/inputText.js";
import { Slider } from "@babylonjs/gui/2D/controls/sliders/slider.js";
import { buildMessage, type ElementNode, type ActionEvent } from "@openuidev/lang-core";
import { OpenUIMessage, babylonLibrary, walk, signalTheme, validateField } from "../src/index.js";
import { ControlTree } from "../src/controls.js";
import { layout } from "../src/layout.js";

function fixture(name: string) {
  return readFileSync(new URL("../demo/fixtures/" + name + ".oui", import.meta.url), "utf8");
}
function find(msg: OpenUIMessage, id: string): ElementNode {
  let match: ElementNode | undefined;
  walk(msg.frame.root, n => { if (n.statementId === id || n.componentId === id) match = n; });
  assert.ok(match, "Expected " + id);
  return match;
}

test("the prompt advertises the same binding positions that the parser retains", () => {
  const signatures = babylonLibrary.toSpec().components;
  assert.match(signatures.Input.signature, /value\?: \$binding<string>/);
  assert.doesNotMatch(signatures.Button.signature, /\$binding/);
  assert.match(babylonLibrary.prompt({ bindings: true }), /RadioGroup/);
});

test("every UTF-8 byte boundary, including a split non-ASCII character, equals a batch render", async () => {
  const text = 'root = Card([a,b,c])\na = Header("東京 • München 🛤️")\nb = Text("Remaining: " + $n)\n$n = 2026\nc = Input("n", "N", "text", null, $name)';
  const a = new OpenUIMessage(), b = new OpenUIMessage();
  const bytes = new TextEncoder().encode(text);
  let frames = 0;
  a.subscribe(frame => { if (frame.source && frame.streaming) frames++; });
  await a.consume((async function* () { for (const byte of bytes) yield Uint8Array.of(byte); })());
  b.set(text);
  assert.ok(frames > 100);
  assert.deepEqual(a.frame.root, b.frame.root);
  assert.deepEqual(a.frame.state, b.frame.state);
  assert.deepEqual(a.frame.errors, b.frame.errors);
  a.dispose(); b.dispose();
});

test("overlapping async streams cannot append stale tails or finalize a newer message", async () => {
  const m = new OpenUIMessage();
  let resume!: () => void;
  const gate = new Promise<void>(r => { resume = r; });
  const old = m.consume((async function* () { yield 'root = Header("Old'; await gate; yield ' tail")'; })());
  await wait(0);
  await m.consume((async function* () { yield 'root = Header("New")'; })());
  resume(); await old;
  assert.equal(m.frame.root?.props.title, "New");
  assert.equal(m.source, 'root = Header("New")');
  m.dispose();
});

test("aborting a stream never commits its pending tool statements", async () => {
  const ac = new AbortController();
  let calls = 0;
  const m = new OpenUIMessage({ tools: { lookup: async () => ++calls } });
  await assert.rejects(m.consume((async function* () {
    yield 'root = Text("Hi")\nq = Query("lookup", {}, {})'; ac.abort(); yield "\n";
  })(), ac.signal), { name: "AbortError" });
  assert.equal(calls, 0); assert.ok(m.frame.streaming); m.dispose();
});

test("forward refs insert into the original order; later frames retain native objects and user state", async () => {
  const m = new OpenUIMessage();
  const tree = new ControlTree(new Container(), m, signalTheme);
  m.subscribe(() => tree.render(layout(m, 380)));
  m.push('root = Card([before, s, i, after])\n$speed = 2\ns = Slider("speed",0,100,1,$speed)\ni = Input("train","Call sign","text",null,$call)\n');
  const slider = tree.records.find(r => r.control instanceof Slider)!.control as Slider;
  const input = tree.records.find(r => r.control instanceof InputText)!.control as InputText;
  assert.deepEqual(m.frame.parse!.meta.unresolved.sort(), ["after", "before"]);
  assert.equal(tree.records.some(r => r.box.text === "before"), false);
  slider.value = 81; input.text = "Tama";
  m.push('before = Header("Arrived later")\nafter = Badge("OK")\n$speed = 36\n$call = "Other"');
  m.finish();
  assert.equal(tree.records.find(r => r.control instanceof Slider)!.control, slider);
  assert.equal(tree.records.find(r => r.control instanceof InputText)!.control, input);
  assert.equal(m.frame.state.$speed, 81); assert.equal(m.frame.state.$call, "Tama");
  m.patch('before = Header("Updated")\nafter = null');
  assert.equal(tree.records.find(r => r.control instanceof InputText)!.control, input);
  assert.equal(input.text, "Tama"); assert.equal(find(m, "before").props.title, "Updated");
  assert.equal(m.source.includes("Badge"), false);
  tree.dispose(); m.dispose();
});

test("streaming defaults update until edited; persisted state seeds once", () => {
  const m = new OpenUIMessage({ initialState: { $message: "restored" } });
  m.push('root = Card([text])\ntext = Input("message","", "text", null, $message)\n$n = 1');
  assert.equal(m.field(find(m, "text")).value, "restored");
  assert.equal(m.frame.state.$n, 1);
  m.change(find(m, "text"), "my edit");
  m.push('23\n$message = "new default"');
  m.finish();
  assert.equal(m.frame.state.$n, 123); assert.equal(m.frame.state.$message, "my edit");
  m.dispose();
});

test("two projections cannot double-commit queries or dispatch a second pending mutation", async () => {
  const calls: string[] = [], events: ActionEvent[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const m = new OpenUIMessage({
    tools: {
      platform: async ({ line }) => { calls.push("query:" + line); return { code: "A" }; },
      dispatch: async () => { calls.push("mutation"); await pending; return { accepted: true }; }
    },
    onAction: e => events.push(e)
  });
  const trees = [340, 420].map(() => new ControlTree(new Container(), m, signalTheme));
  m.subscribe(() => trees.forEach((t, i) => t.render(layout(m, 340 + i * 80))));
  m.push(fixture("junction"));
  await m.press(find(m, "send"));
  await wait(0);
  assert.deepEqual(calls, []);
  m.finish(); await wait(0);
  assert.deepEqual(calls, ["query:river"]);
  const first = m.press(find(m, "send"));
  const second = m.press(find(m, "send"));
  await wait(0); release(); await Promise.all([first, second]); await wait(0);
  assert.deepEqual(calls, ["query:river", "mutation"]);
  assert.equal(events.length, 1);
  assert.equal(m.frame.errors.length, 0);
  trees.forEach(t => t.dispose()); m.dispose();
});

test("framed program, unknown component, recovery, diagnostics and later valid edit", () => {
  const out: string[][] = []; let unknown = 0;
  const m = new OpenUIMessage({ onError: errors => out.push(errors.map(e => e.code)), onUnknownComponent: () => unknown++ });
  m.set(buildMessage({ content: 'root = Card([BadWidget("x"), Text("valid")])', context: { extra: true }, end: true }));
  assert.equal(unknown, 1); assert.deepEqual(out.at(-1), ["unknown-component"]);
  assert.equal((m.frame.root!.props.children as ElementNode[])[0].props.text, "valid");
  const count = out.length;
  m.set(m.source); assert.equal(out.length, count);
  m.set('root = Header("Restored")'); assert.deepEqual(out.at(-1), []);
  m.set("nonsense"); assert.ok(m.frame.errors.some(e => e.code === "parse-failed"));
  m.set('root = Text("safe")'); assert.equal(m.frame.errors.length, 0);
  m.dispose();
});

test("invalid form does not submit; corrected input sends only that form", async () => {
  const events: ActionEvent[] = [];
  const m = new OpenUIMessage({ onAction: e => events.push(e) });
  m.set(fixture("contact"));
  const get = (name: string) => {
    let f: ElementNode | undefined;
    walk(m.frame.root, n => { if (n.typeName === "Input" && n.props.name === name) f = n; });
    assert.ok(f); return f;
  };
  m.change(get("email"), "not valid", "contact");
  await m.press(find(m, "submitBtn"), "contact");
  assert.equal(events.length, 0);
  assert.match(m.fieldError(get("name"), "contact")!, /required/);
  m.change(get("name"), "Ada", "contact");
  m.change(get("email"), "ada@example.org", "contact");
  await m.press(find(m, "submitBtn"), "contact");
  assert.deepEqual(Object.keys(events[0].formState!), ["contact"]);
  assert.equal(m.frame.state.$sent, true);
  assert.ok(validateField("mailto:a@example.org", { url: true }));
  m.dispose();
});

test("query defaults, case-sensitive tools, inherited names and host-only URL events", async () => {
  const events: ActionEvent[] = [];
  const m = new OpenUIMessage({ onAction: event => events.push(event), tools: { Lookup: async () => ({ answer: 42 }) } });
  m.set('root=Card([b, Text(q.answer)])\nq=Query("lookup",{},{answer:7})\nb=Button("Visit",@OpenUrl("https://example.org"))');
  await wait(0);
  assert.ok(m.frame.errors.some(e => e.code === "tool-not-found"));
  await m.press(find(m, "b"));
  assert.equal(events[0].type, "open_url");
  m.set('root=Card([Text(q.answer)])\nq=Query("constructor",{},{answer:7})');
  await wait(0);
  assert.ok(m.frame.errors.some(e => e.code === "tool-not-found"));
  m.dispose();
});

test("unrelated dashboard exercises numeric expressions and custom functions through unchanged adapters", async () => {
  const m = new OpenUIMessage();
  m.set(fixture("metrics"));
  assert.equal(find(m, "summary").props.text, "June earned 24% of the total.");
  await m.press(find(m, "swap"));
  assert.equal(m.frame.state.$growth, true);
  assert.equal(find(m, "summary").props.text, "June earned 25% of the total.");
  assert.ok(layout(m, 360).height > 0); m.dispose();
});

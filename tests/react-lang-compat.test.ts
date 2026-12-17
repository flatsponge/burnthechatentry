import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { Button } from "@babylonjs/gui/2D/controls/button.js";
import { InputText } from "@babylonjs/gui/2D/controls/inputText.js";
import { Line } from "@babylonjs/gui/2D/controls/line.js";
import type { ActionEvent } from "@openuidev/lang-core";
import { OpenUIMessage, openuiBabylonLibrary, babylonLibrary, signalTheme } from "../src/index.js";
import { ControlTree } from "../src/controls.js";
import { layout } from "../src/layout.js";
import { makeRecipeHost } from "../demo/recipes/host.js";

const source = (name: string) => readFileSync(new URL("./upstream/react-lang/" + name + ".oui", import.meta.url), "utf8");

function renderer(onAction?: (e: ActionEvent) => void, width = 415) {
  const host = makeRecipeHost();
  const msg = new OpenUIMessage({ ...host, library: openuiBabylonLibrary, onAction });
  const a = new ControlTree(new Container(), msg, signalTheme), b = new ControlTree(new Container(), msg, signalTheme);
  const remove = msg.subscribe(() => { a.render(layout(msg, width)); b.render(layout(msg, width + 60)); });
  const labels = () => a.records.map(r => r.box.text).filter(s => s != null);
  const control = (label: string, last = false) => {
    const matches = a.records.filter(r => r.control instanceof Button && r.box.text === label);
    const r = last ? matches.at(-1) : matches[0];
    assert.ok(r, "Native button: " + label);
    return r.control as Button;
  };
  const button = async (label: string, last = false) => {
    (control(label, last) as Button).onPointerClickObservable.notifyObservers(undefined as never);
    await wait(0);
  };
  const choose = async (trigger: string, option: string) => {
    await button(trigger + "  ▾");
    await button(option);
  };
  const input = (index = 0) => {
    const r = a.records.filter(r => r.control instanceof InputText)[index];
    assert.ok(r, "Native input #" + index);
    return r.control as InputText;
  };
  const dispose = () => { remove(); a.dispose(); b.dispose(); msg.dispose(); };
  return { host, msg, a, b, control, labels, button, choose, input, dispose };
}

const within = async (predicate: () => boolean, why: string) => {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await wait(5);
  }
  assert.ok(predicate(), why);
};

test("the documented vocabulary is opt-in and source bytes never change", t => {
  const baseline = new OpenUIMessage(), { msg, dispose } = renderer();
  t.after(() => { baseline.dispose(); dispose(); });
  assert.equal(openuiBabylonLibrary.root, "Stack");
  assert.doesNotMatch(babylonLibrary.toSpec().components.Button.signature, /type\?/);
  assert.match(openuiBabylonLibrary.toSpec().components.Button.signature, /type\?/);
  const test = source("signup");
  msg.set(test); baseline.set(test);
  assert.equal(msg.source, test);
  assert.deepEqual(msg.frame.parse?.meta.errors, []);
  assert.ok(baseline.frame.parse?.meta.errors.length, "custom dialect hasn't been silently broadened");
});

test("official syntax: accepts untouched Signup, scopes fields and distinguishes Cancel", async t => {
  const events: ActionEvent[] = [];
  const r = renderer(event => events.push(event));
  t.after(r.dispose);
  r.msg.set(source("signup"));
  await r.button("Submit");
  assert.equal(events.length, 0);
  assert.ok(r.a.records.some(record => record.path.includes("%24error")));
  await r.button("Cancel");
  assert.equal(events.length, 1, "secondary cancel does not submit or require a valid name");
  r.input(0).text = "Ada"; r.input(1).text = "not-an-email";
  await r.button("Submit");
  assert.equal(events.length, 1);
  assert.ok(r.labels().some(s => s?.includes("email")));
  r.input(1).text = "ada@example.com";
  await r.button("Submit");
  assert.equal(events.length, 2);
  assert.deepEqual(Object.keys(events[1].formState ?? {}), ["signup"]);
  assert.deepEqual(events[1].formState?.signup, {
    name: { value: "Ada", componentType: "input" },
    email: { value: "ada@example.com", componentType: "input" }
  });
  assert.deepEqual(r.msg.frame.errors, []);
});

test("official searchable table: native select reorders filtered rows without re-fetching", async t => {
  const r = renderer(undefined, 328);
  t.after(r.dispose);
  r.msg.set(source("repositories"));
  await within(() => r.labels().includes("raycaster"), "query loaded table");
  assert.ok(r.labels().indexOf("raycaster") < r.labels().indexOf("clay-ray"));
  const retained = r.input();
  retained.text = "ray";
  await wait(0);
  assert.ok(!r.labels().includes("letterpress"));
  await r.choose("Stars", "Forks");
  assert.equal(r.msg.frame.state.$sortBy, "forks");
  assert.equal(r.input(), retained, "sorting does not replace live InputText");
  assert.ok(r.labels().indexOf("clay-ray") < r.labels().indexOf("raycaster"));
  assert.deepEqual(r.host.history, ["get_repos()"]);
  retained.text = "no-row";
  await wait(0);
  assert.ok(r.labels().includes("No results match your search."));
  assert.deepEqual(r.msg.frame.errors, []);
});

test("official KPI recipe: one date selection updates native bars and a real Line control on both surfaces", async t => {
  const r = renderer();
  t.after(r.dispose);
  r.msg.set(source("analytics"));
  await within(() => r.labels().includes("478"), "7-day KPI computed");
  const endpoints = r.a.records.filter(record => record.control instanceof Line).map(record => record.box.to);
  assert.equal(endpoints.length, 12);
  await r.choose("7 days", "14 days");
  assert.equal(r.msg.frame.state.$days, "14");
  await within(() => r.labels().includes("977"), "14-day KPI computed");
  assert.notDeepEqual(r.a.records.filter(record => record.control instanceof Line).map(record => record.box.to), endpoints);
  assert.equal(r.b.records.filter(record => record.control instanceof Line).length, 12);
  assert.deepEqual(r.host.history, ["get_usage_metrics(7 days)", "get_usage_metrics(14 days)"]);
  assert.deepEqual(r.msg.frame.errors, []);
});

test("official tab recipe: background tab queries share the currently selected range", async t => {
  const r = renderer();
  t.after(r.dispose);
  r.msg.set(source("tabs"));
  await within(() => r.host.history.length === 2, "both initial queries");
  assert.ok(r.a.records.some(record => record.control instanceof Line));
  await r.button("Top Endpoints");
  assert.ok(r.labels().includes("/catalog"));
  assert.ok(r.labels().includes("265"));
  assert.ok(!r.a.records.some(record => record.control instanceof Line));
  await r.choose("7 days", "14 days");
  await within(() => r.labels().includes("530"), "staying on Top Endpoints, table is refetched");
  await r.button("Overview");
  assert.ok(r.a.records.some(record => record.control instanceof Line));
  assert.deepEqual(r.host.history.slice(2).sort(), ["get_top_endpoints(14 days)", "get_usage_metrics(14 days)"]);
  assert.deepEqual(r.msg.frame.errors, []);
});

test("official CRUD: choose row two, validate named scope, save only once then close modal", async t => {
  const r = renderer();
  t.after(r.dispose);
  r.msg.set(source("tickets"));
  await within(() => r.labels().includes("Order glass"), "ticket query loaded");
  const edit = r.a.records.filter(record => record.control instanceof Button && record.box.text === "Edit");
  assert.equal(edit.length, 3);
  (edit[1].control as Button).onPointerClickObservable.notifyObservers(undefined as never);
  await wait(0);
  assert.equal(r.msg.frame.state.$editId, "T-77");
  assert.equal(r.input().text, "Order glass");
  assert.ok(!r.labels().includes("Create"), "background controls are detached while the modal owns focus");
  r.input().text = "";
  await r.button("Save");
  assert.ok(!r.host.history.some(n => n.startsWith("update_ticket")));
  await r.button("Cancel");
  assert.equal(r.msg.frame.state.$showEdit, false);
  await r.button("Edit");
  assert.equal(r.input().text, "Test new pulley");
  r.input().text = "Test drive belt";
  await r.choose("Low", "High");
  await r.button("Save");
  await within(() => r.labels().includes("Test drive belt"), "query refreshed after update");
  assert.equal(r.msg.frame.state.$showEdit, false);
  assert.deepEqual(r.host.snapshot().find(ticket => ticket.id === "T-41"), { id: "T-41", title: "Test drive belt", priority: "high" });
  assert.equal(r.host.history.filter(n => n === "update_ticket(T-41)").length, 1);
  assert.equal(r.host.history.filter(n => n === "list_tickets()").length, 2);
  assert.deepEqual(r.msg.frame.errors, []);
});

test("legible numeric rendering preserves null gaps and sign in charts", t => {
  const r = renderer();
  t.after(r.dispose);
  r.msg.set(`root = Stack([line, bar])
line = LineChart(["A","B","C","D"], [Series("Gap", [2,null,-3,1])], "step", "Month", "Units")
bar = BarChart(["A"], [Series("One", [4]),Series("Two", [-3]),Series("Three", [6])], "stacked", "Month", "Units")`);
  assert.equal(r.a.records.filter(record => record.control instanceof Line).length, 2, "only C→D step, no line drawn across B");
  const bars = r.a.records.filter(record => record.box.id.startsWith("bar:"));
  assert.equal(bars.length, 3);
  assert.equal(bars[0].box.x, bars[2].box.x);
  assert.ok(bars[1].box.y > bars[0].box.y, "negative bars stack down from zero");
  assert.ok(bars[2].box.y < bars[0].box.y);
  assert.ok(r.labels().includes("Month") && r.labels().includes("Units"));
  assert.deepEqual(r.msg.frame.errors, []);
});

test("unsupported component diagnostics stay visible, and closed or replaced controls are inert", async t => {
  const r = renderer();
  t.after(r.dispose);
  r.msg.set(source("repositories"));
  await r.button("Stars  ▾");
  // Select menu UI may be pointed at by a native surface. After reset it must be closed.
  assert.ok(r.labels().includes("Forks"));
  r.msg.reset();
  r.msg.set('root = Stack([message, unsupported])\nmessage = TextContent("Still here")\nunsupported = Image("https://example.invalid/bar.png")');
  assert.ok(r.labels().includes("Still here"));
  assert.equal(r.msg.frame.errors.some(e => e.code === "unknown-component"), true);
  assert.ok(!r.labels().includes("Forks"));
  assert.equal(r.msg.frame.state.$sortBy, undefined);
});

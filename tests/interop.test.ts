import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { setTimeout as settle } from "node:timers/promises";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { TextBlock } from "@babylonjs/gui/2D/controls/textBlock.js";
import type { ActionEvent, ElementNode } from "@openuidev/lang-core";
import { OpenUIMessage, signalTheme } from "../src/index.js";
import { ControlTree } from "../src/controls.js";
import { layout } from "../src/layout.js";

function nodeAt(m: OpenUIMessage, index: number): ElementNode {
  const node = (m.frame.root!.props.children as ElementNode[])[index];
  assert.ok(node);
  return node;
}

test("raw HTTP: a streamed fetch body accepts an edit before the server sends the next chunk", async t => {
  const first = 'root = Card([entry, greeting])\nentry = Input("name","Name","text",null,$name)\n';
  const second = '$name = "late default"\ngreeting = Text("Hello " + $name + " ☀")';
  const server = createServer((_req, res) => {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.write(first);
    // Nothing else is sent until the first frame has been read and edited.
    server.once("release-tail", () => res.end(second));
  });
  const m = new OpenUIMessage();
  t.after(() => { m.dispose(); server.closeAllConnections(); server.close(); });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const a = server.address();
  assert.ok(a && typeof a === "object");
  let edited = false;
  m.subscribe(frame => {
    if (edited || !frame.streaming || frame.source !== first) return;
    edited = true;
    m.change(nodeAt(m, 0), "Yuki");
    server.emit("release-tail");
  });
  const signal = AbortSignal.timeout(5000);
  const response = await fetch("http://127.0.0.1:" + a.port + "/source", { signal });
  assert.ok(response.ok && response.body);
  await m.consume(response.body, signal);
  assert.ok(edited);
  assert.equal(m.source, first + second);
  assert.equal(nodeAt(m, 1).props.text, "Hello Yuki ☀");
  assert.equal(m.frame.streaming, false);
  assert.deepEqual(m.frame.errors, []);
});

test("@Each creates distinct native list rows; the custom action carries state as of dispatch", async t => {
  const events: ActionEvent[] = [];
  const m = new OpenUIMessage({ onAction: event => events.push(event) });
  const tree = new ControlTree(new Container(), m, signalTheme);
  t.after(() => { tree.dispose(); m.dispose(); });
  m.subscribe(() => tree.render(layout(m, 380)));
  m.set('root = Card([list, btn])\nlist = Stack(@Each([1,2,3],"n",Text("Item " + n)))\n' +
    '$picked = 0\nbtn = Button("Pick", Action([@Set($picked, 3), @Notify("Picked " + $picked)]))');
  const rows = tree.records.filter(r => r.control instanceof TextBlock);
  assert.deepEqual(rows.map(r => r.box.text), ["Item 1", "Item 2", "Item 3"]);
  assert.equal(new Set(rows.map(r => r.path)).size, 3);
  await m.press(nodeAt(m, 1));
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "Notify");
  // Custom parameters use the view that built the plan; the event payload is sampled at dispatch.
  assert.deepEqual(events[0].params, { message: "Picked 0" });
  assert.equal(events[0].formState?.$picked, 3);
});

test("dependent queries wait for the latest arguments and discard stale responses", async t => {
  const calls: string[] = [];
  let resume!: () => void;
  const gate = new Promise<void>(resolve => { resume = resolve; });
  const m = new OpenUIMessage({ tools: {
    lookup: async ({ route }) => {
      calls.push("lookup:" + route);
      if (route === "a") await gate;
      return { id: route };
    },
    details: async ({ id }) => { calls.push("details:" + id); return { label: "Result " + id }; }
  } });
  t.after(() => { resume(); m.dispose(); });
  m.set('root = Card([t,b])\n$route = "a"\nfirst = Query("lookup",{route:$route},{id:"pending"})\n' +
    'next = Query("details",{id:first.id},{label:"Waiting"})\nt = Text(next.label)\nb = Button("Switch",@Set($route,"b"))');
  await settle(0);
  assert.deepEqual(calls, ["lookup:a"]);
  assert.equal(nodeAt(m, 0).props.text, "Waiting");
  await m.press(nodeAt(m, 1));
  await settle(0);
  assert.deepEqual(calls, ["lookup:a", "lookup:b", "details:b"]);
  resume();
  await settle(0);
  assert.equal(nodeAt(m, 0).props.text, "Result b");
  assert.deepEqual(calls, ["lookup:a", "lookup:b", "details:b"]);
});

test("query retry recovers from a failed local tool without replaying successful queries", async t => {
  const reported = t.mock.method(console, "error", () => {});
  let stable = 0, attempts = 0;
  const m = new OpenUIMessage({ tools: {
    stable: async () => ({ value: ++stable }),
    flaky: async () => {
      if (++attempts === 1) throw new Error("Offline");
      return { value: 42 };
    }
  } });
  t.after(() => m.dispose());
  m.set('root = Card([t])\nx = Query("stable",{},{value:0})\ny = Query("flaky",{},{value:0})\nt = Text(x.value + y.value)');
  await settle(0);
  assert.equal(m.frame.queryErrors.length, 1);
  assert.equal(reported.mock.callCount(), 1);
  assert.match(String(reported.mock.calls[0].arguments[0]), /Query "flaky" failed/);
  m.retry(); await settle(0);
  assert.equal(m.frame.queryErrors.length, 0);
  assert.equal(nodeAt(m, 0).props.text, 43);
  assert.deepEqual([stable, attempts], [1, 2]);
});

test("tree serialization preserves expression grouping, array templates and a declared default", t => {
  const a = new OpenUIMessage(), b = new OpenUIMessage();
  t.after(() => { a.dispose(); b.dispose(); });
  a.set('root = Card([items,t])\n$x = 3\nitems = Stack(@Each([1,2],"n",Text("Item " + n)))\nt = Text(12 - ($x - 2))');
  b.set(a.serialize());
  assert.equal(nodeAt(b, 1).props.text, 11);
  assert.deepEqual(b.frame.root, a.frame.root);
  assert.deepEqual(b.frame.state, a.frame.state);
  assert.deepEqual(b.frame.errors, []);
});

// Differential check, not extra upstream conformance cases. Read-only frame snapshots
// compare incremental and clean projections of every prefix with identical schemas.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { z } from "zod";
import { createLibrary, defineComponent, defineFunction, defineAction, markReactive, mergeStatements } from "@openuidev/lang-core";
import { Container } from "@babylonjs/gui/2D/controls/container.js";
import { OpenUIMessage } from "../src/message.ts";
import { layout, signalTheme } from "../src/layout.ts";
import { ControlTree } from "../src/controls.ts";
const { library: spec, cases } = JSON.parse(readFileSync("tests/upstream/cases.json","utf8"));
const adapters = {
  Stack:"stack", Card:"card", Text:"text", Tag:"badge", Metric:"metric", Button:"button", Form:"form",
  Input:"input", Select:"radio", SelectItem:"option", Table:"table", Col:"column"
};
const library = { ...createLibrary({
  functions: [defineFunction({
    name:"Upper",description:"Uppercase",params:z.object({text:z.string()}),returns:z.string(),fn:({text})=>text.toUpperCase()
  })],
  actions: [defineAction({name:"CopyToClipboard",description:"Test event only",params:z.object({text:z.string()})})],
  components: Object.entries(spec.components).map(([name,{signature,description}])=>{
    const bindable = new Set([...signature.matchAll(/(\w+)\??: \$binding</g)].map(m=>m[1]));
    const props = Object.keys(spec.schema.$defs[name].properties??{}).map(key=>{
      const s=z.any(); if(bindable.has(key))markReactive(s); return [key,s];
    });
    return defineComponent({name,description,props:z.object(Object.fromEntries(props)),component:adapters[name]});
  }), root:spec.root
}), toJSONSchema:()=>spec.schema };
const programs = [];
for (const [id,f] of Object.entries(cases)) {
  const text = f["input.oui"] ?? (f["chunks.json"] ? JSON.parse(f["chunks.json"]).join("") : null);
  if (!text) continue;
  programs.push([id,text,library]);
  if (f["patch.oui"]) programs.push([id+"+merged",mergeStatements(text,f["patch.oui"]),library]);
}
for (const f of ["crane/single","crane/select","crane/ship","fixtures/contact","fixtures/metrics","fixtures/junction"]) {
  programs.push([f,readFileSync("demo/"+f+".oui","utf8"),undefined]);
}
function rig(library) {
  const m = new OpenUIMessage({library, tools: {callTool: async () => ({})}});
  const tree = new ControlTree(new Container(),m,signalTheme);
  const unsubscribe = m.subscribe(()=>tree.render(layout(m,342)));
  function snapshot() {
    return tree.records.map(({path,control:c,box:b,bounds:t})=>[
      path,b.kind,b.text,b.value,b.checked,b.active,t.x,t.y,t.width,t.height,
      c.tabIndex,c.value,c.text,c.isChecked,c.minimum,c.maximum,c.alpha,c.color,
      c.isReadOnly,c.height,c.width,c.left,c.top,c.background,c.textBlock?.text
    ]);
  }
  return {m,tree,snapshot,dispose:()=>{unsubscribe();tree.dispose();m.dispose()}};
}
// The negative upstream fixture includes a deliberate unmapped Query. Count
// that one expected repeated core warning rather than printing it at every prefix.
const warn = console.warn;
let warnings=0;
console.warn=(...args)=>{
  if (args.join(" ") === "[openui] Unexpected unmapped Comp node: Query") { warnings++; return; }
  warn(...args);
};
let steps=0;
for (const [id,text,lib] of programs) {
  const streamed=rig(lib), batch=rig(lib), fresh=rig(lib);
  try {
    let full="";
    for (const ch of text) {
      steps++; full+=ch; streamed.m.push(ch);
      const paths=new Set();
      for(const {path,bounds:b} of streamed.tree.records) {
        assert(!paths.has(path),"duplicate "+path); paths.add(path);
        assert([b.x,b.y,b.width,b.height].every(Number.isFinite),"nonfinite "+path);
        assert(b.width>0 && b.height>=0, "bad bounds "+path);
      }
      fresh.m.reset(); fresh.m.set(full,true);
      assert.deepEqual(streamed.snapshot(),fresh.snapshot(),id+" prefix "+full.length);
    }
    streamed.m.finish();batch.m.set(text);
    assert.deepEqual(streamed.snapshot(),batch.snapshot(),id+" settled");
  } finally {streamed.dispose();batch.dispose();fresh.dispose()}
}
console.warn=warn;
if(warnings) console.log(warnings,"known negative-fixture Query warnings");
console.log("PASS",steps,"native prefix comparisons and",programs.length,"settled comparisons");

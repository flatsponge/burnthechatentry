import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import type { ElementNode } from "@openuidev/lang-core";
import { OpenUIMessage, walk } from "../src/index.js";
import { Machine, toys } from "../demo/crane/machine.js";

function fixture(name: string) {
  return readFileSync(new URL("../demo/crane/" + name + ".oui", import.meta.url), "utf8");
}

function rig() {
  const machine = new Machine();
  const message = new OpenUIMessage({ tools:machine.tools, authorizeTool:machine.authorizeTool });
  function buttons() {
    const keys:ElementNode[]=[];
    walk(message.frame.root, n=>{ if(n.typeName==="Button") keys.push(n); });
    return keys;
  }
  function key(text: string) {
    const result = buttons().find(k=>k.props.label===text);
    assert.ok(result, "Missing key: " + text);
    return result;
  }
  function tick(seconds:number) {
    for(let i=0;i<Math.round(60*seconds);i++) machine.tick(1/60);
  }
  return {machine,message,buttons,key,tick};
}

test("all active Start prefixes accept the local edit but never skip either lock",async()=>{
  const text=fixture("single");
  let active=0;
  for(let i=1;i<text.length;i++) {
    const {machine,message,buttons,key}=rig();
    message.set(text.slice(0,i),true);
    if(buttons().some(b=>message.canPress(b))) {
      active++;
      await message.press(key("Start"));
      assert.equal(message.frame.state.$step,1);
      const stop=key("Stop X");
      assert.equal(message.canPress(stop),false);
      await message.press(stop);
      assert.equal(message.frame.state.$step,1);
      assert.deepEqual(machine.log,[]);
    }
    message.dispose();
  }
  assert.ok(active>80);
});

test("incomplete or aliased actions and pending disabled expressions cannot be activated",()=>{
  const starts=[
    'b = Button("Pre", @Set($m, 1',
    'b = Button("Pre", @Set($m, 1), "primary", wrong)',
    'b = Button("Pre", Action([@Run(hold), @Set($m,1)]))',
    'plan = Action([@Run(hold), @Set($m,1)])\nb = Button("Pre", plan)',
    'no = wrong == "yes"\nb = Button("Pre", @Set($m, 1), "primary", no)'
  ];
  for(const s of starts) {
    const {message,key}=rig();
    message.set("root = Card([b])\n$m = 0\n"+s,true);
    assert.equal(message.canPress(key("Pre")),false,s);
    message.dispose();
  }
});

test("the cabinet separates read and write authority before commit",async()=>{
  const {machine,message,buttons}=rig();
  for(const operation of [
    'q = Query("lift", {id:"Capy"}, {})', 'q = Query("lock", {axis:1}, {})',
    'q = Query()', 'q = Mutation()', '$t="lift"\nq=Query($t, {}, [])',
    'q = Mutation("inventory", {})', 'q = Mutation("unknown", {})'
  ]) {
    message.set('root = Card([Button("Go")])\n'+operation);
    assert.match(message.frame.policyError!,/^Blocked (query|mutation)/);
    assert.equal(buttons().length,0);
    message.retry();
    await wait(0);
    assert.deepEqual(machine.log,[]);
  }
  message.set(fixture("select"));
  await wait(0);
  assert.deepEqual(machine.log,["inventory()"]);
  message.dispose();
});

test("complete patches update behavior; stale and detached buttons are inert",async()=>{
  const {message,key,buttons}=rig();
  message.set('root = Card([b])\n$n=0\nb=Button("Tap",@Set($n,$n+1))');
  const first=key("Tap");
  await message.press(first);
  assert.equal(message.frame.state.$n,1);
  assert.throws(()=>message.patch('b=Button("Tap",@Set($n,99'),/Complete/);
  message.patch('b=Button("Tap",@Set($n,$n+7))');
  await message.press(first);
  assert.equal(message.frame.state.$n,1);
  const updated=key("Tap");
  await message.press(updated);
  assert.equal(message.frame.state.$n,8);
  message.patch("root = Card([])");
  await message.press(updated);
  assert.equal(message.frame.state.$n,8);
  assert.equal(buttons().length,0);
  message.dispose();
});

test("inventory, targeted lift, refresh and collection state are driven by Lang",async()=>{
  const {message,machine,buttons,key,tick}=rig();
  const text=fixture("select");
  message.set(text,true);
  assert.deepEqual(machine.log,[]);
  assert.equal(message.canPress(key("Checking toys…")),false);
  message.finish();await wait(0);
  assert.deepEqual(buttons().map(b=>b.props.label),["Frog","Capy","Bun","Pick a toy"]);
  for(const toy of toys) {
    await message.press(key(toy.id));
    const control=key("Get "+toy.id);
    const one=message.press(control), two=message.press(control);
    await wait(0);
    assert.equal(machine.pass?.toy,toy);
    assert.ok(buttons().every(b=>!message.canPress(b)));
    tick(4.5);await Promise.all([one,two]);await wait(0);
    assert.equal(machine.log.filter(e=>e==="lift("+toy.id+")").length,1);
    assert.ok(machine.won.has(toy.id));
    assert.equal(buttons().some(b=>b.props.label===toy.id),false);
  }
  assert.deepEqual(machine.log.filter(e=>e==="inventory()").length,4);
  assert.equal(message.canPress(key("All collected")),false);
  message.dispose();
});

test("timed hits and a miss use the same validated, deterministic lift",async()=>{
  for (const goal of [...toys,undefined]) {
    const {message,machine,key,tick}=rig();
    message.set(fixture("single"));
    await message.press(key("Start"));
    machine.scanning=true;
    for(let n=0;n<600 && Math.abs(machine.x-(goal?.x??.83))>.038;n++) machine.tick(1/60);
    await message.press(key("Stop X"));
    for(let n=0;n<600 && Math.abs(machine.z-(goal?.z??-.81))>.038;n++) machine.tick(1/60);
    await message.press(key("Stop depth"));
    const pending=message.press(key("Grab!"));
    await wait(0); tick(4.5); await pending;
    assert.deepEqual(machine.log,["lock(1)","lock(2)","lift()",goal ? goal.id+" won!" : "Miss!"]);
    assert.equal(message.frame.state.$step,1);
    assert.equal(machine.axis,1);
    message.dispose();
  }
});

test("bad payloads and out-of-order attempts do not move a prize",async()=>{
  const {machine} = rig();
  for(const args of [{},{id:"Missing"},{id:"Frog",extra:true},{axis:1}]) {
    await assert.rejects(machine.tools.lift(args));
  }
  await assert.rejects(machine.tools.lock({axis:2}));
  await assert.rejects(machine.tools.lock({axis:1,extra:"x"}));
  await assert.rejects(machine.tools.inventory({extra:1}));
  assert.deepEqual(machine.log,[]);
  assert.equal(machine.axis,1);
  assert.equal(machine.won.size,0);
});

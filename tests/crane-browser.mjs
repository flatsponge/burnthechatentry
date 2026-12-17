import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { serve, settle, startBrowser } from "./browser-helpers.mjs";

const dir=process.env.PROOF_DIR || ".test-results";
await mkdir(dir,{recursive:true});
const server=await serve();
const errors=[], offsite=[];
let browser=await startBrowser(), release;
const programs = {
  split:'root = Card([pre, go, end])\n$n = 0\nq = Query("inventory", {}, null)\nl = Mutation("lift", {id:"Bun"})\npre = Button("Pre", @Set($n, $n + 1))\ngo = Button("Go", @Run(l))\ntrailing = "🌱"\n',
  custom:'root = Card([go])\n$n = 0\ngo = Button("Tap", @Set($n, $n + 1))'
};
const wire=createServer((req,res)=>{
  res.writeHead(200,{"Access-Control-Allow-Origin":new URL(server.url).origin,"Content-Type":"text/plain; charset=utf-8"});
  const bytes=Buffer.from(programs.split);
  const mid=bytes.indexOf(Buffer.from("🌱"))+2;
  res.write(bytes.subarray(0,mid));
  release=()=>res.end(bytes.subarray(mid));
});
wire.listen(0,"127.0.0.1");
await once(wire,"listening");
const url="http://127.0.0.1:"+wire.address().port+"/data";
async function open(width,height,touch=false,gl=true) {
  const page=await browser.newPage({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,reducedMotion:"reduce"});
  page.setDefaultTimeout(60_000);
  page.on("pageerror",e=>errors.push(String(e)));
  await page.route("**/*",route=>{
    const target=route.request().url();
    if(target.startsWith(server.url)||target===url)return route.continue();
    offsite.push(target);return route.abort();
  });
  const origin=new Date("2026-12-17T09:30:00Z");
  await page.clock.install({time:origin});
  await page.goto(server.url+"?test=1");
  await page.waitForFunction(()=>!!window.__one);
  assert.equal(await page.evaluate(()=>!!window.__one.station),gl);
  await settle(page);
  await page.clock.pauseAt(new Date(+origin+900_000));
  await page.clock.fastForward(110);
  assert.ok(await page.evaluate(()=>document.body.scrollWidth <= window.innerWidth));
  return page;
}
const state = p=>p.evaluate(()=>{
  const {message:m, station:s,game:g}=window.__one;
  return {state:m.frame.state,streaming:m.frame.streaming,source:m.source,policy:m.frame.policyError,
    keys:s.deck.keys.map(k=>[k.box.text,k.mesh.uniqueId,k.box.active]),log:g.log,won:[...g.won],target:g.target?.id,
    axis:g.axis,x:g.x,z:g.z,focus:s.hud.records.find(r=>r.control===s.hud.texture.focusedControl)?.box.text,
    event:document.querySelector("#trace").textContent, surfaceVisible:!!s.deck.screen};
});
const snap=(p,file)=>p.screenshot({path:dir+"/"+file+".png",fullPage:true});
const step=(p,ms=110)=>p.clock.fastForward(ms);
async function wait(p,predicate,n=70,increment=92) {
  for(let i=0;i<n;i++) {
    const current=await state(p); if(predicate(current))return current;
    await step(p,increment);
  }
  throw Error("Condition failed: "+JSON.stringify(await state(p)));
}
async function press(p,key="Space"){await p.keyboard.press(key);await step(p);}
async function html(p,selector) {
  const b=await p.locator(selector).boundingBox();
  assert.ok(b,selector); await p.mouse.click(b.x+b.width/2,b.y+b.height/2);await step(p);
}
async function program(p,source,mode="run"){
  const draft=p.locator("#source");
  await draft.focus();await p.keyboard.press("Control+a");await p.keyboard.insertText(source);
  if(!source) await p.keyboard.press("Backspace");
  await html(p,"#"+mode);
}
async function at(p,label) {
  return p.evaluate(label=>{
    const {station:{deck,camera,scene}}=window.__one;
    const k=deck.keys.find(k=>k.box.text===label);
    if(!k)throw Error("No key "+label);
    const V=k.face.position.constructor;
    const b=document.querySelector("#arcade").getBoundingClientRect();
    const pos=V.Project(V.Zero(),k.face.computeWorldMatrix(true),scene.getTransformMatrix(),camera.viewport.toGlobal(b.width,b.height));
    return {x:b.x+pos.x,y:b.y+pos.y};
  },label);
}
async function pick(p,label,touch=false){
  const {x,y}=await at(p,label);
  if(touch)await p.touchscreen.tap(x,y);
  else await p.mouse.click(x,y);
  await step(p);
}
try {
  const p=await open(1280,800);
  await snap(p,"one-button");
  await html(p,"#stream");
  await wait(p,s=>s.keys[0]?.[0]==="Start" && s.keys[0]?.[2] && s.streaming);
  await html(p,"#pause");
  await p.keyboard.down("Space");await step(p);await p.keyboard.down("Space");await p.keyboard.up("Space");
  const early=await state(p);
  assert.equal(early.state.$step,1);assert.equal(early.keys[0][2],false);assert.equal(early.streaming,true);
  await pick(p,"Stop X");assert.deepEqual((await state(p)).log,[]);
  await snap(p,"one-early");
  await html(p,"#finish");
  const closed=await wait(p,s=>!s.streaming);
  assert.equal(closed.keys[0][1],early.keys[0][1]);
  await wait(p,s=>Math.abs(s.x)<.17);
  await p.keyboard.down("Space");await step(p);await p.keyboard.down("Space");await step(p);await p.keyboard.up("Space");
  assert.deepEqual((await state(p)).log,["lock(1)"]);
  await wait(p,s=>s.target==="Capy");
  await pick(p,"Stop depth");
  assert.equal((await state(p)).axis,3);
  const grab=await at(p,"Grab!");
  await p.mouse.dblclick(grab.x,grab.y);
  await step(p);
  assert.deepEqual((await state(p)).log,["lock(1)","lock(2)","lift()"]);
  await html(p,'[data-source="select"]');
  assert.equal((await state(p)).state.$step,3,"cannot swap in flight");
  await wait(p,s=>s.won.length===1 && s.state.$step===1);
  assert.deepEqual((await state(p)).won,["Capy"]);
  await html(p,'[data-source="select"]');
  await wait(p,s=>s.keys.length===3);
  assert.deepEqual((await state(p)).keys.map(v=>v[0]),["Frog","Bun","Pick a toy"]);
  await html(p,"#hud");
  await press(p,"Tab");await press(p);await press(p,"Tab");
  assert.equal((await state(p)).focus,"Get Bun");
  await press(p,"Enter");
  await wait(p,s=>s.won.length===2 && s.keys.length===2);
  assert.deepEqual((await state(p)).won,["Capy","Bun"]);
  await html(p,'[data-source="ship"]');await press(p,"Enter");
  assert.equal((await state(p)).event,"Ship it");
  assert.ok((await state(p)).surfaceVisible);
  await snap(p,"one-organizer");
  await program(p,programs.custom);await pick(p,"Tap");
  const original=await state(p);
  assert.equal(original.state.$n,1);
  await program(p,'go = Button("Tap", @Set($n, $n + 7))',"patch");
  await pick(p,"Tap");
  const patched=await state(p);
  assert.equal(patched.state.$n,8);assert.equal(original.keys[0][1],patched.keys[0][1]);
  await program(p,'go = Button("Tap", @Set($n, 99)',"patch");
  assert.equal((await state(p)).source,patched.source);
  await program(p,"root = Card([])","patch");await press(p);
  assert.equal((await state(p)).keys.length,0); assert.equal((await state(p)).state.$n,8);
  await program(p,'root = Card([Button("Tap")])\nq=Query("lift",{id:"Frog"},{})');
  assert.equal((await state(p)).policy,"Blocked query: lift");
  const before=(await state(p)).log.length;
  // Pass actual network bytes to the SDK rather than a pre-decoded string. The
  // server will not release the second half of a four-byte scalar until signalled.
  await p.evaluate(url=>{
    window.incoming=fetch(url).then(response=>window.__one.message.consume(response.body)).then(()=>true);
  },url);
  const wireFrame=await wait(p,s=>s.keys.length===2 && s.streaming);
  await pick(p,"Pre");await pick(p,"Go");
  assert.equal((await state(p)).state.$n,1);
  assert.equal((await state(p)).log.length,before);
  release(); await p.evaluate(()=>window.incoming);await step(p);
  const after=await state(p);
  assert.equal(after.source,programs.split);assert.equal(after.keys[0][1],wireFrame.keys[0][1]);
  assert.deepEqual(after.log.slice(before),["inventory()"]);
  await p.close();
  const phone=await open(390,844,true);
  await html(phone,'[data-source="select"]');
  await pick(phone,"Capy",true);
  assert.equal((await state(phone)).state.$pick,"Capy");
  await snap(phone,"one-phone");
  await pick(phone,"Get Capy",true);
  await wait(phone,s=>s.won.length===1 && s.keys.length===3);
  assert.deepEqual((await state(phone)).log,["inventory()","lift(Capy)","Capy won!","inventory()"]);
  await phone.close();
  await browser.close();browser=await startBrowser({webgl:false});
  const noGL=await open(1040,720,false,false);
  assert.match(await noGL.locator("#fallback pre").textContent(),/Button Start/);
  assert.deepEqual(errors,[]);assert.deepEqual(offsite,[]);
  console.log("One Button: PASS real picks, paused UTF-8, hit, HUD tab, hold, dual click, patch, removal, organizer, mobile and no-WebGL.");
} finally {
  release?.(); wire.closeAllConnections();wire.close();
  await browser.close();await server.close();
}

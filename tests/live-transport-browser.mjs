import assert from "node:assert/strict";
import { preview } from "vite";
import { startBrowser } from "./browser-helpers.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer as localHttp } from "node:http";
const upstream = localHttp();
let release=null;
const scripts={"Incomplete press then restore":{"parts":["root = Card([a])\n$n=0\na=Button(\"Pre\",@Set($n,$n+1))\n","bad = "],"pause":0,"judgeEarly":true,"end":"length","done":true,"restore":true},"Transport truncation must restore":{"parts":["root = Card([a])\n$n=0\na=Button(\"Pre\",@Set($n,$n+1))\n","ignored after partial"],"pause":0,"judgeEarly":true,"end":"stop","done":false,"restore":true},"Cancel generation before commit":{"parts":["root = Card([a])\n$n=0\na=Button(\"Pre\",@Set($n,$n+1))\n","tail=123"],"pause":0,"judgeEarly":true,"cancel":true,"end":"stop","done":true,"restore":true},"Valid model motion-free fragment":{"parts":["root = Card([a])\n$n=0\na=Button(\"Pre\",@Set($n,$n+1))\n","idle = 123"],"pause":0,"judgeEarly":true,"end":"stop","done":true,"completed":true,"expected":1},"Patch invalid anchor must preserve":{"parts":["b = Button(\"Keep\",@Set($n,))\n",""],"pause":0,"end":"stop","done":true,"restore":true,"mode":"edit"}};
let upstreamRequests=[],unexpected=[];
let keyPort;
if(upstream){
 const emit=(r,s,finish=false)=>r.write("data: "+JSON.stringify({choices:[finish?{delta:{},finish_reason:s}:{delta:{content:s}}]})+'\n\n');
 upstream.on("request",async(req,res)=>{
  assert.equal(req.method,'POST');assert.equal(req.url,'/v1/chat/completions');
  let buffers=[];for await (const chunk of req)buffers.push(chunk);
  const a=JSON.parse(Buffer.concat(buffers).toString()); const user=a.messages[1].content;
  upstreamRequests.push({user,model:a.model,stream:a.stream});
  const k=Object.keys(scripts).find(t=>user.endsWith(t));
  if(!k){res.writeHead(500).end();return;}
  const s=scripts[k];res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8'});
  for(let i=0;i<s.parts.length;i++){
    emit(res,s.parts[i]);
    if(i===s.pause)await new Promise(r=>{release=r;res.once('close',r)});
  }
  if(s.end)emit(res,s.end,true);
  if(s.done)res.end("data: [DONE]\n\n");else res.end();
 });
 await new Promise(r=>upstream.listen(0,"127.0.0.1",r));keyPort=upstream.address().port;
 process.env.ONE_BUTTON_MODEL_URL='http://127.0.0.1:'+keyPort+'/v1/chat/completions';
}
process.env.ONE_BUTTON_LIVE="1";process.env.ONE_BUTTON_MODEL="local-transport-test";
const vite=await preview({preview:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'});

const url='http://127.0.0.1:'+vite.httpServer.address().port;
const bad=await fetch(url+"/api/one-button",{method:"POST",headers:{origin:"http://malicious.test","content-type":"application/json"},body:'{}'});
assert.equal(bad.status,403);
assert.equal(upstreamRequests.length,0);
const browser=await startBrowser();
const errors=[];
// Test transport only. No local or remote model is being run here.
const pause=async p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const testState=async(p)=>p.evaluate(()=>{
 const {station:s,message:m,game:g,player:r}=window.__one,canvas=document.querySelector("#arcade"),rect=canvas.getBoundingClientRect();
 const pos=k=>{const V=s.camera.position.constructor;const v=V.Project(V.Zero(),k.face.computeWorldMatrix(true),s.scene.getTransformMatrix(),s.camera.viewport.toGlobal(rect.width,rect.height));return [v.x+rect.x,v.y+rect.y];}
 return {
  keys:s.deck.keys.map(k=>[k.box.text,!!k.box.active,k.mesh.uniqueId,pos(k),k.mesh.position.y,k.mesh.position.x]),
  hud:s.hud.visible,screen:s.deck.screen?.records.map(rec=>[rec.box.kind,rec.box.text]),
  state:m.frame.state, toolLog:g.log.slice(), won:[...g.won], busy:!!g.pass,
  parse:m.frame.errors.map(e=>({code:e.code,message:e.message})),policy:m.frame.policyError,
  streaming:m.frame.streaming, rejected:window.__one.player.rejectedRaw, source:m.source, display:document.querySelector("#source").value,
  status:document.querySelector("#live-status")?.textContent,
  trace:document.querySelector("#trace").textContent, origin:document.querySelector("#origin").textContent,
  livePanel:!document.querySelector("#live")?.hidden,model:document.querySelector("#live-model")?.textContent,
  generating:!document.querySelector("#stop-live")?.hidden, width:document.body.scrollWidth, viewport:innerWidth
 };
});
async function open(w=1060,h=730,touch=false){
 const p=await browser.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch?2:1,reducedMotion:'reduce'});
 p.on("pageerror",e=>errors.push(String(e)));
 p.on("requestfailed",q=>{if(!q.url().startsWith(url+"/"))errors.push(q.url())});
 await p.route("**/*",route=>{if(route.request().url().startsWith(url+"/"))return route.continue();unexpected.push(route.request().url());return route.abort()});
 await p.goto(url+"/?test=1",{timeout:100000,waitUntil:'domcontentloaded'});await p.evaluate(()=>document.fonts.ready);await p.waitForFunction(()=>window.__one?.station!=null,{},{timeout:100000});return p;
}
async function physical(p,label){await pause(p);const k=(await testState(p)).keys.find(k=>k[0]===label);assert(k,"No physical key "+label);assert(k[1],"Inactive key "+label);await p.mouse.click(...k[3]);await pause(p);}
async function waitIdle(p){await p.waitForFunction(()=>!window.__one?.message.frame.streaming&&!window.__one?.game.pass&&document.querySelector("#stop-live")?.hidden,{},{timeout:60000});}
async function apply(p,source){await p.fill("#source",source);await p.click("#run");await waitIdle(p)}
async function launch(p,mode,request){await p.fill("#ask",request);await p.click(mode==='edit'?'#revise':'#generate');}

try {
  /* Synthetic SSE used only for adversarial transport, never as inference proof. */
  for(const [name,v] of Object.entries(scripts)){ 
   const p=await open(),prior='root = Card([b])\n$n=0\nb=Button("Keep",@Set($n,$n+2))\n';
   await apply(p,prior); await physical(p,"Keep");const start=await testState(p),mode=v.mode??'new';
   await launch(p,mode,name);
   let middle;
   if(v.pause!=null){
    for(let i=0;i<200&&!release;i++)await sleep(20); assert(release,"Mock sender did not receive request");
    if(v.judgeEarly) await p.waitForFunction(()=>window.__one.station.deck.keys.some(k=>k.box.text==='Pre'&&k.box.active),null,{timeout:15000});
    await pause(p);middle=await testState(p);
    if(v.judgeEarly){assert(middle.keys.some(k=>k[0]==='Pre'&&k[1]));await physical(p,'Pre');}
    if(v.cancel)await p.click('#stop-live');
    release();release=null;
   }
   await waitIdle(p);await pause(p);
   const end=await testState(p);
   if(v.restore){
     assert.equal(end.source,start.source);assert.deepEqual(end.state,start.state);
     assert.deepEqual(end.toolLog,start.toolLog);await physical(p,"Keep");assert.equal((await testState(p)).state.$n,4);
   }else if(v.completed){
     assert.equal(end.state.$n,v.expected??0);assert(end.source.includes("Pre"));assert.equal(end.toolLog.length,0);
   }
   if(v.mode==='edit') {assert.equal(middle?.keys?.[0]?.[2],start.keys?.[0]?.[2]);assert.equal(end.keys[0][2],start.keys[0][2]);}
   console.log(JSON.stringify({name,pass:true,start:{state:start.state,keys:start.keys.map(k=>k.slice(0,3))},middle:middle&&{keys:middle.keys.map(k=>k.slice(0,3)),state:middle.state,status:middle.status,log:middle.toolLog},end:{state:end.state,keys:end.keys.map(k=>k.slice(0,3)),note:end.status,log:end.toolLog}}));await p.close();
  }
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log("Live transport browser: PASS",upstreamRequests.length,"scripted SSE cases. (No inference.)");
} finally {try{await browser.close();await vite.close()}finally{if(upstream){upstream.closeAllConnections();upstream.close()}}}


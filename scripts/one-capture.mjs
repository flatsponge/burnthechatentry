/**
 * 54-second, fully local browser proof. The page sees ordinary pointer/keyboard
 * events. Playwright controls time for reproducible aim and annotates the cursor.
 * Never set a score, dispatch an action, or reach into the sim to move an object.
 */
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";
import { serve, startBrowser, settle } from "../tests/browser-helpers.mjs";

const fps = 15, duration = 54;
const dir = resolve(process.env.CAPTURE_DIR || ".test-results/one-frames");
const rehearse = process.env.REHEARSE === "1";
const server = await serve();
const browser = await startBrowser();
const errors = [], checks = [], marks = [];
await mkdir(dir, {recursive:true});

try {
  const page = await browser.newPage({ viewport: {width:1280,height:660}, reducedMotion:"reduce" });
  page.on("pageerror", e => errors.push(String(e)));
  const origin = new Date("2026-12-17T09:30:00Z");
  await page.clock.install({ time: origin });
  await page.goto(server.url+"?test=1");
  await page.waitForFunction(()=>window.__one?.station?.deck.keys.length);
  await settle(page);
  await page.clock.pauseAt(new Date(+origin+900_000));
  await page.clock.fastForward(68);
  await page.emulateMedia({reducedMotion:"no-preference"});
  const addCursor = () => page.evaluate(()=>{
    const cursor = document.createElement("div");
    cursor.style.cssText = "pointer-events:none;position:fixed;z-index:9;width:25px;height:32px;filter:drop-shadow(0 2px 2px #32000055)";
    cursor.innerHTML = '<svg viewBox="0 0 30 38" width="25" height="32"><path d="M3 3 l2 28 6-7 5 11 6-3-5-11 10-1Z" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" fill="#341923"/></svg>';
    const halo=document.createElement("div");
    halo.style.cssText="position:absolute;left:2px;top:2px;width:44px;height:44px;border:3px solid #E54319;border-radius:50%";
    cursor.prepend(halo);document.body.append(cursor);
    window.pointer=(x,y,n)=>{
      cursor.style.left=x-2+"px";cursor.style.top=y-2+"px";
      halo.style.opacity=1-n;halo.style.transform="translate(-50%,-50%) scale("+(.4+n*.8)+")";
    };
  });

  await addCursor();

  // Real viewport projection. Never substitute DOM buttons for generated keys.
  const key = text => page.evaluate(text=>{
    const {deck,camera,scene} = window.__one.station;
    const item = deck.keys.find(k=>k.box.text===text);
    if (!item) throw Error("No key: " + text + " / " + deck.keys.map(k=>k.box.text));
    const {face} = item;
    const rect=document.querySelector("canvas").getBoundingClientRect();
    const V=face.position.constructor;
    const pt=V.Project(V.Zero(),face.computeWorldMatrix(true),scene.getTransformMatrix(),
      camera.viewport.toGlobal(rect.width,rect.height));
    return {x:pt.x+rect.x,y:pt.y+rect.y};
  },text);
  const el=async selector=>{
    const b=await page.locator(selector).boundingBox();
    assert.ok(b,selector);return {x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const read=()=>page.evaluate(()=>{
    const {station:s,message:m,game:g}=window.__one;
    return {
      state:m.frame.state,streaming:m.frame.streaming,bytes:new TextEncoder().encode(m.source).length,
      buttons:s.deck.keys.map(k=>[k.box.text,k.box.active]),mesh:s.deck.keys.map(k=>k.mesh.uniqueId),
      axis:g.axis,x:g.x,z:g.z,target:g.target?.id,log:g.log,won:[...g.won],errors:m.frame.errors,
      hud:s.hud.visible, event:document.querySelector("#trace").textContent
    };
  });
  let frame=0, cursor={x:675,y:582}, pulse=-100;
  const time=()=>frame/fps;
  const stamp=()=>String(frame).padStart(5,"0")+".jpg";
  const capture=async (staticFrame=false)=>{
    if (frame>=duration*fps) throw Error("Film exceeded "+duration+" seconds");
    const path=dir+"/"+stamp();
    if (!rehearse) {
      if (staticFrame && frame>0) await copyFile(dir+"/"+String(frame-1).padStart(5,"0")+".jpg",path);
      else {
        await page.evaluate(([x,y,d])=>window.pointer(x,y,d),[cursor.x,cursor.y,Math.min(1,(time()-pulse)/.38)]);
        await page.screenshot({path,type:"jpeg",quality:96});
      }
    }
    const dt=Math.round((frame+1)*1000/fps)-Math.round(frame*1000/fps);
    frame++;
    if (!staticFrame) await page.clock.fastForward(dt);
  };
  const hold=async (seconds,still=false)=>{
    const n=Math.round(seconds*fps);
    for(let i=0;i<n;i++) await capture(still && i>6 && time()-pulse>.5);
  };
  const move=async (to,seconds=.44)=>{
    const start=cursor, target=await to;
    const n=Math.round(seconds*fps);
    for(let i=1;i<=n;i++) {
      const t=i/n,u=t*t*(3-2*t);
      cursor={x:start.x+(target.x-start.x)*u,y:start.y+(target.y-start.y)*u};
      await page.mouse.move(cursor.x,cursor.y);
      await capture();
    }
  };
  const click=async target=>{
    if(target) await move(target);
    pulse=time();
    await page.mouse.click(cursor.x,cursor.y);await capture();
  };
  const check=async (label,verify)=>{
    const state=await read();
    console.log("At",time().toFixed(2),label,JSON.stringify(state));
    if(!verify(state)) {await page.screenshot({path:dir+"/failure.png"}); throw Error(label);}
    checks.push({time:time(),label,state});
  };
  const mark=(label,caption)=>marks.push([time(),label,caption]);
  const wait=async (condition,limit=75)=>{
    for(let i=0;i<limit;i++){if(condition(await read()))return; await capture();}
    throw Error("Event timeout: "+JSON.stringify(await read()));
  };
  const paste=async (src,apply)=>{
    await click(el("#source"));await page.keyboard.press("Control+a");await hold(.27);
    await page.keyboard.insertText(src);await hold(.68,true);
    await click(el("#"+apply));await hold(.47,true);
  };
  mark("01  /  STREAM","Born in OpenUI Lang. Picked in Babylon.js. Local replay.");
  await hold(.85,true);
  await click(el("#stream"));
  await move(el("#pause"));
  await wait(v=>v.buttons.some(([t,a])=>t==="Start"&&a));
  await click();
  await check("Paused before EOF",s=>s.streaming && !s.log.length && s.bytes < 403);
  mark("02  /  PRESS","Paused mid-stream. Start works. Motor calls wait.");
  await click(key("Start"));
  await hold(.68);
  await check("Early state only",s=>s.state.$step===1 && !s.buttons[0][1] && !s.log.length);
  await click(key("Stop X"));
  await check("Motor gated",s=>s.state.$step===1 && !s.log.length);
  await click(el("#finish"));
  await wait(s=>!s.streaming);
  await check("State survives EOF",s=>s.state.$step===1 && s.buttons[0][1]);
  mark("03  /  AIM","One button now locks X, locks depth, then lowers the claw.");
  await move(key("Stop X"));
  await wait(s=>Math.abs(s.x)>.65 && Math.abs(s.x)<.96);
  await click();
  await check("One lock",s=>s.axis===2 && s.log.length===1);
  await hold(.92);
  await click(key("Stop depth"));
  await hold(.6,true);
  await check("A real miss lined up",s=>s.axis===3 && !s.target && s.log.length===2);
  await click(key("Grab!"));
  await hold(2.85);
  await check("Miss without payout",s=>!s.won.length && s.log.includes("Miss!"));
  mark("04  /  SWAP","Too fast? Stream a different control panel onto the same machine.");
  await click(el('[data-source="select"]'));
  await wait(s=>!s.streaming && s.buttons.length===4);
  await check("Inventory creates keys",s=>s.buttons.map(k=>k[0]).join()==="Frog,Capy,Bun,Pick a toy");
  mark("05  /  @EACH","Query found three toys. Each toy becomes a pickable 3D key.");
  await hold(.81,true);
  await click(key("Capy"));
  await hold(1.02,true);
  await check("Local selection",s=>s.state.$pick==="Capy" && s.buttons[3][0]==="Get Capy");
  await click(key("Get Capy"));
  mark("06  /  @RUN","A single lift delivers Capy. The next query removes its key.");
  await hold(4.44);
  await check("Payout",s=>s.won.join()==="Capy" && s.buttons.length===3 && s.log.filter(x=>x==="lift(Capy)").length===1);
  await hold(1.22,true);
  mark("07  /  CUSTOM","Paste a new program. A press adds one. No crane code involved.");
  await paste('root = Card([go])\n$n = 0\ngo = Button("Tap", @Set($n, $n + 1))', "run");
  await click(key("Tap"));
  await hold(1.15,true);
  await check("Fresh program",s=>s.state.$n===1);
  const original=checks.at(-1).state.mesh[0];
  mark("08  /  PATCH","Same label and mesh. Change +1 to +7. The previous count stays.");
  await paste('go = Button("Tap", @Set($n, $n + 7))', "patch");
  await click(key("Tap"));
  await hold(1.42,true);
  await check("New action, retained mesh",s=>s.state.$n===8 && s.mesh[0]===original);
  mark("09  /  REMOVE","Remove the button. Even pressing Space cannot advance the count.");
  await paste("root = Card([])", "patch");
  await page.keyboard.press("Space"); await hold(.66,true);
  await check("Inert empty card",s=>!s.buttons.length && s.state.$n===8);
  mark("10  /  REUSE","OpenUI’s own four-line example, on a mesh and a Babylon HUD.");
  await click(el('[data-source="ship"]'));
  await wait(s=>!s.streaming && s.hud);
  await hold(1.05,true);
  await page.keyboard.press("Enter");
  await check("Organizer action",s=>s.event==="Ship it" && !s.errors.length);
  await hold(.89,true);
  mark("11  /  STOCK","Verbatim upstream OpenUI: tables, charts, tabs and forms.");
  await page.goto(server.url+"recipes.html?test=1");
  await addCursor();
  const recipe=async (condition)=>{
    for(let i=0;i<42;i++){
      if(await page.evaluate(condition))return;
      // Date override controls the local test fixture, never changes its data.
      await page.clock.fastForward(18);
      await page.waitForTimeout(22);
    }
    throw Error("Recipe setup timed out.");
  };
  const recipePick=(kind,text=null)=>page.evaluate(({kind,text})=>{
    const {stage}=window.__recipes, box=document.getElementById("recipes").getBoundingClientRect();
    const rec=stage.hud.records.find(r=>r.box.kind===kind && (text===null||r.box.text===text));
    if(!rec) throw Error("Missing "+kind+" "+text);
    const m=rec.control._currentMeasure, size=stage.hud.texture.getSize();
    return {x:box.x+(m.left+m.width/2)*box.width/size.width,y:box.y+(m.top+m.height/2)*box.height/size.height};
  },{kind,text});
  async function recipeCheck(label, condition) {
    await recipe(condition);
    const state=await page.evaluate(()=>({state:window.__recipes.message.frame.state,tools:window.__recipes.host.history}));
    checks.push({time:time(),label,state});
    console.log("At",time().toFixed(2),label,JSON.stringify(state));
  }
  await recipe(()=>window.__recipes?.stage?.hud.records.some(r=>r.box.text==="raycaster"));
  await click(recipePick("input"));
  await page.keyboard.type("ray",{delay:42});await hold(.50);
  await recipeCheck("Stock table filters with native input",()=>window.__recipes.message.frame.state.$search==="ray"&&
    !window.__recipes.stage.hud.records.some(r=>r.box.text==="letterpress"));
  await click(el('[data-example="analytics"]'));
  await recipe(()=>window.__recipes.stage.hud.records.some(r=>r.box.text==="478"));
  mark("12  /  DATA","Change the range. One query updates the readings and chart.");
  await click(recipePick("button","7 days  ▾"));
  await recipe(()=>window.__recipes.stage.hud.records.some(r=>r.box.text==="14 days"));
  await click(recipePick("button","14 days"));await hold(1.20);
  await recipeCheck("Stock chart updates with scoped query",()=>window.__recipes.stage.hud.records.some(r=>r.box.text==="977")&&
    window.__recipes.stage.hud.records.some(r=>r.box.kind==="line"));
  mark("13  /  INSTALL","npm ci && npm run dev   •   No account or model download.");
  await hold((duration*fps-frame)/fps,true);
  assert.deepEqual(errors,[]);
  assert.equal(frame,duration*fps);
  if(!rehearse)await writeFile(dir+"/capture.json",JSON.stringify({fps,duration,errors,checks,marks},null,2));
  console.log("Verified", frame, "frames",checks.length,"checkpoints");
}finally{
  await browser.close(); await server.close();
}

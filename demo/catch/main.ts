import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/600.css";
import "./style.css";
import { type ElementNode } from "@openuidev/lang-core";
import { OpenUIMessage, walk } from "../../src/message.js";
import {
  EMPTY_PROGRAM, OFFLINE_BRAKE, OFFLINE_RECOVERY, OFFLINE_PEDAL, PARTS, partLibrary, validateProgram,
  type Part, type Program, type PartKey
} from "./program.js";
import { mountProvider, type LiveProvenance } from "./provider-ui.js";
import { CatchMachine, type Signal } from "./machine.js";
import { buildScene, type Station } from "./scene.js";

function byId<T extends HTMLElement=HTMLElement>(id:string) {
  const node=document.getElementById(id);
  if(!node)throw new Error("Missing UI: "+id);
  return node as T;
}
const canvas=byId<HTMLCanvasElement>("game");
const stage=canvas.closest<HTMLElement>(".stage")!;
const cue=stage.querySelector<HTMLElement>(".cue")!;
const title=byId("cue-title"),detail=byId("cue-detail"), ticker=byId("ticker"), hint=byId("guidance");
const status=byId("provider-status"), instructions=byId<HTMLInputElement>("instruction");
const start=byId<HTMLButtonElement>("start"), brakeSample=byId<HTMLButtonElement>("offline-brake"), rescueSample=byId<HTMLButtonElement>("offline-rescue"), pedalSample=byId<HTMLButtonElement>("offline-pedal");
const clear=byId<HTMLButtonElement>("clear-wiring"),reset=byId<HTMLButtonElement>("reset");
const release=byId<HTMLButtonElement>("release-aim"),keys=byId("keys"), keyHint=byId("key-hint");
const soundButton=byId<HTMLButtonElement>("sound"),programCode=byId("code"),provenance=byId("provenance");
const sceneStart = performance.now();

let station:Station|undefined, program:Program|undefined, wiring:"offline"|"live"|undefined;
let model:string|null=null, gesture: undefined|{pointer:number; x:number;y:number;pick:ReturnType<Station["pick"]>; aim:boolean; program?:Program};
const nodes=new Map<Part,ElementNode>();
const game=new CatchMachine();
let lastPaint="";
let pending=false, audio:AudioContext|undefined, audible=false;
const listeners=new AbortController();
const listener={signal:listeners.signal};

function tell(text:string,state="ready"){
  status.textContent=text;status.dataset.state=state;
}
function text(element:HTMLElement,next:string){if(element.textContent!==next)element.textContent=next;}

const sounds: Record<Signal, readonly [number,number,number][]> = {
  coin:[[.0,534,.07],[.073,830,.13]],
  spring:[[.0,210,.17],[.13,147,.13],[.28,89,.09]],
  clank:[[.0,315,.12],[.04,124,.19]],
  brake:[[.0,252,.085],[.06,180,.071]],
  release:[[.0,290,.074],[.032,420,.11]],
  pedal:[[.0,410,.055],[.036,548,.10]],
  claw:[[.0,168,.10],[.071,208,.16]],
  miss:[[.0,275,.09],[.091,171,.17]],
  catch:[[.0,760,.09],[.078,1020,.14]],
  win:[[.0,493,.18],[.105,622,.15],[.21,740,.18],[.33,988,.29]]
};
function playSound(signal:Signal){
  if(!audible||!audio||audio.state!=="running")return;
  const now=audio.currentTime;
  for(const [offset,freq,dur] of sounds[signal]){
    const voice=audio.createOscillator(),gain=audio.createGain(),t=now+offset;
    voice.type=(signal==="clank"||signal==="spring")?"triangle":"sine";
    voice.frequency.setValueAtTime(freq,t);
    if(signal==="claw"||signal==="miss"||signal==="spring")voice.frequency.exponentialRampToValueAtTime(freq*.61,t+dur);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.068,t+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,t+dur);
    voice.connect(gain);gain.connect(audio.destination);voice.start(t);voice.stop(t+dur+.01);
  }
}
soundButton.addEventListener("click",async()=>{
  if(audible){
    audible=false;soundButton.setAttribute("aria-pressed","false");text(soundButton,"Sound off");return;
  }
  try{
    audio ??= new AudioContext();
    await audio.resume();audible=true;soundButton.setAttribute("aria-pressed","true");text(soundButton,"Sound on");
    playSound("release");
  }catch{tell("Sound isn’t available in this browser.","error");}
},listener);
game.onSignal=(signal)=>{playSound(signal);station?.invalidate();};

const message=new OpenUIMessage({library:partLibrary,tools:game.tools,authorizeTool:game.authorize});
function reconcile(){
  nodes.clear();
  walk(message.frame.root,(node)=>{
    const id=node.props.partId;
    if(node.typeName==="PartKey"&&(id==="CoinSlot"||id==="PrizeFlap"))nodes.set(id,node);
  });
}
const dropListener=message.subscribe(reconcile);
message.set(EMPTY_PROGRAM);

const provider = mountProvider({
  current:()=>message.source,
  available:()=>game.canWire?PARTS:[],
  canAsk:()=>game.canWire && !!station,
  isBusy:()=>game.busy||!!game.step||pending||!station,
  epoch:()=>game.epoch,
  install:(candidate:Program,source: LiveProvenance)=>install(candidate,"live",source.model)
});

function syncProgram(controls: readonly PartKey[]){
  text(programCode,message.source);
  text(provenance,
    wiring==="live"?"OpenRouter · "+(model||"model not reported"):
    wiring==="offline"?"Offline example":"No switches wired");
  station?.wires(controls);
}
function withoutWires(){
  program=undefined;wiring=undefined;model=null;
  message.set(EMPTY_PROGRAM);
  syncProgram([]);
}
function install(candidate:Program,source:"offline"|"live",providerModel:string|null=null){
  if(!game.canWire||pending||game.step||!station)return false;
  const old=message.source;
  message.set(candidate.source);
  if(message.frame.errors.length||message.frame.policyError||nodes.size!==candidate.keys.length||
     candidate.keys.some(k=>!nodes.has(k.partId))){
    message.set(old);
    tell("The OpenUI program couldn’t be installed.","error");
    return false;
  }
  program=candidate;wiring=source;model=providerModel;
  syncProgram(candidate.keys); paint();
  return true;
}
function local(sample:string,summary:string){
  provider.cancel();
  if(install(validateProgram(sample,PARTS),"offline")){
    tell(summary);
    canvas.focus({preventScroll:true});
  }
}
brakeSample.addEventListener("click",()=>local(OFFLINE_BRAKE,"Offline wiring: coin slot grabs, flap brakes."),listener);
rescueSample.addEventListener("click",()=>local(OFFLINE_RECOVERY,"Offline wiring: coin slot brakes, flap grabs."),listener);
pedalSample.addEventListener("click",()=>local(OFFLINE_PEDAL,"Offline wiring: coin slot brakes, flap steps the claw."),listener);
clear.addEventListener("click",()=>{
  if(!game.canWire||pending)return;
  provider.cancel();withoutWires();tell("Wires removed. Both parts are inert.");paint();
  canvas.focus({preventScroll:true});
},listener);

function begin(){
  if(!station)return;
  if(game.phase==="restored")restart();
  if(game.start()){tell("Watch the Grab key.");station.invalidate();paint();canvas.focus({preventScroll:true});}
}
function restart(){
  if(!station)return;
  provider.cancel();gesture=undefined;pending=false;
  game.reset();withoutWires();tell("Nothing takes over until you rewire a part.");
  station.invalidate();paint();
}
start.addEventListener("click",begin,listener);
reset.addEventListener("click",restart,listener);
release.addEventListener("click",()=>{game.releaseAim();paint();canvas.focus({preventScroll:true});},listener);

async function partPress(id:Part){
  const node=nodes.get(id);
  if(!game.canWire||!node||pending||game.step||!message.canPress(node)){
    // No original Grab fallthrough, even if a stale native event is delivered.
    return;
  }
  pending=true;station?.tap(id);station?.invalidate();paint();
  try{await message.press(node);}
  catch{tell("That part couldn't fire its assigned action.","error");}
  finally{pending=false;paint();}
}
function activate(pick:ReturnType<Station["pick"]>){
  if(pick==="slot"){if(game.phase==="ready"||game.phase==="restored")begin();}
  else if(pick)void partPress(pick);
}

canvas.addEventListener("pointerdown",e=>{
  if(!station||!e.isPrimary||(e.pointerType==="mouse"&&e.button!==0))return;
  const pick=station.pick(e);
  const aim=!pick && game.canWire;
  if(aim && station.aim(e,false)){station.invalidate();paint();}
  if(!aim&&!pick)return;
  gesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,pick,aim,program};
  canvas.setPointerCapture(e.pointerId);
  canvas.focus({preventScroll:true});
},listener);
canvas.addEventListener("pointermove",e=>{
  if(!station||e.pointerType==="touch")return;
  const target=station.pick(e);
  const selected=target==="slot"?(game.phase==="ready"||game.phase==="restored"):target?nodes.has(target)&&game.canWire:false;
  canvas.style.cursor=selected?"pointer":target?"default":game.canWire?"crosshair":"default";
},listener);
canvas.addEventListener("pointermove",e=>{
  if(!gesture?.aim||gesture.pointer!==e.pointerId||!station||!game.canWire)return;
  if(station.aim(e,true)){station.invalidate();paint();}
},listener);
canvas.addEventListener("pointerup",e=>{
  if(!station||!gesture||e.pointerId!==gesture.pointer)return;
  const g=gesture;gesture=undefined;
  if(g.pick && (g.pick==="slot"||g.program===program) && Math.hypot(e.clientX-g.x,e.clientY-g.y)<16 && station.pick(e)===g.pick)activate(g.pick);
},listener);
for(const event of ["pointercancel","lostpointercapture"] as const)canvas.addEventListener(event,()=>{gesture=undefined;},listener);
canvas.addEventListener("keydown",e=>{
  if(!station||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const key=e.key;
  if(key==="1"||key==="2"){
    if(!game.canWire)return;
    e.preventDefault();if(!e.repeat)void partPress(key==="1"?"CoinSlot":"PrizeFlap");return;
  }
  if(key===" "||key==="Enter"){
    e.preventDefault();if(!e.repeat && (game.phase==="ready"||game.phase==="restored"))begin();
    return;
  }
  if(!game.canWire)return;
  const direction=({
    ArrowLeft:[-.10,0],ArrowRight:[.10,0],ArrowUp:[0,.10],ArrowDown:[0,-.10]
  } as Record<string,readonly [number,number]>)[key];
  if(direction){
    e.preventDefault();
    if(game.aim(game.x+direction[0],game.z+direction[1])){station.invalidate();paint();}
  }
},listener);

function paint(){
  const phase=game.phase,keyState=game.keyState, selected=!!program?.keys.length;
  const grab=program?.keys.find(key=>key.binding==="grab");
  const partName=grab?.partId==="CoinSlot"?"the coin slot":"the prize flap";
  const signature=[phase,keyState,selected,grab?.partId,game.targeted,game.receipt,game.scanReason,!!station].join("|");
  if(lastPaint===signature)return;lastPaint=signature;
  stage.dataset.phase=phase;
  provider.refresh();
  const playing=phase!=="ready";
  reset.hidden=!station||!playing;
  start.hidden=phase!=="ready" && phase!=="restored";
  text(start,phase==="restored"?"Play again":"Start");
  keys.hidden=!game.canWire;
  release.hidden=!game.canWire||game.scanReason!=="aim";
  keyHint.hidden=!selected;
  brakeSample.hidden=pedalSample.hidden=rescueSample.hidden=!game.canWire;
  clear.hidden=!game.canWire||!selected;
  cue.hidden=phase!=="ready" && phase!=="restored";
  if(!station){
    text(title,"WebGL is unavailable.");
    text(detail,"Open in a hardware-accelerated browser to play.");
    text(ticker,"Cabinet offline");text(hint,"");
    start.hidden=true;return;
  }
  if(phase==="ready"){
    text(title,"Catch the broken switch.");
    text(detail,"The machine is about to lose its only Grab key.");
    text(ticker,"Ready");text(hint,"Click Grab or press Start.");
  }else if(phase==="loss"){
    text(ticker,keyState==="seated"?"Powering on":"Grab fell into the bin");
    text(hint,"");
  }else if(phase==="rewire"){
    text(ticker,game.targeted?"Lined up":game.braked?"Brake on":"Rail sweeping");
    if(game.receipt)text(hint,game.receipt);
    else if(!grab)text(hint,selected?"No Grab on this circuit.":"Give the slot or flap a new job.");
    else text(hint,game.targeted?"Press "+partName+" to grab.":game.braked?"Release the brake before lining up.":"Click the brass key or use arrows to aim.");
  }else if(phase==="grab"){
    text(ticker,keyState==="carried"?"Got the key!":"Claw moving");
    text(hint,"");
  }else{
    text(title,"Key restored.");
    text(detail,"Same cabinet. Your controls.");
    text(ticker,"Cabinet saved");text(hint,"Nothing else was replaced.");
  }
}

try{
  station=buildScene(canvas,game);
  syncProgram([]);
  let baseline=performance.now();
  station.engine.runRenderLoop(()=>{
    if(!station)return;
    const now=performance.now(),dt=Math.max(0,Math.min(.7,(now-baseline)/1000));
    baseline=now;
    if(document.hidden)return;
    // Physics and poses are time-domain curves, not frame-dependent integration.
    // Hold on background tab resumption, but let low frame rates keep real-time pace.
    const change=game.tick(dt);paint();station.draw(now,change);
  });
  document.addEventListener("visibilitychange",()=>{baseline=performance.now();station?.invalidate();},listener);
  station.engine.onContextLostObservable.add(()=>tell("Rendering paused. Waiting for WebGL to recover.","error"));
  station.engine.onContextRestoredObservable.add(()=>tell("The cabinet is back."));
}catch(e){
  console.warn("The claw cabinet could not start:",e);
  station=undefined;
  tell("No WebGL cabinet. The app did not send a model request.","error");
}
paint();

if(new URLSearchParams(location.search).get("test")==="1"){
  Object.defineProperty(window,"__catchQA",{value:Object.freeze({
    snapshot:()=>({...game.snapshot(),wiring,binding:program?.keys.map(k=>({...k}))??[],providerModel:model,elapsed:performance.now()-sceneStart}),
    points:()=>station?.points()
  })});
}
window.addEventListener("pagehide",e=>{
  if(e.persisted)return;
  listeners.abort();provider.dispose();dropListener();message.dispose();station?.dispose();void audio?.close();
});

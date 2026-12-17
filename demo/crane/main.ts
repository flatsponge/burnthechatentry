import "./style.css";
import single from "./single.oui?raw";
import select from "./select.oui?raw";
import ship from "./ship.oui?raw";
import { OpenUIMessage, walk, type DeckKey } from "../../src/index.js";
import { createStation } from "./station.js";
import { Machine } from "./machine.js";
import { dataSources } from "@openuidev/lang-core";
import { modelResponse } from "./model-client.js";

declare const __ONE_BUTTON_MODEL__: string;

const $ = <T extends HTMLElement = HTMLElement>(key: string) => document.querySelector<T>(key)!;
const canvas = $<HTMLCanvasElement>("#arcade"), editor = $<HTMLTextAreaElement>("#source");
const highlight = $("#highlight"), hint = $("#hint"), trace = $("#trace"), outcome = $("#outcome");
const pause = $<HTMLButtonElement>("#pause"), finish = $<HTMLButtonElement>("#finish");
const hud = $<HTMLButtonElement>("#hud"), restock = $<HTMLButtonElement>("#restock");
const programs: Record<string, string> = {single,select,ship};
const nav = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-source]"));
const game = new Machine();
const message = new OpenUIMessage({
  tools: game.tools, authorizeTool: game.authorizeTool,
  onAction: e => { trace.textContent = e.humanFriendlyMessage || e.type; }
});
let station: ReturnType<typeof createStation> | undefined;
let selected = "single", focus: DeckKey | undefined, edit = false, busy = false;
let stream: AbortController | undefined, count = 0, paused = false, skip = false;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const help = $("#diagnostic");
let lastHighlight = "", lastText = "";
const liveForm=$<HTMLFormElement>("#live"), ask=$<HTMLTextAreaElement>("#ask");
const generateButton=$<HTMLButtonElement>("#generate"), reviseButton=$<HTMLButtonElement>("#revise"), stopLive=$<HTMLButtonElement>("#stop-live");
const liveStatus=$("#live-status");
let liveMode: "new" | "edit" | undefined, liveLog="", liveError=false, liveDraft="";
let generated=false, rejectedRaw="";
function liveStatusUpdate() {
  const available=!liveForm.hidden;
  if (!available) return;
  generateButton.disabled=busy||!!stream||!ask.value.trim();
  reviseButton.disabled=generateButton.disabled||edit||!message.source.trim()||message.frame.streaming;
  ask.readOnly=!!liveMode;
  stopLive.hidden=!liveMode;
  liveStatus.textContent=liveLog;
  liveStatus.dataset.error=String(liveError);
}

function focusId() { return (focus?.box.node?.componentId ?? focus?.box.node?.statementId ?? "").split(".")[0]; }

function paint() {
  const active = !edit && focusId(), source = editor.value;
  if (lastHighlight === active && lastText === source) return;
  lastText = source; lastHighlight = active || "";
  const frag = document.createDocumentFragment();
  let activeLine = false;
  for (const [i,line] of source.split("\n").entries()) {
    if (i) frag.append("\n");
    const id = line.match(/^([\w$]+)\s*=/)?.[1];
    if (id) activeLine = active === id;
    const lineWrap = document.createElement("span");
    if (activeLine) lineWrap.className = "active";
    for (const part of line.split(/("(?:[^"\\]|\\.)*"|\$\w+|@?\b[A-Z]\w*(?=\())/g)) {
      if (!part) continue;
      const cls = part.startsWith('"') ? "str" : part.startsWith("$") ? "key" : /^@?[A-Z]/.test(part) ? "fn" : "";
      if (!cls) { lineWrap.append(part); continue; }
      const token=document.createElement("span"); token.className=cls; token.textContent=part;
      lineWrap.append(token);
    }
    frag.append(lineWrap);
  }
  frag.append("\n");
  highlight.replaceChildren(frag);
  if (!edit && document.activeElement !== editor) {
    const line = highlight.querySelector<HTMLElement>(".active");
    if (!line && message.frame.streaming) editor.scrollTop=editor.scrollHeight;
    if (line && (line.offsetTop < editor.scrollTop || line.offsetTop + line.offsetHeight > editor.scrollTop + editor.clientHeight)) {
      editor.scrollTop = Math.max(0, line.offsetTop - editor.clientHeight * .33);
    }
  }
  highlight.scrollTop=editor.scrollTop;
}

function status() {
  const f = message.frame;
  const total = new TextEncoder().encode(f.source).length;
  hud.textContent=station?.hud.visible ? "Close HUD" : "HUD";
  $("#progress").textContent = (liveMode==="edit" ? new TextEncoder().encode(liveDraft).length : total) + " B" + (stream ? paused ? " · paused" : " · streaming" : "");
  $("#origin").textContent = liveMode==="edit" ? "Proposed patch" : liveMode||generated ? "Model output" : edit ? "Unapplied edit" : selected ? "Local fixture" : "Your source";
  $("#values").textContent = Object.entries(f.state).filter(([k])=>k.startsWith("$"))
    .map(([k,v])=> k + " = " + JSON.stringify(v)).join(" · ") || "No local state";
  const issue = f.policyError ?? (!f.streaming && (f.errors[0]?.message ?? (f.parse?.meta.incomplete ? "Incomplete statement." : f.parse?.meta.unresolved.length ? "Missing: " + f.parse.meta.unresolved.join(", ") : "")));
  help.dataset.error = issue ? "true" : "false";
  help.textContent = issue || (edit ? "Run or stream the full program. Patch merges named statements and keeps state." :
    selected === "ship" ? "The buildathon’s own sample. Press Ship it to emit its action locally." :
    selected === "single" ? "Change “Start” to “Go”, then press Patch." :
    "Edit a label or action. Patch keeps your current state.");
  pause.hidden = finish.hidden = !stream || !!liveMode;
  pause.textContent = paused ? "Resume" : "Pause";
  editor.readOnly = !!stream;
  $<HTMLButtonElement>("#patch").disabled = !!stream || busy || f.streaming;
  $<HTMLButtonElement>("#run").disabled = $<HTMLButtonElement>("#stream").disabled = busy || !!stream;
  nav.forEach(button => {
    button.disabled=busy||!!liveMode;
    button.setAttribute("aria-pressed", String(selected===button.dataset.source));
  });
  // Arm the visual scan only while a lock action is actually on the deck. A
  // declaration alone cannot start it; neither label nor $state is a protocol.
  const motor = f.parse?.mutationStatements?.filter(q => q.toolAST?.k === "Str" && q.toolAST.v === "lock");
  game.scanning = false;
  walk(f.root, node => {
    if (message.library.components[node.typeName]?.component !== "button") return;
    const plan = node.props.action as { steps?: Array<{ type: string; statementId?: string }> };
    if (plan?.steps?.some(s => s.type === "run" && motor?.some(m => m.statementId === s.statementId))) game.scanning = true;
  });
  restock.hidden = game.won.size === 0;
  restock.disabled = busy || !!stream;
  if (station) {
    const key = station.deck.activeKey;
    hint.textContent = busy ? "Claw in motion…" :
      f.policyError ? "No controls · check source" :
      station.hud.visible ? "HUD · Tap a control or press Enter" :
      station.deck.screen ? "Press the panel or open HUD" :
      !key ? (stream ? "Receiving OpenUI…" : "No controls") :
      !key.box.active ? (stream ? "Waiting for the last byte…" : game.available.length ? "Pick a toy above" : "All collected!") :
      station.deck.keys.length > 1 ? "Tap a key, or use ← → and Space" :
      "Space or tap · " + key.box.text;
  } else {
    hint.textContent="Source preview only";
    const tree:string[]=[];
    walk(f.root,n=>tree.push(n.typeName + " " + (n.props.label ?? n.props.title ?? "")));
    $("#fallback pre").textContent=tree.join("\n");
  }
  liveStatusUpdate(); paint();
}

function setBusy(next: boolean) {
  if (busy === next) return;
  busy=next; status();
}

function selectKey(key?: DeckKey) {
  focus = key;
  if (!edit) paint();
}

function press(key: DeckKey) {
  const source = message.frame.parse && dataSources(message.frame.parse);
  const component = key.box.node?.componentId;
  trace.textContent = (component && source?.components[component]?.props.action?.expr) || key.box.text || "";
}
function focusCanvas() { if (station) canvas.focus({preventScroll:true}); }

game.onEvent = text => {
  trace.textContent=text;
  if (text.startsWith("lift(")) setBusy(true);
};

let notice="";
function feedback() {
  if (busy && !game.pass) setBusy(false);
  if (notice !== game.outcome) {
    notice=game.outcome;
    outcome.textContent=notice;
    outcome.hidden=!notice;
    const captured=notice;
    if (notice) setTimeout(()=> { if(notice===captured) outcome.hidden=true; },1800);
  }
}

/** Real UTF-8 bytes from any edited source. The transport is deliberately local, not an AI claim.
 * Slow down once an actionable key appears, regardless of component identity. */
async function* chunks(source: string, signal: AbortSignal) {
  const bytes=new TextEncoder().encode(source);
  let i=0, latch=false;
  while (i<bytes.length) {
    while (paused && !skip && !signal.aborted) await new Promise(r=>setTimeout(r,36));
    signal.throwIfAborted();
    if (skip) { yield bytes.subarray(i); return; }
    const next = Math.min(bytes.length, i+Math.max(7,Math.ceil(bytes.length/38)));
    yield bytes.subarray(i,next); i=next;
    if (!latch && station?.deck.keys.some(k => k.box.active)) latch=true;
    const until = performance.now() + (latch ? 126 : 43);
    while (!skip && !signal.aborted && performance.now()<until) await new Promise(r=>setTimeout(r,23));
  }
}

async function start(source: string, name = "", realtime = true) {
  if (busy || liveMode) return;
  generated=false; liveError=false;liveLog="";
  stream?.abort();
  stream = realtime ? new AbortController() : undefined;
  const session = ++count;
  paused=false; skip=false; edit=false;
  selected=name; lastText="";
  trace.textContent=""; focus=undefined; notice=""; outcome.hidden=true;
  game.outcome=""; game.release(); message.reset();
  station?.showHud(name === "ship");
  hud.setAttribute("aria-pressed", String(!!station?.hud.visible));
  editor.scrollTop=0; focusCanvas();
  try {
    if (stream) await message.consume(chunks(source,stream.signal),stream.signal);
    else message.set(source);
  } catch(error) {
    if (session === count) trace.textContent = String(error);
  } finally {
    if (session === count) { stream=undefined; status(); }
  }
}

async function askModel(mode:"new"|"edit") {
  const request=ask.value.trim();
  if (busy || stream || !request || request.length>460 || (mode==="edit" && (edit||!message.source))) return;
  const last={ source:message.source, selected, state:message.frame.state, generated, hud:!!station?.hud.visible };
  const lastDraft=editor.value, wasEditing=edit;
  const controller=new AbortController();
  stream=controller; liveMode=mode; liveDraft=""; rejectedRaw="";
  liveError=false;liveLog="Waiting for first bytes…";
  paused=false;skip=false;edit=false;focus=undefined;notice="";outcome.hidden=true;
  const session=++count; lastText="";
  if (mode==="new") {
    selected=""; generated=false;
    game.outcome=""; game.release(); message.reset();
    station?.showHud(false);
    hud.setAttribute("aria-pressed","false");
  } else {
    editor.value=""; editor.scrollTop=0; paint();
  }
  status();focusCanvas();
  const raw=modelResponse(mode,request,last.source,controller.signal);
  try {
    if (mode==="new") {
      const flow=async function*(){
        for await(const delta of raw) {
          liveDraft+=delta;
          liveLog="Receiving model output…";
          yield delta;
        }
      };
      // The generator verifies the complete transport and candidate before
      // returning: consume() cannot commit an interrupted or malformed reply.
      await message.consume(flow(),controller.signal);
    } else {
      for await(const delta of raw) {
        liveDraft+=delta;
        liveLog="Receiving edit…"; editor.value=liveDraft; status();
      }
      controller.signal.throwIfAborted();
      message.patch(liveDraft);
    }
    selected=""; generated=true; liveLog=mode==="edit"?"Edit applied · state kept":"Generated program applied";
    editor.value=message.source;
  } catch (error) {
    if (session!==count) return;
    rejectedRaw=liveDraft;
    liveError=!controller.signal.aborted;
    liveLog=(controller.signal.aborted?"Stopped":error instanceof Error?error.message:"Model failed").replace(/[.!?]+$/, "")+". Previous controls kept.";
    selected=last.selected;generated=last.generated;edit=wasEditing;
    if (mode==="new") {
      message.reset(last.state);message.set(last.source);
      station?.showHud(last.hud);
      hud.setAttribute("aria-pressed",String(last.hud));
    }
    editor.value=wasEditing?lastDraft:last.source;
  } finally {
    if (session===count) {
      stream=undefined;liveMode=undefined;liveDraft="";status();
    }
  }
}

function patch() {
  if (stream || busy || message.frame.streaming) return;
  const draft=editor.value;
  edit=false; selected=""; focusCanvas();
  try { message.patch(draft); }
  catch (error) { edit=true; status(); help.textContent=String(error); help.dataset.error="true"; return; }
  status();
}

async function boot() {
  await document.fonts.load('800 28px "Manrope Variable"');
  await document.fonts.load('500 14px "IBM Plex Mono"');
  if (document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl")) {
    station = createStation(canvas,message,game,selectKey,press);
    station.scene.onAfterRenderObservable.add(feedback);
  } else {
    $("#fallback").hidden=false; hud.disabled=true;
  }
  message.subscribe(f=>{
    if (!edit && liveMode!=="edit") editor.value=f.source;
    status();
  });
  for (const button of nav) button.onclick=()=>{
    const name=button.dataset.source!;
    void start(programs[name],name,!reduce.matches);
  };
  $("#stream").onclick=()=>void start(editor.value,selected,true);
  $("#run").onclick=()=>void start(editor.value,selected,false);
  $("#patch").onclick=patch;
  pause.onclick=()=>{ paused=!paused; status(); focusCanvas(); };
  finish.onclick=()=>{ skip=true; paused=false; focusCanvas(); };
  editor.oninput=()=>{ if (editor.readOnly) return; edit=true; selected=""; status(); };
  editor.onscroll=()=>{ highlight.scrollTop=editor.scrollTop; };
  editor.onkeydown=e=>{
    if ((e.metaKey || e.ctrlKey) && e.key==="Enter" && !busy && !stream) { e.preventDefault(); patch(); }
  };
  hud.onclick=()=>{
    station?.showHud(!station.hud.visible);
    hud.setAttribute("aria-pressed",String(station?.hud.visible));
    status(); focusCanvas();
  };
  restock.onclick=()=>{
    if (busy || stream) return;
    game.won.clear(); game.delivery=undefined;
    void start(message.source,selected,false);
  };
  if (typeof __ONE_BUTTON_MODEL__!=="undefined" && __ONE_BUTTON_MODEL__) {
    liveForm.hidden=false;
    $("#live-model").textContent="Model · "+__ONE_BUTTON_MODEL__;
    liveForm.onsubmit=e=>{e.preventDefault(); void askModel("new");};
    reviseButton.onclick=()=>void askModel("edit");
    stopLive.onclick=()=>stream?.abort();
    ask.oninput=liveStatusUpdate;
  }
  if (new URLSearchParams(location.search).has("test")) {
    Object.assign(window,{__one:{message,station,game,player:{start,patch,get paused(){return paused;},get live(){return liveMode;},get rejectedRaw(){return rejectedRaw;}}}});
  }
  void start(single,"single",!reduce.matches);
}
void boot();

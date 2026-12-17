import "./styles.css";
import { OpenUIMessage, babylonLibrary, walk } from "../src/index.js";
import { createYard } from "./scene/yard.js";
import { Player } from "./player.js";
import junction from "./fixtures/junction.oui?raw";
import contact from "./fixtures/contact.oui?raw";
import metrics from "./fixtures/metrics.oui?raw";

const el = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const set = (selector: string, content: string) => { const e = el(selector); if (e.textContent !== content) e.textContent = content; };
const canvas = el<HTMLCanvasElement>("#yard");
const example = el<HTMLSelectElement>("#example");
const editor = el<HTMLDialogElement>("#editor");
const program = el<HTMLTextAreaElement>("#program");
const fixtures = { junction, contact, metrics };
const params = new URLSearchParams(location.search);
const events: unknown[] = [];
let yard: ReturnType<typeof createYard> | undefined;
let noticeTimer = 0;
let dispatched = 0, reads = 0;
function toast(value: string) {
  clearTimeout(noticeTimer);
  set(".notice", value);
  el(".notice").hidden = false;
  noticeTimer = window.setTimeout(() => { el(".notice").hidden = true; }, 3100);
}
function log(value: unknown) {
  if (value && typeof value === "object" && "tool" in value) {
    if (value.tool === "dispatch") dispatched++;
    if (value.tool === "platform") reads++;
  }
  set("#toolCounts", (reads || dispatched) ? reads + " READ" + (reads !== 1 ? "S" : "") + " · " + dispatched + " DISPATCH" + (dispatched !== 1 ? "ES" : "") : "");
  events.unshift(value);
  events.splice(25);
  set("#events", events.length ? JSON.stringify(events, null, 2) : "No events yet.");
}

const message = new OpenUIMessage({
  tools: {
    platform: async args => {
      const result = { code: args.line === "ridge" ? "B" : "A" };
      log({ tool: "platform", args, result });
      return result;
    },
    dispatch: async args => {
      const result = { accepted: true };
      log({ tool: "dispatch", args, result });
      await new Promise(resolve => setTimeout(resolve, 400));
      return result;
    }
  },
  onAction(event) {
    log(event);
    const msg = event.humanFriendlyMessage;
    if (event.type === "open_url") toast("URL event recorded locally. Nothing was opened.");
    else if (event.type === "Notify") toast(String(event.params.message));
    else if (msg === "Dispatch confirmed") toast("Dispatch confirmed • local simulation");
    else toast(msg + " • recorded locally");
  }
});

const clock = (n: number) => "00:" + String(Math.floor(n)).padStart(2, "0");
function icon(id: string, graphic: string, label: string) {
  const button = el(id);
  if (button.title === label) return;
  button.querySelector("use")!.setAttribute("href", "#" + graphic);
  button.title = label; button.setAttribute("aria-label", label);
}

function transport() {
  const { name, text, time, duration, running, rate } = player;
  const done = time >= duration;
  set("#status", done ? "Complete" : running ? "Streaming" : "Paused");
  set("#clock", clock(time) + " / " + clock(duration));
  icon("#playback", done ? "replay" : running ? "pause" : "play", done ? "Replay stream" : running ? "Pause stream" : "Resume stream");
  el<HTMLButtonElement>("#skip").disabled = done;
  el("#restart").hidden = done;
  el("footer").classList.toggle("done", done);
  const pct = 100 * message.source.length / Math.max(1, text.length);
  el(".progress div").style.width = pct + "%";
  el(".progress").setAttribute("aria-valuenow", pct.toFixed(0));
  set("#rate", rate + "×");
  set("#file", name);
  set("#fixture", example.value === "custom" ? "LOCAL SOURCE" : "FIXTURE REPLAY");
  set("#counts", message.source.length + " / " + text.length + " chars");
  const lines = message.source.trimEnd().split("\n");
  set("#latest", lines.at(-1) || "…");
}
const player = new Player(message, transport);

function load(text: string, name: string, stream = true) {
  dispatched = reads = events.length = 0;
  set("#toolCounts", "");
  set("#events", "No events yet.");
  player.load(text, name, stream);
}

function choose() {
  if (example.value in fixtures) {
    const key = example.value as keyof typeof fixtures;
    load(fixtures[key], key + ".oui", !matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
}

message.subscribe(frame => {
  const { state, errors, parse } = frame;
  const railway = example.value === "junction";
  set("#hint", railway && frame.streaming
    ? state.$throttle != null ? "Drag the throttle while the rest streams in" : "Choose a route as it appears"
    : "Drag to orbit");
  set("#title", railway ? "Cedar Junction" : example.value === "contact" ? "Contact form" : example.value === "metrics" ? "Revenue" : "Your program");
  set("#lineLabel", railway ? (state.$line === "ridge" ? "RIDGE LINE" : "RIVER LINE") : "BABYLON GUI");
  set("#trainName", railway ? String(state.$call || "Train 07").slice(0, 22).toUpperCase() : "SHARED STATE");
  set("#issues", errors.length ? "(" + errors.length + ")" : "");
  set("#state", JSON.stringify({
    state, streaming: frame.streaming, statements: parse?.meta.statementCount ?? 0,
    unresolved: parse?.meta.unresolved ?? [], orphans: parse?.meta.orphaned ?? [],
    incomplete: parse?.meta.incomplete ?? false, errors
  }, null, 2));
  set("#received", frame.source);
  el("#retry").hidden = !frame.queryErrors.length;
  if (!el(".fallback").hidden) {
    const tree: string[] = [];
    walk(frame.root, n => tree.push((n.statementId || "  ") + " : " + n.typeName +
      "  " + String(n.props.title ?? n.props.label ?? n.props.name ?? n.props.text ?? "")));
    set("#fallbackTree", tree.join("\n") || "No renderable entry. See Source for diagnostics.");
  }
});

function inspect() {
  if (player.running) player.stop();
  program.value = player.text;
  set("#filename", player.name);
  set("#signatures", Object.values(babylonLibrary.toSpec().components).map(c => c.signature).join("\n"));
  el<HTMLButtonElement>("#merge").disabled = message.frame.streaming;
  editor.showModal();
  editor.scrollTop = program.scrollTop = 0;
}
el("#inspect").onclick = inspect;
el("#openCode").onclick = inspect;
el("#closeEditor").onclick = () => editor.close();
editor.addEventListener("click", e => { if (e.target === editor && e.clientX < editor.getBoundingClientRect().left) editor.close(); });
el("#copySource").onclick = async () => {
  try { await navigator.clipboard.writeText(program.value); set("#copySource", "Copied"); }
  catch { program.focus(); program.select(); set("#copySource", "Text selected"); }
  setTimeout(() => set("#copySource", "Copy"), 2000);
};
for (const id of ["run", "stream", "merge"]) {
  el("#" + id).onclick = () => {
    example.value = "custom";
    editor.close();
    if (id === "merge") player.merge(program.value);
    else load(program.value, "custom.oui", id === "stream");
    if (!message.frame.streaming && message.frame.errors.length) toast("Check Source for " + message.frame.errors.length + " diagnostic(s).");
  };
}
el("#retry").onclick = () => message.retry();
example.onchange = choose;
el("#playback").onclick = () => player.running ? player.stop() : player.time === player.duration ? load(player.text, player.name) : player.start();
el("#restart").onclick = () => load(player.text, player.name);
el("#rate").onclick = () => { player.rate = player.rate === 1 ? 2 : player.rate === 2 ? .5 : 1; transport(); };
el("#skip").onclick = () => player.finish();

function size() {
  if (!yard) return;
  const origin = canvas.getBoundingClientRect();
  const plate = el(".plate").getBoundingClientRect();
  const area = el(".scene-area").getBoundingClientRect();
  const small = innerWidth <= 735;
  const width = area.width;
  const inset = small ? width * .011 : width * .035;
  const top = small ? 56 : 75;
  const bottom = small ? 0 : 57;
  yard.resize(
    { x: area.left - origin.left + inset, y: top, width: width - 2 * inset, height: area.height - top - bottom },
    { x: plate.left - origin.left, y: plate.top - origin.top, width: plate.width, height: plate.height }
  );
}

function mode(pinned: boolean) {
  el("#hudMode").setAttribute("aria-pressed", String(!pinned));
  el("#meshMode").setAttribute("aria-pressed", String(pinned));
  el(".stage").classList.toggle("pinned", pinned);
  yard?.pin(pinned);
}
el("#hudMode").onclick = () => mode(false);
el("#meshMode").onclick = () => mode(true);
el("#zoomIn").onclick = () => yard?.zoom(.12);
el("#zoomOut").onclick = () => yard?.zoom(-.12);
el("#homeView").onclick = () => yard?.home();
function motion() {
  icon("#motion", yard?.paused ? "play" : "pause", yard?.paused ? "Resume model" : "Pause model");
}
el("#motion").onclick = () => { if (yard) yard.paused = !yard.paused; motion(); };

async function main() {
  await document.fonts.ready;
  try {
    yard = createYard(canvas, message);
    size();
    const observer = new ResizeObserver(size);
    observer.observe(el(".stage")); observer.observe(el(".plate"));
    motion();
    await yard.scene.whenReadyAsync();
  } catch (error) {
    console.warn("Babylon unavailable:", error);
    yard?.dispose(); yard = undefined;
    canvas.hidden = el(".scene-area").hidden = el(".display-area").hidden = true;
    el(".fallback").hidden = false;
  }
  el(".loading").hidden = true;
  choose();
  if (params.has("test")) Object.assign(window, { __yard: { yard, message, player, events } });
}
void main();

# Catch Your Controls

**Play the Wildcard game on this branch.** A claw machine drops its own Grab key.
Rewire the original parts: the coin slot can brake the rail, and the same prize
flap can either advance it one notch or lower the claw to recover the key.

Run from the root of this checkout (Node.js 22.12+):

```sh
npm ci
npm exec vite -- --config vite.catch.config.ts
```

Open **/catch.html** on the address Vite shows. No account is needed for the
clearly labeled offline OpenUI examples. For model-generated wiring, use your
own OpenRouter key in the game's settings. Use **Offline: Pedal**, then
**Offline: Recover** to see how remapping the same flap changes what it does.

[Controls, standalone static build, and verification](docs/CATCH-YOUR-CONTROLS.md).
The original One Button Renderer stays separate and runs with the instructions
below.

---

## One Button · OpenUI for Babylon.js

Turn an OpenUI response into **working 3D controls**. On the same crane cabinet a single moving-target button can become a row of toy selectors. One official OpenUI Lang runtime owns the state and tools. Babylon.js picks the actual keys. Change the action under a label and the behavior changes. Remove the key and there is nothing to click.

## Run locally

Use Node.js 22.12+ (tested with 24) and npm:

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. The default example streams **local UTF-8 fixtures**, not live AI output. No API key, account or game server is required. The editor accepts your own OpenUI. No WebGL? You can inspect the program and read-only evaluated tree but cannot play.

1. Choose **Stream**, then **Pause** once Start appears. Click the raised Start key, or press Space on the focused canvas. The deck changes before the response finishes. Stop X stays disabled because its action contains `@Run`.
2. **Finish**. Lock X and depth over a toy and press Grab. The machine uses your actual position: it can miss. Try **No timer** instead. `Query("inventory")` asks what’s left. `@Each` creates a key per toy. Pick one and use Get; the next inventory read removes its key. Program swaps keep the same machine and winnings. Restock is a host reset, not a way to win a toy.
3. **Ship it** loads the four-line [buildathon example](https://www.burnthechat.com/) on the mesh and a larger Babylon HUD. Its value “188” is sample content, **not** our test count. The button produces a local event, not a deployment. Toggle HUD on other programs for a larger target. Arrow keys move between physical keys and Space/Enter presses the focused key. On the HUD use Tab and Enter.
4. Paste this fresh response and choose **Run**:

```text
root = Card([go])
$n = 0
go = Button("Tap", @Set($n, $n + 1))
```

Press Tap. Replace the editor with just `go = Button("Tap", @Set($n, $n + 7))` and **Patch**. The next press gives 8, not 2. Patch `root = Card([])`: Space can no longer change the number. Run and Stream start new messages. Patch uses the official `mergeStatements` operation on completed text and preserves edits.

### Ask for a different control panel (optional)

You can connect a local model and type a request instead of editing source.
**Generate** sends a new OpenUI program straight into the renderer as it arrives.
**Edit current** displays a proposed statement patch, then applies it only when
the complete response passes validation. A stopped, truncated, or invalid
response leaves the prior cabinet available. No provider or model is required
for the default install above. [Local setup, limits and evidence](docs/LIVE-MODEL.md).

### Run original OpenUI recipes

[Five verbatim upstream recipes](docs/OPENUI-RECIPES.md) run through the opt-in
`openuiBabylonLibrary` using native controls on a flat panel or a Babylon mesh.
Open `/recipes.html` to try Signup, a searchable table, analytics, shared tabs
and ticket editing. This is a tested subset of the React library vocabulary
without a React runtime, not a claim of full OpenUI conformance.

### Beyond buttons

For a compact native chart, paste the following, choose Run and toggle HUD. Change the price with the slider. The header and chart update together.

```text
root = Card([title, chart, price])
$p = 4
title = Header("Juice stand · €" + (@Sum(counts) * $p) + " a day")
counts = [46 - $p * 4, 42 - $p * 2, 20 - $p]
chart = BarChart(["Orange", "Pear", "Apple"], [Series("Daily cups", counts)], "compact")
price = Slider("price", 1, 10, 1, $p, "EUR")
```

The [archived Switchyard example](switchyard.html) remains available under `/switchyard.html`. Use it for text editing mid-stream, station-board picking, scoped form validation, grouped charts and controls on two native GUI surfaces. The original source is preserved in the prior revision. Both examples consume the same package; neither uses React or an HTML copy of the generated controls.

### A physical deck in your scene

```ts
import { OpenUIMessage, attachDeck } from "switchyard-openui-babylon";

const message = new OpenUIMessage();
const deck = attachDeck(scene, message, { width: 5, height: 1.4 });
deck.root.position.set(0, 1, 0); // local negative Z faces the player
message.set('root = Card([b])\n$n=0\nb=Button("Tap", @Set($n, $n + 1))');
// Later: deck.dispose(); message.dispose();
```

The package name keeps backward compatibility. Pure layouts of up to six buttons in one or two rows get individually pickable key meshes. Other layouts switch to a scrollable Babylon GUI texture on the same display. `deck.keys` exposes the live records, and `deck.screen` exposes the composite surface when active. The app code for the crane and printed cabinet is deliberately separate from the SDK.

## Install just the renderer

This is a private source distribution, not a registry release. `npm run pack:lib` builds an ESM package with TypeScript declarations. From another project, with that tarball in the current folder:

```sh
npm install --ignore-scripts ./switchyard-openui-babylon-0.2.0.tgz @babylonjs/core@9.40.0 @babylonjs/gui@9.40.0
```

The app, model, fonts, browser tests and video tooling are not part of the SDK. In an existing Babylon scene with an active camera and a visible, front-facing plane:

```ts
import { OpenUIMessage, attachFullscreen, attachMesh } from "switchyard-openui-babylon";

const message = new OpenUIMessage({
  onAction: event => console.log(event.type, event.params),
  onError: errors => console.log(errors.map(e => e.code))
});
const hud = attachFullscreen(scene, message, {
  rect: { x: 24, y: 24, width: 360, height: 260 }
});
const board = attachMesh(plane, message, {
  width: 800, height: 600, idealWidth: 400, keyboard: false
});

message.push('root = Card([name, ok])\nname = Input("name","Your name","text",null,$name)\n');
message.push('ok = Button("Continue", @ToAssistant("Continue"))');
message.finish();

// When this view is torn down, dispose both surfaces, then the owner:
function close() {
  hud.dispose();
  board.dispose();
  message.dispose();
}
```

`attachMesh` uses Babylon’s `CreateForMesh`, which installs a GUI material. Use a dedicated display plane. For an existing host-owned texture, use `new BabylonSurface(texture, message, options)`; disposing the surface removes its viewport without destroying the texture. Call `surface.resize(rect, idealWidth)` when logical dimensions change. Set `keyboardEnabled` on the active projection only.

### Connect real text

The transport accepts UTF-8 bytes or strings. For a server returning **raw** OpenUI text:

```ts
const controller = new AbortController();
const response = await fetch("/openui", { signal: controller.signal });
if (!response.ok || !response.body) throw new Error("Expected an OpenUI stream");
await message.consume(response.body, controller.signal);
```

Supply your own endpoint. The demo needs none. Strip provider-specific SSE/JSON envelopes upstream, keep credentials server-side, and use `babylonLibrary.prompt({ bindings: true })` to describe the component vocabulary to a model. A local HTTP test deliberately holds the second half of a response until the first input has been edited.

For this particular host, supply the tool vocabulary explicitly on your server:

```ts
const system = babylonLibrary.prompt({
  bindings: true,
  tools: ["inventory", "lock", "lift"],
  additionalRules: [
    'Use Query("inventory", {}, null) for [{id, label}]. Only lock and lift are Mutations.',
    'Lock with {axis:1} then {axis:2}. Lift with {} after aiming or {id} for an in-stock toy.'
  ]
});
```

A prompt is not a permission boundary. Set `authorizeTool` to reject computed names and operations of the wrong kind, and validate every argument in the tool itself. Neither a provider session nor a real-world actuator is configured here.

- `push(delta)` appends. `finish()` settles. `set(fullText, streaming)` replaces the same response while retaining edits. `patch(statements)` merges a completed edit. `reset()` starts an independent message.
- `consume` starts a new stream. A superseded producer cannot finalize the next message. Pass the same abort signal to the transport to interrupt a blocked network read.
- `subscribe(fn)` returns an unsubscribe function. Inspect `frame.root`, `frame.state`, `frame.errors` and `frame.parse?.meta`. Persist `message.source` and user state separately. `serialize()` is a tree snapshot, not a lossless program archive.
- Supply a case-sensitive `tools` map of async functions only for operations the host is willing to run. No actions navigate or submit data automatically. One Button validates read/write roles before committing a query and allows only `inventory`, `lock`, `lift`. Switchyard uses local `platform` and `dispatch` simulations. Do not put secrets into its inspectable state.

## Verify

```sh
npm run build
npm test
npm run test:prefix
npm run check:package
npx playwright install chromium
npm run test:browser
npm run test:live-transport # synthetic SSE failures; no model required
```

Have a compatible Chromium already? Instead of downloading it, run `CHROMIUM_EXECUTABLE=/absolute/path/to/chromium npm run test:browser`. Browser tests serve the compiled `site/` over loopback and write screenshots to `.test-results/`. `npm run preview` opens the production build manually.

**109 Node tests**: 59 upstream language/validation cases, 12 upstream interaction cases through two native control trees, 16 Switchyard checks, 7 deck/host regressions, 8 stock vocabulary checks and 7 live transport/validation checks. The separate prefix suite compares retained vs. clean native records at 9,912 positions across 69 source texts, not 9,912 independent spec tests. Browser suites exercise actual pointer picking, focus, edits, tool calls, validation, keyboard, mobile emulation and WebGL failure. A clean unrelated consumer checks the packed JavaScript and declarations, not just imports from this source tree. See [coverage, implementation and limitations](docs/SPEC.md) for what these results do and do not establish.

The TypeScript package is in `src/`. Both examples, their original miniatures and six local fixtures live in `demo/`. Reproduce the 54-second browser proof with `npm run capture && npm run film` after a build, Chromium installation and FFmpeg setup. See [third-party notices](THIRD_PARTY_NOTICES.md). Original project code is private and unlicensed for public redistribution.

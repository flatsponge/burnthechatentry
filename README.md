# Switchyard · OpenUI Lang for Babylon.js GUI

Throw the switch before the answer finishes. Switchyard turns one OpenUI stream into working Babylon.js GUI controls on a heads-up display and a pickable 3D surface. Both views read one state store and dispatch through one runtime.

## Run the example

From the extracted source folder, use Node.js 22.12+ (tested with 24) and npm:

```sh
npm ci
npm run dev
```

Open the local URL Vite prints. No model key, account, CDN or separate backend. Dependencies download once at install. The app works locally after that. Use a WebGL-capable browser to interact; without WebGL you can still inspect, run and edit source as a text tree.

**Try this during the first 13 seconds:**

1. Pick **Ridge** before the throttle finishes arriving. The points change. Drag the throttle as the call-sign field appears.
2. Type `CDAR`. Press Left three times. When the chart arrives, type `E`. The call sign should read `CEDAR`, not `CDARE`. The desktop controls are Babylon objects, not HTML inputs.
3. Once complete, choose **On model**, select **River** on the tilted station board and press **Dispatch**. Return to **HUD**. Your edits are still there. **Source → Local tools & host events** distinguishes the two platform reads from the single dispatch and its confirmation.
4. Switch to **Contact form**. Try an empty submit, then valid values. Or load **Revenue** and change the projection. Neither needs a railway component.

Use **Replay**, **Finish**, pause or the speed control at any time. With reduced motion enabled the model starts paused and the full fixture opens immediately. Press replay for the stream. The clock feeds local `.oui` files through the SDK, not output from a live model. The progress counter measures source characters (UTF-16 code units), not tokens or a performance benchmark.

### Paste a different program

Open **Source**, replace the editor text and choose **Stream it** or **Run program**:

```text
root = Card([heading, count, add])
heading = Header("Light meter", "A program pasted into Switchyard")
$level = 40
count = Metric("Intensity", $level + "%")
add = Button("Add 10%", @Set($level, $level + 10))
```

Press the native button. Now replace just the editor contents with `heading = Header("Studio lights")` and choose **Apply patch**. The reading survives. **Component signatures** lists the library the parser is actually using. Unregistered components report diagnostics; their valid siblings remain visible.

## Install just the renderer

This is a private source distribution, not a registry release. `npm run pack:lib` builds an ESM package with TypeScript declarations. From another project, with that tarball in the current folder:

```sh
npm install --ignore-scripts ./switchyard-openui-babylon-0.1.0.tgz @babylonjs/core@9.40.0 @babylonjs/gui@9.40.0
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

- `push(delta)` appends. `finish()` settles. `set(fullText, streaming)` replaces the same response while retaining edits. `patch(statements)` merges a completed edit. `reset()` starts an independent message.
- `consume` starts a new stream. A superseded producer cannot finalize the next message. Pass the same abort signal to the transport to interrupt a blocked network read.
- `subscribe(fn)` returns an unsubscribe function. Inspect `frame.root`, `frame.state`, `frame.errors` and `frame.parse?.meta`. Persist `message.source` and user state separately. `serialize()` is a tree snapshot, not a lossless program archive.
- Supply a case-sensitive `tools` map of async functions only for operations the host is willing to run. No actions navigate or submit data automatically. The demo allows just local simulations of `platform` and `dispatch`. Do not put secrets into its inspectable state.

## Verify

```sh
npm run build
npm test
npx playwright install chromium
npm run test:browser
```

Have a compatible Chromium already? Instead of downloading it, run `CHROMIUM_EXECUTABLE=/absolute/path/to/chromium npm run test:browser`. Browser tests serve the compiled `site/` over loopback and write screenshots to `.test-results/`. `npm run preview` opens the production build manually.

**87 Node tests**: 59 upstream language/validation cases, 12 upstream interaction cases through two native control trees, 16 Switchyard-specific checks. The browser suite separately exercises actual pointer picking, focus, edits, tool calls, validation, keyboard, mobile emulation and WebGL failure. See [coverage, implementation and limitations](docs/SPEC.md) for what these results do and do not establish.

The TypeScript package is in `src/`. The consumer app, authored miniature and its three fixture programs live in `demo/`. See [third-party notices](THIRD_PARTY_NOTICES.md). Original project code is private and unlicensed for public redistribution.

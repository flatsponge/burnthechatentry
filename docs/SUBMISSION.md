# One Button · private entry draft

**No submission, promotion or publication has been authorized.** Keep internal research, drafts and private history out of any public bundle.

## Proposed entry

**Name:** One Button  
**Track:** Renderer  
**One line:** Stream OpenUI Lang into real, individually pickable 3D controls in Babylon.js.  
**How to try:** `npm ci && npm run dev` with Node.js 22.12+ and a WebGL browser. No model key. See the [README](../README.md) for SDK installation, a three-line experiment, charts and the archived railway.

An ordinary claw cabinet can require [physical part swaps](https://www.sega.jp/arcade/detail/ufo-catcher-10/) to change its controls. Here you change the OpenUI program. The 3D keyboard and native GUI share one runtime and a narrow, local host. The game is the demonstration; the reusable renderer is the entry.

## 54-second proof

Run `npm run build`, then `npm run capture`, then `npm run film`. Playwright drives a controlled Chromium clock, ordinary pointer/keyboard events and an annotated cursor. The capture checks 16 intermediate results. Pauses include editorial frame holds, not FPS or latency measurements. The 54-second replay movie adds open captions and an original synthesized score. No inference is implied in the replay. The project now also supports a separately opt-in, genuinely streamed [local model path](LIVE-MODEL.md). The [stock recipe page](OPENUI-RECIPES.md) uses five original upstream programs on the same renderer. Treat replay, synthetic transport stress tests and real model runs as separate evidence. See `.test-results/one-frames/capture.json` for the actual timing and assertions. `REHEARSE=1 npm run capture` skips image output and cannot replace a full take.

| Section | Evidence |
| --- | --- |
| Stream | Pause on an active Start. The local edit changes the physical key. Stop X cannot actuate before EOF. |
| Play | Two locks, then a miss. Switch programs without resetting the machine. |
| Inventory | Three choices from one query. Selecting Capy and lifting wins it; the fresh inventory removes the key. |
| Counterfactual | Replace the whole source with a counter. Tap adds 1. A patch changes +1 to +7 under the same label and mesh. The result is 8. Removing the key leaves Space inert. |
| Reuse | The buildathon's unrelated four-line sample on the 3D panel and HUD. Enter emits its local action. |
| Stock vocabulary | Native search in the verbatim OpenUI table and a changed analytics time range update real Babylon controls, values and chart geometry. |

The shipping proof uses a 1280×660 app viewport, 1280×720 final MP4, 15 captured frames per second, H.264 and AAC. Chromium, FFmpeg with drawtext/libx264/AAC, and local fonts are needed. Set `CHROMIUM_EXECUTABLE`, `SANS_FONT` and `MONO_FONT` to absolute paths if overriding the defaults. Rendering writes only into `.test-results/` and temporary local scratch. The previous demonstration remains reproducible with `npm run capture:switchyard` and `npm run film:switchyard`.

## Suggested post, for review only

> I gave one claw machine two different control panels without rebuilding it. One Button turns @openuidev Lang into working Babylon.js keys. Edit what a button does, or delete it and try pressing Space. The demo runs locally without a model key.

Add only a reviewed, accessible build link. No first-ever or universal-spec claims.

## Before any public step

1. Decide what source or package may be shared, on what terms and with whom. The original project is currently private and marked UNLICENSED. Preserve the upstream notices. Do not open the private repository or share its history by default.
2. Use a verified source bundle for a runnable demo and the SDK tarball only as an optional second artifact. The library tarball alone does not include the example. Confirm that judges can open the proposed build link and reproduce the instructions from a signed-out browser.
3. Review the film, public destination, build link and final post together. Only after explicit approval, use the current [competition rules](https://www.burnthechat.com/rules/) to confirm allowed video hosts and required submission fields. The [campaign clock](https://www.burnthechat.com/api/campaign) showed Monday, 21 December 2026 at 16:59 JST / 07:59 UTC as the entry and edit cutoff when checked on 17 December.
4. The separate social post must be live, tag the organizer and use the same build link. Check verification rather than treating the form save alone as acceptance. Changing the build URL may require a fresh post and review.

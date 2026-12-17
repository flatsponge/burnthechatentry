# Switchyard · private entry kit

**Working draft. Nothing here is a submission or authorization to share.** Keep this file, the competition research and repository history out of any clean distribution.

## Copy for the entry form

**Name:** Switchyard  
**Category:** Renderer  
**One line:** Render a streaming OpenUI answer as native Babylon.js GUI controls on a HUD and a 3D surface, sharing one state store.

**Install:** Download the source archive, extract it and open `switchyard/`. With Node.js 22.12 or later, run `npm ci && npm run dev`. Open the local URL in a WebGL-capable browser. No model key or backend needed.

**Working example:** In Railway, pick Ridge while the program is still arriving. Keep typing in Call sign as the forecast appears. Select On model and press Dispatch directly on the 3D station board. Return to HUD and inspect Source → Local tools & host events. There is one dispatch, not one per surface. The same SDK handles the contact form, revenue dashboard and pasted programs.

**Implementation:** An ESM/TypeScript package maps a host library of 26 OpenUI names to Babylon.js GUI controls. One official OpenUI runtime produces evaluated frames for two retained native control trees. Fixture replay is deterministic. Live text or UTF-8 bytes can also be consumed from an async iterable. The test suite includes a real loopback HTTP response held open until the first field has been edited.

## One-minute film

`Switchyard.mp4` is a 59-second 16:9 browser capture with an original synthesized score and open captions. It uses a fixed-step browser clock, real native inputs and a highlighted pointer. It demonstrates behavior, not rendering speed, live generation or a real railway service.

| Time | On screen | What to check |
| --- | --- | --- |
| 00–07 | Select Ridge and keep the slider down while later fields appear. | The recorded early-switch checkpoint is 359/1,111 source units and no tool calls. This is not a time-to-first-control measurement. |
| 07–13 | Type CDAR, move left three places, then insert E after the chart arrives. | The result is CEDAR. Focus and the insertion point survived. |
| 13–17 | Orbit the moving miniature. | Only after completion does the first platform query run. |
| 17–27 | Bring the pickable sign forward, switch to River, dispatch and return to HUD. | Both views agree on River, 71 km/h and CEDAR. One dispatch mutation, one follow-up host event. |
| 27–32 | Open the source, state and event inspector. | Two reads correspond to two route values, not two surfaces. |
| 32–42 | Load the unrelated form. Submit empty, then enter valid details and submit again. | Required fields block the first submission. The second stays in the local log. |
| 42–51 | Paste a five-line light meter; press Add twice. | Both projections update from 40% to 60% without any renderer changes. |
| 51–59 | Return to the railway and show the install command. | No key required. |

To recreate the clip after building and installing a compatible Playwright Chromium, run `npm run capture` then `npm run film`. The scripts write under `.test-results/`, need local FFmpeg with drawtext, libx264 and AAC for the edit, and use no external images, samples or model calls. Supply `CHROMIUM_EXECUTABLE`, `SANS_FONT` and `MONO_FONT` paths if overriding the defaults. The export uses Manrope Bold and DejaVu Sans Mono. The recording pass checks 12 intermediate states. It is separate from browser tests.

## Suggested X post

> I switched a train to a different track before the UI finished streaming. Switchyard renders one @openuidev answer as native Babylon.js controls on a HUD and a 3D station board. Two views, one dispatch. Try it without an API key.

Append the **approved, accessible build link** to the post before publishing. Avoid announcing a first-ever renderer or claiming full coverage of a separate React component library.

## Before any public step

1. Decide what source or package may be shared, on what terms and with whom. The original project is currently private and marked UNLICENSED. Preserve the upstream notices. Do not open the private repository or share its history by default.
2. Use the verified source ZIP for a runnable demo and the SDK tarball only as an optional second artifact. The library tarball alone does not include the example. Confirm that judges can open the proposed build link and reproduce the instructions from a signed-out browser.
3. Review the film, public destination, build link and final post together. Only after explicit approval, use the current [competition rules](https://www.burnthechat.com/rules/) to confirm allowed video hosts and required submission fields. The [campaign clock](https://www.burnthechat.com/api/campaign) showed Monday, 21 December 2026 at 16:59 JST / 07:59 UTC as the entry and edit cutoff when checked on 17 December.
4. The separate social post must be live, tag the organizer and use the same build link. Check verification rather than treating the form save alone as acceptance. Changing the build URL may require a fresh post and review.

# Catch Your Controls: renderer reuse for Wildcard

This is a separate native Babylon game, not a reskin of the One Button
renderer proof at the default URL. The crane drops a physical control into
the prize bed. A plush you've won can become a switch; your wiring makes it
operate the mechanism. Use it to fish the fallen key out.

## Live vs offline

The offline examples are hand-authored OpenUI, not live inference. They wire
an actual prize object through the same parser and runtime as a live answer.
The browser's OpenRouter option sends only a short instruction, the list of
available prize IDs, allowed OpenUI signatures, and existing toy-to-verb
bindings. It sends nothing until you deliberately ask. The API key lives in
memory until you forget it or leave the page; the app does not save it, send
it to a project endpoint, print it, or put it in a query URL. Do not enter
a secret in the instruction. A free model must be selected; requests use a
zero-price ceiling and opt out of data-collecting providers where supported.
Available free routes may be limited. There is no automatic paid route,
different provider, or hidden local model.

The model is allowed a tiny OpenUI library: one Card containing up to two
PrizeKey controls, and literal grab/align mutations. The text is retained
exactly apart from trimming whitespace or one surrounding code fence.
An incomplete, malformed, disallowed, or stale program changes no wiring.
No model response by itself runs a tool, and the same game state and tool
eligibility checks apply to offline and live controls. Rotation, pointer
events and physical timing run in the browser, not through the provider.

## Proof checklist

- Load the real browser game on a WebGL-enabled device. Show the empty
  slot and the fallen key in the bed.
- Try the old physical slot and keyboard shortcut. Neither runs Grab
  before a legitimate control exists.
- Wire an actual on-tray plush to Grab. Click the plush's visible geometry.
  Show the claw falling and physically recovering the key it is over.
- On a fresh cabinet or replay of the failed machine, use a genuinely
  different wiring (e.g. Frog locks X) and show the different consequence.
  Show the previous prize becoming inert if it is omitted.
- Label fixtures and simulated provider transport as offline. A genuine
  live clip must include a visible request, returned binding and result.
  An injected HTTP test verifies integration, not what OpenRouter did.

References: [OpenRouter's SSE streaming guide](https://openrouter.ai/docs/api/reference/streaming)
and [provider pricing and data-collection routing controls](https://openrouter.ai/docs/guides/routing/provider-selection).

## Build and play locally

From this branch with Node 22.12+:

```sh
npm ci
npm exec -- vite --config vite.catch.config.ts
```

Open `/catch.html` on the local Vite URL. Select **Play** or the brass
**Grab** key, watch Capy arrive, then wait for the loose key to land in the
bin. Use the **Offline: Capy grabs** example to play immediately; click
the loose key to aim and the actual Capy plush to lower the claw. To see the
wiring change, use **Offline: Frog locks X** and press Frog instead. Removing
the wiring makes both plushes inert. Keyboard: focus the canvas, then use
Space to start, arrow keys to aim, 1 for Capy and 2 for Frog. The numbered
keys do nothing without that prize's binding. A miss does not move the key.

For a standalone static build:

```sh
npm exec -- vite build --config vite.catch.config.ts
npm exec -- vite preview --config vite.catch.config.ts
```

Serve `site-catch/` with any static HTTPS host and open `catch.html`. This
build has no independent backend, local model, startup service or server
API keys. The Renderer build still uses `vite.config.ts` and `site/`.
Play and display work offline after initially loading the assets; live
requests require an internet connection and your own OpenRouter key.

```sh
npm run check
npm test
node tests/catch-browser.mjs  # Playwright Chromium must already be available
```

The automated transport tests inject synthetic OpenRouter responses. They
are not claims about provider availability, model accuracy, hardware FPS
or touch testing on a physical phone.

# Catch Your Controls: turn cabinet hardware into a control

The arcade cabinet ejects its only Grab key into its bin. Rewire the coin slot
and prize flap instead. OpenUI decides which existing physical part becomes a
switch and which command that switch executes. This standalone Wildcard build
does not change the renderer's default demo.

## Run

From the repository, install the locked dependencies with Node 22.12+,
then run the isolated Vite config:

    npm ci
    npm exec vite -- --config vite.catch.config.ts

Open the displayed address with /catch.html. To export regular static files:

    npm exec vite -- build --config vite.catch.config.ts

The output is site-catch/, with identical index.html and catch.html entry pages
and no need for a project backend or local model
server. A WebGL-enabled browser is required.

## Try it

1. Start the machine and watch the Grab key fall. The old slot and keyboard
   shortcuts do not drop the claw while no controls are wired.
2. With the Pedal example, click the coin slot to stop the gantry. Click the
   prize flap: it advances a single tooth while the brake stays on. It does
   not drop the claw.
3. Switch to the Brake example. The exact same prize flap now toggles the
   brake; the coin slot becomes Grab. Dropping far from the fallen key misses.
4. Choose the recovery wiring. Now the slot brakes and the flap drops the
   claw. Release the brake if needed, click the visible brass key to aim,
   and press the flap. Watch the real claw carry the key back.

## Online and offline

The offline examples are hand-authored OpenUI, not inference. They use the
same parser, imperative-action runtime, and native Babylon mesh picks as a
provider answer. OpenRouter is the only provider. The optional key is held in
memory and sent only to OpenRouter when you submit a request. The model
receives your instruction and the limited cabinet vocabulary, part IDs, and
existing part-to-action bindings. It doesn't see your key in the prompt.
Use the UI to omit fictional or sensitive material. Requests use a zero-price
ceiling and deny data-collecting providers; some free routes may not be
available under those constraints. There is no automatic paid route,
different provider, or hidden local model.

The model is allowed a tiny OpenUI library: one Card with up to two PartKey
controls and literal brake, pedal or grab mutations with empty arguments.
The text is retained exactly except for outer whitespace or one enclosing
code fence. An incomplete, invalid, stale or aborted program changes no wiring.
An empty program is admitted only after an explicit whole-wiring clear
request. Pressing a physical part, rather than receiving a reply, invokes the
validated command. The cabinet owns the race, collision, and motion checks.

## Verify

    npm test
    npm exec vite -- build --config vite.catch.config.ts
    CHROMIUM_EXECUTABLE=/path/to/chromium node tests/catch-browser.mjs

The optional browser test uses a local browser profile, real canvas picking and
simulated OpenRouter SSE. Those responses verify transport integration, not
live model behavior. A real submission clip would separately show an actual,
authorized provider answer, with the key never visible.

References: [OpenRouter's SSE streaming guide](https://openrouter.ai/docs/api/reference/streaming)
and [provider pricing and data-collection routing controls](https://openrouter.ai/docs/guides/routing/provider-selection).

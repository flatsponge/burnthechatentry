# Optional live model, no account

By default One Button opens a keyless fixture. Running a genuine model is
**optional**. Downloading the repo does not download weights. The two paths are
labeled separately in the app. In the live path OpenUI Lang is model output, not
a fixture, a per-request template, or a program rewritten to get the requested
answer. A small model can produce a valid but incorrect program or have its
output rejected. No automated retry hides these cases.

## Local setup

Install a recent [llama.cpp](https://github.com/ggml-org/llama.cpp/releases)
for your OS manually and download the Qwen3.5-2B `Q4_K_M` GGUF (about 1.31 GB)
from the [pinned GGUF revision]. Original [Qwen3.5-2B weights and license]
are released under Apache-2.0. No weights or runtime binary ship in the repo.
The tested Linux x86_64 runner is [b13413]; its published
`llama-b13413-bin-ubuntu-x64.tar.gz` SHA-256 is
`2e0a573c6cd740e6a10cdd3b6accde95363b73ea7470706fc0134a09785f719f`.
The pinned `qwen3.5-2b-Q4_K_M.gguf` SHA-256 is
`9a3d0aa6c920f096441139b6a254542da855223fdad06855ea00c6c087fd713d`.
Verify downloads with `sha256sum` or `shasum -a 256`.

Start the runner in its own local terminal. Its port and model alias are
examples. Choose thread counts appropriate for your computer.

```sh
llama-server -m qwen3.5-2b-Q4_K_M.gguf --host 127.0.0.1 --port 8894 \
  --ctx-size 4096 --parallel 1 --threads 5 --no-ui --alias qwen3.5-2b-q4
```

Wait until `curl --fail http://127.0.0.1:8894/health` succeeds. In this project's
directory, run:

```sh
npm ci
ONE_BUTTON_LIVE=1 ONE_BUTTON_MODEL=qwen3.5-2b-q4 npm run dev
```

Open the loopback address that Vite prints. To run the production preview,
set the same environment variables on **both** `npm run build:demo` and
`npm run preview`. Live builds use `site-live/`; ordinary builds use `site/`.
Only the model label enters the browser bundle.

1. Click **Generate** to stream a new program. The right-hand editor shows the
   actual emitted code; newly complete controls appear on the existing cabinet.
   Pure local actions can be used before EOF. Reads and writes wait for EOF.
2. **Edit current** gives the model the original settled code plus your request.
   The proposed raw patch streams into the editor; an edit applies atomically
   after validation, retaining unaffected native keys and post-interaction state.
3. **Stop** cancels this attempt. Transport failures, incompatible tool calls,
   malformed final programs and cancellation do not apply incomplete output.
   If a program is valid but missed your request, edit it yourself or ask again.

Cold CPU prefill matters. Under software WebGL or shared CPU load a complex
completion can be much slower or hit the 60-second timeout. The code editor,
keyless replay and official examples work independently of model quality.

## Observed local results

A reviewer fixed six independent natural-language situations before testing.
The tested 2B model made the exact requested patch on **two of three** edits.
For example, it replaced the action of an existing Advance key (+2 to +5)
without changing the Hold key, existing count, or either native key ID.
It followed **zero of three** multi-constraint inventory requests exactly:
one generated an operative selector with the wrong excluded toy; the other
attempts were rejected or ran out of time. This is a small, deliberately hard
behavior check, not a population-wide quality score. The film is the reliable
fixture/stock-recipe demonstration, independent of optional model behavior.

## Integration and limits

The Vite-only localhost route transforms OpenAI-style SSE envelopes into events
containing verbatim content deltas. It requires a normal provider stop and
`[DONE]`, rejects partial completions, bounds size/time/concurrency and aborts
on browser disconnect. It shows a local model as configured, not as online
until it sends content. No account, payment or model server is started by the app.

Set `ONE_BUTTON_MODEL_URL` server-side for a self-hosted compatible endpoint
(default `http://127.0.0.1:8894/v1/chat/completions`). A non-loopback provider
requires HTTPS and an explicitly supplied `ONE_BUTTON_PROVIDER_KEY`; this sends
the user's prompt and (for edits) current source to that service. It can cost
money independently of this app. No remote provider was tested or used here.
Do not place keys in client JS, a `VITE_` variable, source control, or a URL.
For a runner with its own local access token, supply it via the same server-side
environment variable. Keep the runner and app on loopback. This is not a
production auth, billing or sandbox deployment.

The host accepts only read-only inventory queries and validated simulated lock
and lift mutations. The model receives no server tool interface. No outbound
actions or real motor are wired. Plain editor mode remains tolerant for creative
Lang development; the live model mode validates its narrower vocabulary and
tool roles before accepting a completed candidate. It may decline otherwise
legal Lang outside this demo's boundary.

`npm run test:live-transport` reproduces adverse transport cases using scripted
SSE. That test demonstrates rollback and pre-EOF input; it is **not** a model
test. See [renderer scope](SPEC.md) and [stock compatibility](OPENUI-RECIPES.md).

[pinned GGUF revision]: https://huggingface.co/gguf/Qwen3.5-2B-GGUF/blob/47f5192dcee31b32db0ba0acc04cccef89cb4b2c/qwen3.5-2b-Q4_K_M.gguf
[Qwen3.5-2B weights and license]: https://huggingface.co/Qwen/Qwen3.5-2B
[b13413]: https://github.com/ggml-org/llama.cpp/releases/tag/b13413
